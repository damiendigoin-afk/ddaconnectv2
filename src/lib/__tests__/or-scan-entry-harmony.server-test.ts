import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { resolveOrConfirm, type OrConfirmInput, type OrConfirmState } from "../or-scan-confirm";
import { handOrScanToAtelier, takeOrScanHandoff } from "../or-scan-handoff";
import { crossIxellio } from "../vehicle-dates";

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

describe("scan OR — Ixellio muet exige une validation manuelle explicite", () => {
  it.each([["timeout", "Ixellio indisponible"], ["auth_ok_no_vehicle", "Ixellio ne connaît pas"]])("%s : bloqué sans la case, accepté avec", (outcome, text) => {
    const { input, state } = fixture(outcome);
    const blocked = resolveOrConfirm(input, state, "2026-12-07");
    expect(blocked.ok).toBe(false);
    if (blocked.ok) throw new Error("devait bloquer");
    expect(blocked.needsCheck).toBe(true);
    expect(blocked.error).toContain(text);
    const ok = resolveOrConfirm(input, { ...state, checked: true }, "2026-12-07");
    expect(ok.ok).toBe(true);
    if (!ok.ok) throw new Error(ok.error);
    expect(ok.data.vehicle["plate"]).toBe("FF-074-QA");
    expect(ok.data.vehicle["first_registration"] ?? null).toBeNull();
  });

  it("Ixellio trouvé : aucune case supplémentaire", () => {
    const { input, state } = fixture("auth_ok_vehicle_found");
    expect(resolveOrConfirm(input, { ...state, vin: "VF1RFB00661718865", vinSource: "ixellio", mec: "2018-10-16", mecSource: "ixellio" }, "2026-12-07").ok).toBe(true);
  });
});

describe("relais photo OR vers le parcours commun", () => {
  it("usage unique : la photo n'est traitée qu'une fois", () => {
    const f = new File(["x"], "or.jpg", { type: "image/jpeg" });
    handOrScanToAtelier(f);
    expect(takeOrScanHandoff()).toBe(f);
    expect(takeOrScanHandoff()).toBeNull();
  });
});

describe("entrées de scan : un seul chemin de création", () => {
  const src = (p: string) => readFileSync(p, "utf8");
  it("Scanner OR / plaque ne crée aucun dossier depuis une lecture et relaie l'OR à l'Atelier", () => {
    const s = src("src/routes/scan-plaque.tsx");
    expect(s).toContain("handOrScanToAtelier(file)");
    expect(s.match(/ensureWinmotorDossier\(/g)?.length).toBe(1);
    expect(s).toContain("plate: null, userName");
  });
  it("Atelier et Tour passent par journal, Ixellio et confirmation avant toute création", () => {
    for (const [p, create] of [["src/routes/atelier.index.tsx", "ensureAndOpen(d.or_number"], ["src/routes/tour-vehicule.tsx", "ensureWinmotorDossier({ siteId"]] as const) {
      const s = src(p);
      const order = ["prepareOrScan(", "scanIxellio(", "confirmScan(", create].map((k) => s.indexOf(k, s.indexOf("ocrRepairOrder(")));
      expect(order.every((i) => i > 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
    }
    const t = src("src/routes/tour-vehicule.tsx");
    expect(t.indexOf("startQuickTour({ plate,")).toBeGreaterThan(t.indexOf("confirmScan("));
    expect(src("src/routes/atelier.index.tsx")).toContain("takeOrScanHandoff()");
  });
});
