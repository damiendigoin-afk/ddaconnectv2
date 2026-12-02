// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ savePressure: vi.fn(), pending: new Map<string, boolean>() }));
vi.mock("@/lib/tour-tire-persistence", () => ({
  saveTourTirePressureChecked: mocks.savePressure,
  pendingTirePressure: (id: string) => mocks.pending.get(id),
  queueTirePressure: (id: string, v: boolean) => mocks.pending.set(id, v),
  flushPendingTirePressure: async () => 0,
}));
vi.mock("@/components/BurstCamera", () => ({ BurstCamera: () => null }));
vi.mock("@/components/PhotoManager", () => ({ PhotoManager: () => null, MediaThumb: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { TirePressureLeaveDialog } from "@/components/TirePressureLeaveDialog";
import { TourTireCapture } from "@/components/TourTireCapture";
import { tirePressureState } from "@/lib/tour-tire-pressure";

type Wheel = { id: string; point_key: string; point_label: string; tire_analysis?: unknown };
const wheel = (key: string, label: string, tire_analysis?: unknown): Wheel => ({
  id: `id-${key}`, point_key: key, point_label: label, ...(tire_analysis === undefined ? {} : { tire_analysis }),
});

/** Même garde que l'écran du tour : « Continuer » en bas de zone, sous les cartes roue. */
function Zone(props: { wheels: Wheel[]; onLeave: () => void }) {
  const [ask, setAsk] = useState(false);
  const missing = props.wheels.filter((w) => mocks.pending.get(w.id) === undefined && tirePressureState(w.tire_analysis) === "unset");
  return (
    <>
      {props.wheels.map((w) => (
        <TourTireCapture key={w.id} inspectionId="tour" point={{ ...w, status: "ok", measure_value: null, measure_unit: null, comment: null }} />
      ))}
      <button type="button" onClick={() => (missing.length ? setAsk(true) : props.onLeave())}>Continuer</button>
      <TirePressureLeaveDialog
        open={ask}
        wheels={missing.map((w) => ({ id: w.id, point_key: w.point_key, point_label: w.point_label }))}
        onBack={() => setAsk(false)}
        onContinue={() => { setAsk(false); props.onLeave(); }}
      />
    </>
  );
}

const avg = () => wheel("pneu_avg", "Pneu avant gauche");
const proceed = () => fireEvent.click(screen.getByRole("button", { name: "Continuer" }));

beforeEach(() => { mocks.savePressure.mockReset(); mocks.savePressure.mockResolvedValue(undefined); mocks.pending.clear(); });
afterEach(cleanup);

describe("TDV guidé — sortie d'étape pneu sans réponse pression", () => {
  it("« Continuer » ouvre une boîte modale qui nomme la roue manquante et prend le focus", () => {
    const onLeave = vi.fn();
    render(<Zone wheels={[avg()]} onLeave={onLeave} />);
    proceed();
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain("Pression non renseignée : Pneu avant gauche");
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(within(dialog).getByRole("button", { name: "Non contrôlée — continuer" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Revenir à la question" })).toBeTruthy();
    expect(onLeave).not.toHaveBeenCalled();
    expect(mocks.savePressure).not.toHaveBeenCalled();
  });

  it.each([{ pressure_checked: true }, { pressure_checked: false }])("réponse déjà renseignée (%o) : navigation directe, aucune boîte ni écriture", (analysis) => {
    const onLeave = vi.fn();
    render(<Zone wheels={[wheel("pneu_avg", "Pneu avant gauche", analysis)]} onLeave={onLeave} />);
    proceed();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(mocks.savePressure).not.toHaveBeenCalled();
  });

  it("« Revenir à la question » ferme sans rien enregistrer et place le focus sur le choix de la bonne roue", async () => {
    const onLeave = vi.fn();
    render(<Zone wheels={[wheel("pneu_avd", "Pneu avant droit", { pressure_checked: true }), avg()]} onLeave={onLeave} />);
    proceed();
    expect(screen.getByRole("alertdialog").textContent).not.toContain("Pneu avant droit");
    fireEvent.click(screen.getByRole("button", { name: "Revenir à la question" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    const group = screen.getByRole("radiogroup", { name: "Pression — Pneu avant gauche" });
    await waitFor(() => expect(group.contains(document.activeElement)).toBe(true));
    expect(mocks.savePressure).not.toHaveBeenCalled();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it("« Non contrôlée — continuer » enregistre false une seule fois puis navigue, double clic ignoré", async () => {
    let release = () => {};
    mocks.savePressure.mockImplementation(() => new Promise<void>((resolve) => { release = resolve; }));
    const onLeave = vi.fn();
    render(<Zone wheels={[avg()]} onLeave={onLeave} />);
    proceed();
    const action = screen.getByRole("button", { name: "Non contrôlée — continuer" });
    fireEvent.click(action);
    fireEvent.click(action);
    await waitFor(() => expect(screen.getByRole("button", { name: "Enregistrement…" }).hasAttribute("disabled")).toBe(true));
    expect(screen.getByRole("button", { name: "Revenir à la question" }).hasAttribute("disabled")).toBe(true);
    expect(onLeave).not.toHaveBeenCalled();
    release();
    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(mocks.savePressure.mock.calls).toEqual([["id-pneu_avg", false]]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("échec d'enregistrement : erreur visible, aucune navigation, nouvel essai possible", async () => {
    mocks.savePressure.mockRejectedValueOnce(new Error("refus"));
    const onLeave = vi.fn();
    render(<Zone wheels={[avg()]} onLeave={onLeave} />);
    proceed();
    fireEvent.click(screen.getByRole("button", { name: "Non contrôlée — continuer" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("n’a pas été enregistrée pour Pneu avant gauche");
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(onLeave).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Non contrôlée — continuer" }));
    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(mocks.savePressure.mock.calls).toEqual([["id-pneu_avg", false], ["id-pneu_avg", false]]);
  });
});
