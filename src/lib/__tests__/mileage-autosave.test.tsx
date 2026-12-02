// @vitest-environment jsdom
import React, { useRef, useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Res = { data?: unknown; error: { message: string } | null };
const db = vi.hoisted(() => ({
  calls: [] as string[],
  fail: null as string | null,
  /** Écritures « table.op » qui ne touchent aucune ligne (refus RLS sans erreur). */
  empty: [] as string[],
  /** Si posé, la première écriture du tour attend cette promesse. */
  gate: null as Promise<void> | null,
}));
vi.mock("@/integrations/supabase/client", () => {
  const result = (table: string, op: string): Res => {
    db.calls.push(`${table}.${op}`);
    if (db.fail === `${table}.${op}`) return { data: null, error: { message: "permission denied" } };
    if (db.empty.includes(`${table}.${op}`)) return { data: null, error: null };
    if (table === "inspection_points" && op === "select") return { data: { id: "pt", status: "unset" }, error: null };
    if (op === "update") return { data: { id: "row" }, error: null };
    return { data: null, error: null };
  };
  const chain = (table: string, op: string) => {
    const c: Record<string, unknown> = {};
    for (const m of ["eq", "select"]) c[m] = () => c;
    c["maybeSingle"] = async () => {
      const r = result(table, op);
      if (db.gate && table === "vehicle_inspections") await db.gate;
      return r;
    };
    c["then"] = (ok: (r: Res) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(result(table, op)).then(ok, ko);
    return c;
  };
  return {
    supabase: {
      from: (table: string) => ({
        insert: () => chain(table, "insert"),
        update: () => chain(table, "update"),
        select: () => chain(table, "select"),
      }),
    },
  };
});
const mocks = vi.hoisted(() => ({ toastOk: vi.fn(), toastErr: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: mocks.toastOk, error: mocks.toastErr } }));
vi.mock("@/lib/doc-text.browser", () => ({ localDocText: vi.fn() }));
vi.mock("@/lib/mileage-ocr.functions", () => ({ ocrStoredOdometer: vi.fn() }));
vi.mock("@/lib/ocr.functions", () => ({ ocrOdometer: vi.fn() }));
vi.mock("@/lib/photo", () => ({ blobToDataUrl: vi.fn(), compressImage: vi.fn(), uploadPhotoOriginal: vi.fn(), uploadPhoto: vi.fn() }));

import { MileageCard, MileageManualFallback, type MileageFlushRef } from "@/components/MileageCard";
import { MileageAutosave, type MileageSaveState } from "@/lib/mileage-autosave";
import { saveMileage } from "@/lib/tour";

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

function controller(over: Partial<ConstructorParameters<typeof MileageAutosave>[0]> = {}) {
  const save = vi.fn(async (_km: number) => {});
  const states: MileageSaveState[] = [];
  const saved: number[] = [];
  const confirmLower = vi.fn(() => false);
  const c = new MileageAutosave({
    save, previous: 100000, initial: null, confirmLower,
    onState: (s) => states.push(s), onSaved: (km) => saved.push(km), ...over,
  });
  return { c, save: (over.save as typeof save) ?? save, states, saved, confirmLower: (over.confirmLower as typeof confirmLower) ?? confirmLower };
}
const last = (s: MileageSaveState[]) => s[s.length - 1];

beforeEach(() => {
  vi.useFakeTimers();
  db.calls.length = 0; db.fail = null; db.empty = []; db.gate = null;
  mocks.toastOk.mockClear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("kilométrage : enregistrement automatique de la saisie manuelle", () => {
  it("saisie sans clic : une seule écriture après la pause de frappe, pas à chaque caractère", async () => {
    const { c, save, states, saved } = controller();
    for (const raw of ["1", "12", "121", "1211", "12116", "121169"]) { c.setManual(raw); await vi.advanceTimersByTimeAsync(100); }
    expect(save).not.toHaveBeenCalled();
    expect(last(states)).toEqual({ kind: "pending" });
    await vi.advanceTimersByTimeAsync(700);
    expect(save.mock.calls).toEqual([[121169]]);
    expect(saved).toEqual([121169]);
    expect(last(states)).toEqual({ kind: "saved", km: 121169 });
  });

  it("sortie du champ : écriture immédiate, sans doublon avec la minuterie ni le clic", async () => {
    const { c, save } = controller();
    c.setManual("121169");
    c.blur();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2000);
    c.blur();
    expect(await c.confirm()).toBe(true);
    expect(await c.flush()).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("saisie modifiée pendant une requête : la dernière valeur part ensuite, jamais en parallèle", async () => {
    const first = deferred();
    const save = vi.fn((km: number) => (km === 121169 ? first.promise : Promise.resolve()));
    const { c, saved } = controller({ save });
    c.setManual("121169");
    c.blur();
    c.setManual("121170");
    const leaving = c.flush();
    expect(save.mock.calls).toEqual([[121169]]);
    first.resolve();
    expect(await leaving).toBe(true);
    expect(save.mock.calls).toEqual([[121169], [121170]]);
    expect(saved).toEqual([121169, 121170]);
  });

  it("vide, zéro ou hors borne : jamais enregistré, jamais transformé en zéro", async () => {
    const { c, save, states } = controller();
    for (const raw of ["", "0", "9999999"]) { c.setManual(raw); c.blur(); await vi.advanceTimersByTimeAsync(1000); }
    expect(save).not.toHaveBeenCalled();
    expect(await c.flush()).toBe(false);
    expect(last(states)).toEqual({ kind: "invalid" });
    c.setManual("");
    expect(await c.flush()).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  it("valeur inférieure au dernier kilométrage : aucune écriture ni modale pendant la frappe, validation explicite requise", async () => {
    const { c, save, states, confirmLower } = controller();
    for (const raw of ["9", "99", "999", "9990", "99900"]) { c.setManual(raw); await vi.advanceTimersByTimeAsync(800); }
    c.blur();
    expect(save).not.toHaveBeenCalled();
    expect(confirmLower).not.toHaveBeenCalled();
    expect(last(states)).toEqual({ kind: "needs_confirm", km: 99900, previous: 100000 });
    expect(await c.flush()).toBe(false); // refus => on ne quitte pas la zone
    expect(confirmLower).toHaveBeenCalledTimes(1);
    confirmLower.mockReturnValue(true);
    expect(await c.confirm()).toBe(true);
    expect(save.mock.calls).toEqual([[99900]]);
  });

  it("lecture OCR ou ancienne valeur seule : jamais enregistrée sans clic ; corrigée à la main : enregistrée", async () => {
    const { c, save } = controller({ initial: 100500 });
    c.blur();
    expect(await c.flush()).toBe(true);
    c.setDetected("121169");
    c.blur();
    await vi.advanceTimersByTimeAsync(2000);
    expect(await c.flush()).toBe(true);
    expect(save).not.toHaveBeenCalled();
    c.setManual("121168");
    await vi.advanceTimersByTimeAsync(700);
    expect(save.mock.calls).toEqual([[121168]]);
  });

  it("échec d'écriture : erreur visible, navigation refusée, réessai possible", async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue(undefined);
    const { c, states, saved } = controller({ save });
    c.setManual("121169");
    expect(await c.flush()).toBe(false);
    expect(last(states)).toEqual({ kind: "error" });
    expect(saved).toEqual([]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(1); // pas de réessai en boucle
    expect(await c.confirm()).toBe(true);
    expect(saved).toEqual([121169]);
  });
});

describe("saveMileage : erreurs Supabase réelles", () => {
  const opts = { vehicleId: "veh", inspectionId: "tour", mileage: 121169, previous: 100000 };
  it("écrit tour, point, véhicule, historique puis proposition", async () => {
    await saveMileage(opts);
    expect(db.calls).toEqual([
      "vehicle_inspections.update", "inspection_points.select", "inspection_points.update",
      "vehicles.update", "mileage_history.insert", "dms_update_proposals.insert",
    ]);
  });
  it.each(["vehicle_inspections.update", "inspection_points.update", "vehicles.update", "mileage_history.insert", "dms_update_proposals.insert"])(
    "erreur renvoyée par %s => échec, pas de faux succès",
    async (step) => {
      db.fail = step;
      await expect(saveMileage(opts)).rejects.toThrow(/mileage_/);
    },
  );
  it("tour non modifié (aucune ligne renvoyée) => échec avant toute autre écriture", async () => {
    db.empty = ["vehicle_inspections.update"];
    await expect(saveMileage(opts)).rejects.toThrow(/mileage_inspection/);
    expect(db.calls).toEqual(["vehicle_inspections.update"]);
  });
  it("point kilométrage non modifié (zéro ligne, sans erreur) => échec, rien d'écrit ensuite", async () => {
    db.empty = ["inspection_points.update"];
    await expect(saveMileage(opts)).rejects.toThrow(/mileage_point/);
    expect(db.calls).toEqual(["vehicle_inspections.update", "inspection_points.select", "inspection_points.update"]);
  });
  it("fiche véhicule non modifiée (zéro ligne, sans erreur) => échec, pas d'historique", async () => {
    db.empty = ["vehicles.update"];
    await expect(saveMileage(opts)).rejects.toThrow(/mileage_vehicle/);
    expect(db.calls).not.toContain("mileage_history.insert");
  });
});

/** Même enchaînement que l'écran du tour : « Continuer » attend la carte avant de changer de zone. */
function Harness({ fallback = false }: { fallback?: boolean }) {
  const flush: MileageFlushRef = useRef(null);
  const [mileage, setMileage] = useState<number | null>(null);
  const [zone, setZone] = useState(1);
  if (zone === 2) return <p>Zone 2 — {mileage ? `${mileage} km` : "Kilométrage non enregistré"}</p>;
  return (
    <div>
      {fallback ? (
        <MileageManualFallback vehicleId="veh" inspectionId="tour" previous={100000} onSaved={setMileage} onRetry={() => {}} flushRef={flush} />
      ) : (
        <MileageCard vehicleId="veh" inspectionId="tour" previous={100000} current={mileage} onSaved={setMileage} flushRef={flush} />
      )}
      <button onClick={() => void (async () => { if (flush.current && !(await flush.current())) return; setZone(2); })()}>Continuer</button>
    </div>
  );
}
const type = (v: string) => fireEvent.change(screen.getByLabelText("Kilométrage compteur"), { target: { value: v } });

describe.each([["carte", false], ["repli manuel", true]])("écran du tour — %s", (_n, fallback) => {
  it("saisie sans clic sur Confirmer : enregistrée après la pause, état « Enregistré », sans toast", async () => {
    render(<Harness fallback={fallback} />);
    type("121169");
    expect(screen.getByRole("status").textContent).toBe("Enregistrement…");
    expect(db.calls).toEqual([]);
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(screen.getByRole("status").textContent).toContain("Enregistré : 121");
    expect(db.calls.filter((c) => c === "vehicle_inspections.update")).toHaveLength(1);
    expect(db.calls.filter((c) => c === "mileage_history.insert")).toHaveLength(1);
    expect(mocks.toastOk).not.toHaveBeenCalled();
  });

  it("« Continuer » juste après la frappe : attend l'enregistrement puis affiche le bon kilométrage", async () => {
    render(<Harness fallback={fallback} />);
    type("121169");
    fireEvent.click(screen.getByRole("button", { name: "Continuer" }));
    expect(screen.queryByText(/Zone 2/)).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText("Zone 2 — 121169 km")).toBeTruthy();
    expect(db.calls.filter((c) => c === "mileage_history.insert")).toHaveLength(1);
  });

  it("enregistrement lent : on reste sur la zone tant que la base n'a pas répondu, puis on avance", async () => {
    const gate = deferred();
    db.gate = gate.promise;
    render(<Harness fallback={fallback} />);
    type("121169");
    fireEvent.click(screen.getByRole("button", { name: "Continuer" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(db.calls).toEqual(["vehicle_inspections.update"]);
    expect(screen.queryByText(/Zone 2/)).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("Enregistrement…");
    gate.resolve();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText("Zone 2 — 121169 km")).toBeTruthy();
  });

  it("erreur Supabase : on reste sur la zone, valeur conservée, erreur visible", async () => {
    db.fail = "vehicle_inspections.update";
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Harness fallback={fallback} />);
    type("121169");
    fireEvent.click(screen.getByRole("button", { name: "Continuer" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.queryByText(/Zone 2/)).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Kilométrage non enregistré");
    expect((screen.getByLabelText("Kilométrage compteur") as HTMLInputElement).value).toBe("121169");
    spy.mockRestore();
  });
});
