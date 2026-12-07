import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { calls, ocr, local, record, finish, ixellio } = vi.hoisted(() => {
  const calls: string[] = [];
  return {
    calls,
    ocr: vi.fn(),
    local: vi.fn(async () => { calls.push("local_ocr"); return "texte"; }),
    record: vi.fn((_i: unknown) => { calls.push("journal"); }),
    finish: vi.fn(),
    ixellio: vi.fn(),
  };
});

vi.mock("../doc-text.browser", () => ({ localDocText: () => local() }));
vi.mock("../ocr.functions", () => ({ ocrRepairOrder: (a: unknown) => ocr(a) }));
vi.mock("../photo", () => ({ blobToDataUrl: vi.fn(), compressImage: vi.fn() }));
vi.mock("../refbase", () => ({ prioritizeRefVehicleIdentity: async (v: Record<string, unknown>) => v }));
vi.mock("../or-scan-flow", () => ({
  prepareOrScan: (i: { data: unknown; dataUrl: string; orNumber: string | null; trace?: { route?: string } }) => { record(i); return { data: i.data, doubts: [], log: Promise.resolve("log-1") }; },
  scanIxellio: (...a: unknown[]) => { calls.push("ixellio"); return ixellio(...a); },
  finishOrScan: (...a: unknown[]) => finish(...a),
}));

import { resolveOrConfirm, type OrConfirmInput, type OrConfirmState } from "../or-scan-confirm";
import { handOrToAtelier, takeOrHandoff } from "../or-scan-handoff";
import { readOrScanPhoto, verifyManualOr, type OrIntakeCtx } from "../or-scan-intake";
import { crossIxellio } from "../vehicle-dates";

const orJson = (or: string | null, plate: string | null) => JSON.stringify({ client: { last_name: "TEST" }, vehicle: plate ? { plate } : {}, order: or ? { or_number: or } : {} });
const cross = crossIxellio({}, { outcome: "timeout" });
const ctx = (confirm: OrIntakeCtx["confirm"]): OrIntakeCtx => ({ siteId: "site-1", entry: "atelier", userName: "Test", confirm });

beforeEach(() => {
  calls.length = 0; ocr.mockReset(); record.mockClear(); finish.mockClear(); local.mockClear();
  ixellio.mockReset().mockResolvedValue({ cross, doubts: [] });
});

describe("parcours commun d'identification OR", () => {
  it("photo : lecture → journal → Ixellio → confirmation, et rien n'est renvoyé sans validation", async () => {
    ocr.mockResolvedValue({ ok: true, json: orJson("51858", "FF-074-QA"), trace: { route: "ocr_rules" } });
    const confirm = vi.fn(async () => { calls.push("confirmation"); return null; });
    const r = await readOrScanPhoto({ dataUrl: "data:image/jpeg;base64,AA" }, ctx(confirm));
    expect(calls).toEqual(["local_ocr", "journal", "ixellio", "confirmation"]);
    expect(r.kind).toBe("cancelled");
    expect(finish).toHaveBeenCalledWith(expect.anything(), expect.anything(), null, "cancelled");
    expect(record.mock.calls[0]?.[0]).toMatchObject({ dataUrl: "data:image/jpeg;base64,AA", orNumber: "51858" });
  });

  it("1re passe OCR déjà fournie : aucun second OCR local", async () => {
    ocr.mockResolvedValue({ ok: true, json: orJson("51858", "FF-074-QA"), trace: {} });
    await readOrScanPhoto({ dataUrl: "data:image/jpeg;base64,AA", text: "déjà lu" }, ctx(async (d) => d));
    expect(local).not.toHaveBeenCalled();
    expect(ocr.mock.calls[0]?.[0]).toMatchObject({ data: { text: "déjà lu" } });
  });

  it("n° d'OR corrigé à l'écran : c'est lui qui sert au rapprochement", async () => {
    ocr.mockResolvedValue({ ok: true, json: orJson("51856", "FF-074-QA"), trace: {} });
    const r = await readOrScanPhoto({ dataUrl: "d", text: "t" }, ctx(async (d) => ({ ...d, order: { ...d.order, or_number: "51858" } })));
    expect(r).toMatchObject({ kind: "ok", orNumber: "51858", plate: "FF-074-QA" });
  });

  it("plaque seule : vérifiée aussi, sans n° d'OR ; lecture vide ou illisible : rien n'est journalisé", async () => {
    ocr.mockResolvedValue({ ok: true, json: orJson(null, "FF-074-QA"), trace: {} });
    expect(await readOrScanPhoto({ dataUrl: "d", text: "t" }, ctx(async (d) => d), { requireIdentifier: true })).toMatchObject({ kind: "ok", orNumber: null, plate: "FF-074-QA" });
    record.mockClear();
    ocr.mockResolvedValue({ ok: true, json: orJson(null, null), trace: {} });
    expect((await readOrScanPhoto({ dataUrl: "d", text: "t" }, ctx(async (d) => d), { requireIdentifier: true })).kind).toBe("none");
    ocr.mockResolvedValue({ ok: false, error: "Lecture incomplète." });
    expect(await readOrScanPhoto({ dataUrl: "d", text: "t" }, ctx(async (d) => d))).toEqual({ kind: "unreadable", error: "Lecture incomplète." });
    expect(record).not.toHaveBeenCalled();
  });

  it("plaque corrigée à l'écran : Ixellio réinterrogé pour la nouvelle plaque et écran représenté avant de rendre la main", async () => {
    ocr.mockResolvedValue({ ok: true, json: orJson("51858", "SW-301-LX"), trace: {} });
    const unknown = crossIxellio({}, { outcome: "auth_ok_no_vehicle" });
    const okCross = crossIxellio({}, { outcome: "auth_ok_vehicle_found", vehicle: { vin: "VF1RFB00661718865", dateMec: "16/10/2018" } });
    ixellio.mockReset().mockResolvedValueOnce({ cross: unknown, doubts: [] }).mockResolvedValueOnce({ cross: okCross, doubts: [] });
    const confirm = vi.fn<OrIntakeCtx["confirm"]>()
      .mockImplementationOnce(async (d) => ({ ...d, vehicle: { ...d.vehicle, plate: "GW-301-LX" } }))
      .mockImplementationOnce(async (d) => d);
    const r = await readOrScanPhoto({ dataUrl: "d", text: "t" }, ctx(confirm));
    expect(ixellio).toHaveBeenCalledTimes(2);
    expect((ixellio.mock.calls[1]?.[0] as { vehicle: Record<string, unknown> }).vehicle["plate"]).toBe("GW-301-LX");
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(confirm.mock.calls[0]?.[3]).toBe(unknown);
    expect(confirm.mock.calls[1]?.[0].vehicle["plate"]).toBe("GW-301-LX");
    expect(confirm.mock.calls[1]?.[3]).toBe(okCross);
    expect(r).toMatchObject({ kind: "ok", orNumber: "51858", plate: "GW-301-LX" });
  });

  it("plaque corrigée puis annulation au second écran : rien n'est renvoyé", async () => {
    ocr.mockResolvedValue({ ok: true, json: orJson("51858", "SW-301-LX"), trace: {} });
    const confirm = vi.fn<OrIntakeCtx["confirm"]>()
      .mockImplementationOnce(async (d) => ({ ...d, vehicle: { ...d.vehicle, plate: "GW-301-LX" } }))
      .mockImplementationOnce(async () => null);
    expect((await readOrScanPhoto({ dataUrl: "d", text: "t" }, ctx(confirm))).kind).toBe("cancelled");
    expect(ixellio).toHaveBeenCalledTimes(2);
  });

  it("saisie manuelle : même journal, Ixellio et confirmation, sans photo ni lecture", async () => {
    const confirm = vi.fn<OrIntakeCtx["confirm"]>(async (d) => { calls.push("confirmation"); return d; });
    const r = await verifyManualOr("51858", "FF-074-QA", null, ctx(confirm));
    expect(calls).toEqual(["journal", "ixellio", "confirmation"]);
    expect(ocr).not.toHaveBeenCalled();
    expect(record.mock.calls[0]?.[0]).toMatchObject({ dataUrl: "", orNumber: "51858", trace: { route: "manual" } });
    expect(confirm.mock.calls[0]?.[3]).toBe(cross);
    expect(r).toMatchObject({ kind: "ok", orNumber: "51858", plate: "FF-074-QA" });
    if (r.kind === "ok") { r.finish("opened", "or-1"); expect(finish).toHaveBeenCalledWith(expect.anything(), expect.anything(), r.data, "opened", "or-1"); }
  });
});

function fixture(outcome: string): { input: OrConfirmInput; state: OrConfirmState } {
  const vehicle = { plate: "FF-074-QA", brand: "RENAULT", model: "MEGANE IV" };
  return {
    input: {
      data: { vehicle, client: { last_name: "TEST" }, order: { or_number: "17665" } },
      doubts: [], orNumber: "17665",
      ix: crossIxellio(vehicle, { outcome, vehicle: outcome === "auth_ok_vehicle_found" ? { vin: "VF1RFB00661718865", dateMec: "16/10/2018" } : {} }),
    },
    state: {
      vals: { "vehicle.plate": "FF-074-QA", "vehicle.brand": "RENAULT", "vehicle.model": "MEGANE IV", "vehicle.mileage": "", "client.last_name": "TEST", "client.first_name": "" },
      checked: false, vin: "", vinSource: "ocr_or", vinEdited: false, source: "", mec: "", mecSource: "manuel", mecChoice: "", delivery: "",
    },
  };
}
const found = { vin: "VF1RFB00661718865", vinSource: "ixellio", mec: "2018-10-16", mecSource: "ixellio" };

describe("écran de vérification", () => {
  it.each([["timeout", "Ixellio indisponible"], ["auth_ok_no_vehicle", "Ixellio ne connaît pas"]])("Ixellio muet (%s) : bloqué sans la case, accepté avec", (outcome, text) => {
    const { input, state } = fixture(outcome);
    const blocked = resolveOrConfirm(input, state, "2026-12-07");
    expect(blocked.ok).toBe(false);
    if (blocked.ok) throw new Error("devait bloquer");
    expect(blocked.needsCheck).toBe(true);
    expect(blocked.error).toContain(text);
    const ok = resolveOrConfirm(input, { ...state, checked: true }, "2026-12-07");
    expect(ok.ok).toBe(true);
    if (!ok.ok) throw new Error(ok.error);
    expect(ok.data.vehicle["first_registration"] ?? null).toBeNull();
  });

  it("Ixellio trouvé : aucune case supplémentaire, n° d'OR lu conservé", () => {
    const { input, state } = fixture("auth_ok_vehicle_found");
    const r = resolveOrConfirm(input, { ...state, ...found }, "2026-12-07");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.order["or_number"]).toBe("17665");
  });

  it("n° d'OR : correction appliquée, valeur invalide ou vide refusée", () => {
    const { input, state } = fixture("auth_ok_vehicle_found");
    const r = resolveOrConfirm(input, { ...state, ...found, orNumber: " 17 666 " }, "2026-12-07");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.order["or_number"]).toBe("17666");
    for (const bad of ["", "12", "17A66", "123456789"]) {
      const k = resolveOrConfirm(input, { ...state, ...found, orNumber: bad }, "2026-12-07");
      expect(k.ok).toBe(false);
      if (!k.ok) expect(k.error).toContain("Numéro d'OR WinMotor invalide");
    }
  });
});

describe("relais vers l'Atelier et entrées", () => {
  it("usage unique, photo ou n° d'OR inconnu", () => {
    handOrToAtelier({ orNumber: "51858" });
    expect(takeOrHandoff()).toEqual({ orNumber: "51858" });
    expect(takeOrHandoff()).toBeNull();
  });

  it("aucune entrée ne lit ni ne crée un dossier OR hors du parcours commun", () => {
    const src = (p: string) => readFileSync(p, "utf8");
    for (const p of ["src/routes/atelier.index.tsx", "src/routes/tour-vehicule.tsx", "src/routes/or.nouveau.tsx"]) {
      const s = src(p);
      expect(s, p).not.toContain("ocrRepairOrder");
      expect(s, p).toContain("readOrScanPhoto(");
      expect(s.indexOf("ensureWinmotorDossier({", s.indexOf("readOrScanPhoto(")), p).not.toBe(0);
    }
    const a = src("src/routes/atelier.index.tsx");
    expect(a).toContain("verifyManualOr(n, typed");
    expect(a).toContain("if (!typed) { await ensureAndOpen(n, null, data); return; }");
    const sp = src("src/routes/scan-plaque.tsx");
    expect(sp.match(/ensureWinmotorDossier\(/g)?.length).toBe(1);
    expect(sp).toContain("plate: null, userName");
    expect(sp).toContain("handOrToAtelier({ photo:");
    expect(sp).toContain("handOrToAtelier({ orNumber })");
    const t = src("src/routes/tour-vehicule.tsx");
    expect(t.indexOf("startQuickTour({ plate,")).toBeGreaterThan(t.indexOf("readOrScanPhoto("));
  });
});
