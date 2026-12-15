// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/AppShell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/components/TireTreadOverlay", () => ({ TireTreadOverlay: () => null }));

import { TourTiresAnalysis, type TourTiresRun } from "@/components/TourTiresAnalysis";
import { parseTourTiresResponse, tourTiresPrompt, TOUR_TIRE_KEYS } from "../tour-tire-analysis";
import { normalizeTireStep } from "../tire-step";

afterEach(cleanup);

const wheel = (mm: number) => ({ sidewall: { size: "205/55 R16 91V" }, wear: { pattern: "reguliere", wear_indicator: "non_visible" }, depth: { inner_mm: mm, center_mm: mm, outer_mm: mm } });
const okRun = (): TourTiresRun => ({ ok: true, results: Object.fromEntries(TOUR_TIRE_KEYS.map((k) => [k, normalizeTireStep(wheel(5.5))])) as never });

describe("Analyse groupée — lecture stricte", () => {
  it("réponse réelle EP-353-YN (hors schéma) => erreur, jamais une synthèse vide", () => {
    const real = { wheels: { pneu_avg: { sidewall: "bon", wear: "bon" }, pneu_avd: { sidewall: "bon", wear: "bon" }, pneu_arg: { sidewall: "bon", wear: "bon" }, pneu_ard: { sidewall: "bon", wear: "bon" } } };
    expect(parseTourTiresResponse(real).ok).toBe(false);
  });
  it("profondeur en tableau [g,m,d] reprise telle quelle", () => {
    const r = parseTourTiresResponse({ wheels: Object.fromEntries(TOUR_TIRE_KEYS.map((k) => [k, { depth: [5, 4.5, 4] }])) });
    expect(r.ok && r.results.pneu_avg.depth).toMatchObject({ inner_mm: 5, center_mm: 4.5, outer_mm: 4 });
  });
  it("une roue vide suffit à refuser le résultat", () => {
    const r = parseTourTiresResponse({ wheels: { pneu_avg: wheel(5), pneu_avd: wheel(5), pneu_arg: wheel(5), pneu_ard: {} } });
    expect(r.ok).toBe(false);
  });
  it("le prompt groupé embarque le schéma État pneus", () => {
    const p = tourTiresPrompt(null);
    expect(p).toContain('"inner_mm"'); expect(p).toContain('"wear_indicator"'); expect(p).toContain('"wheels"');
  });
});

describe("Écran Analyse des 4 pneus", () => {
  it("12 photos => analyse appelée une seule fois, attente, puis 4 roues", async () => {
    let resolve!: (v: TourTiresRun) => void;
    const run = vi.fn(() => new Promise<TourTiresRun>((r) => { resolve = r; }));
    render(<React.StrictMode><TourTiresAnalysis plate="EP-353-YN" tourId="t" run={run} onValidate={vi.fn()} onBack={vi.fn()} /></React.StrictMode>);
    expect(screen.getByText("Analyse IA en cours")).toBeTruthy();
    expect(screen.queryByText(/Synthèse des quatre roues/)).toBeNull();
    resolve(okRun());
    await waitFor(() => expect(screen.getByText(/Synthèse des quatre roues/)).toBeTruthy());
    expect(run).toHaveBeenCalledTimes(1);
    for (const k of TOUR_TIRE_KEYS) expect(screen.getByTestId(`wheel-${k}`)).toBeTruthy();
    expect((screen.getAllByDisplayValue("5.5")).length).toBe(12);
    expect(screen.queryByText(/devis/i)).toBeNull();
  });

  it("erreur IA => message visible + Réessayer, aucune synthèse", async () => {
    const run = vi.fn<(f: boolean) => Promise<TourTiresRun>>().mockResolvedValueOnce({ ok: false, error: "Analyse IA inexploitable pour : ARD." }).mockResolvedValueOnce(okRun());
    render(<TourTiresAnalysis plate="EP-353-YN" tourId="t" run={run} onValidate={vi.fn()} onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("inexploitable"));
    expect(screen.queryByText(/Synthèse des quatre roues/)).toBeNull();
    fireEvent.click(screen.getByText("Réessayer"));
    await waitFor(() => expect(screen.getByText(/Synthèse des quatre roues/)).toBeTruthy());
    expect(run.mock.lastCall?.[0]).toBe(true);
  });

  it("incident serveur => reprise sans forcer un nouvel appel ni valider de données", async () => {
    const run = vi.fn<(f: boolean) => Promise<TourTiresRun>>().mockRejectedValueOnce(new Error("Internal server error")).mockResolvedValueOnce(okRun());
    const onValidate = vi.fn();
    render(<TourTiresAnalysis plate="AZ-665-QG" tourId="t" run={run} onValidate={onValidate} onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("momentanément indisponible"));
    fireEvent.click(screen.getByText("Réessayer"));
    await waitFor(() => expect(screen.getAllByDisplayValue("5.5")).toHaveLength(12));
    expect(run.mock.lastCall?.[0]).toBe(false);
    expect(onValidate).not.toHaveBeenCalled();
  });
});

import { buildTireCorrections, preloadTireEdit } from "../tour-tire-correction";

describe("Correction de l’analyse des 4 pneus (tour clôturé)", () => {
  const step = normalizeTireStep(wheel(5.5));
  const points = TOUR_TIRE_KEYS.map((k) => ({ id: `id-${k}`, point_key: k, status: "ok", tire_analysis: { tourStep: step, corrections: [] } }));
  const initial = () => preloadTireEdit(points);

  it("mode édition : résultats préchargés, AUCUN appel IA à l’ouverture", async () => {
    const run = vi.fn(); const rerun = vi.fn();
    render(<TourTiresAnalysis plate="P" tourId="t" run={run} onValidate={vi.fn()} onBack={vi.fn()} edit={{ initial: initial(), proof: {}, rerun, onSave: vi.fn() }} />);
    expect(screen.getAllByDisplayValue("5.5").length).toBe(12);
    await new Promise((r) => setTimeout(r, 20));
    expect(run).not.toHaveBeenCalled(); expect(rerun).not.toHaveBeenCalled();
  });

  it("retour sans enregistrer n’appelle pas la sauvegarde", () => {
    const onSave = vi.fn(); const onBack = vi.fn();
    render(<TourTiresAnalysis plate="P" tourId="t" run={vi.fn()} onValidate={vi.fn()} onBack={onBack} edit={{ initial: initial(), proof: {}, rerun: vi.fn(), onSave }} />);
    fireEvent.click(screen.getByText("Retour sans enregistrer"));
    expect(onBack).toHaveBeenCalled(); expect(onSave).not.toHaveBeenCalled();
  });

  it("statut AVD OK → À remplacer sans motif : refusé", () => {
    const edits = initial(); edits.pneu_avd = { ...edits.pneu_avd!, status: "defect" };
    const r = buildTireCorrections({ points, edits, actor: { id: "u", name: "Arnaud" }, afterClosure: true });
    expect(r).toEqual({ ok: false, missingReason: ["pneu_avd"] });
  });

  it("statut AVD corrigé avec motif : mesures inchangées, historique avant/après, auteur, date", () => {
    const edits = initial(); edits.pneu_avd = { ...edits.pneu_avd!, status: "defect", reason: "Hernie flanc constatée" };
    const r = buildTireCorrections({ points, edits, actor: { id: "u", name: "Arnaud" }, afterClosure: true, now: new Date("2026-10-29T10:00:00Z") });
    if (!r.ok) throw new Error("refusé");
    expect(r.updates).toHaveLength(1);
    const u = r.updates[0]!;
    expect(u.pointId).toBe("id-pneu_avd"); expect(u.patch.status).toBe("defect"); expect(u.patch.measure_value).toBe("5.5");
    expect(u.entry).toMatchObject({ byName: "Arnaud", at: "2026-10-29T10:00:00.000Z", afterClosure: true, previous: { status: "ok" }, next: { status: "defect", depths: { inner_mm: 5.5 } } });
    expect((u.patch.tire_analysis["corrections"] as unknown[]).length).toBe(1);
  });

  it("correction post-clôture : la confirmation de pression de la roue est conservée", () => {
    const withPressure = points.map((p) => p.point_key === "pneu_avd"
      ? { ...p, tire_analysis: { ...p.tire_analysis, pressure_checked: true } }
      : p);
    const edits = preloadTireEdit(withPressure);
    edits.pneu_avd = { ...edits.pneu_avd!, status: "defect", reason: "Hernie confirmée" };
    const r = buildTireCorrections({ points: withPressure, edits, actor: { id: "u", name: "Damien" }, afterClosure: true });
    if (!r.ok) throw new Error("refusé");
    expect(r.updates[0]!.patch.tire_analysis["pressure_checked"]).toBe(true);
    expect(r.updates[0]!.patch.status).toBe("defect");
  });

  it("aucune modification : rien n’est écrit", () => {
    const r = buildTireCorrections({ points, edits: initial(), actor: { id: "u", name: null }, afterClosure: true });
    expect(r).toEqual({ ok: true, updates: [] });
  });
});

import { mergeTourTireAnalysis, tirePressureState } from "../tour-tire-pressure";
import { buildManualTirePatch, emptyManualTire, preloadManualTires, tourTireFailureReason, tourTireFallbackOffered, validateManualTires, TOUR_TIRES_FALLBACK_MODEL, type ManualTireEntries } from "../tour-tire-manual";
import { TIRE_STEP_DEFAULT_MODEL } from "../tire-step";

describe("Échec de l’analyse => contrôle manuel (incident CT-722-BG)", () => {
  const down: TourTiresRun = { ok: false, error: "Analyse automatique momentanément indisponible.", reason: "unavailable", fallbackLabel: "Gemini 3.8 Flash" };
  const storedPoints = TOUR_TIRE_KEYS.map((k) => ({ point_key: k, status: "ok", comment: null, tire_analysis: { pressure_checked: true } }));
  const manualOf = (onValidate = vi.fn(async () => {})) => ({
    load: vi.fn(async () => ({ photos: Object.fromEntries(TOUR_TIRE_KEYS.map((k) => [k, ["Bande", "Flanc", "Dimension"].map((l) => ({ label: l, url: `https://x/${k}/${l}` }))])), points: storedPoints })),
    onValidate,
  });

  it("503 : motif distinct, une seule tentative, bouton manuel, relance de secours seulement au clic", async () => {
    const run = vi.fn<(f: boolean, o?: { fallback: true }) => Promise<TourTiresRun>>().mockResolvedValueOnce(down).mockResolvedValueOnce(okRun());
    render(<TourTiresAnalysis plate="CT-722-BG" tourId="t503" run={run} onValidate={vi.fn()} onBack={vi.fn()} manual={manualOf()} />);
    await waitFor(() => expect(screen.getByText("Service d’analyse temporairement indisponible")).toBeTruthy());
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Contrôler les pneus manuellement et terminer")).toBeTruthy();
    fireEvent.click(screen.getByText(/Relancer avec le modèle de secours/));
    await waitFor(() => expect(screen.getByText(/Synthèse des quatre roues/)).toBeTruthy());
    expect(run.mock.lastCall?.slice(0, 2)).toEqual([false, { fallback: true }]);
  });

  it("budget : ni Réessayer ni modèle de secours, le manuel reste proposé", async () => {
    const run = vi.fn(async (): Promise<TourTiresRun> => ({ ok: false, error: "Budget atteint", reason: "budget", fallbackLabel: null }));
    render(<TourTiresAnalysis plate="P" tourId="tb" run={run} onValidate={vi.fn()} onBack={vi.fn()} manual={manualOf()} />);
    await waitFor(() => expect(screen.getByText(/budget ou quota atteint/)).toBeTruthy());
    expect(screen.queryByText("Réessayer")).toBeNull();
    expect(screen.queryByText(/modèle de secours/)).toBeNull();
    expect(screen.getByText("Contrôler les pneus manuellement et terminer")).toBeTruthy();
  });

  it("503 -> manuel -> clôture : rien de présélectionné, manques signalés, photos affichées, validation réelle transmise", async () => {
    const onValidate = vi.fn(async () => {}); const manual = manualOf(onValidate);
    const run = vi.fn(async () => down);
    render(<TourTiresAnalysis plate="CT-722-BG" tourId="tm" run={run} onValidate={vi.fn()} onBack={vi.fn()} manual={manual} />);
    await waitFor(() => screen.getByText("Contrôler les pneus manuellement et terminer"));
    fireEvent.click(screen.getByText("Contrôler les pneus manuellement et terminer"));
    await waitFor(() => expect(screen.getByTestId("manual-pneu_avg")).toBeTruthy());
    expect(screen.getAllByRole("img")).toHaveLength(12);
    // Le statut « ok » par défaut du point n'est jamais repris comme une validation.
    expect(screen.getAllByRole("radio").filter((r) => r.getAttribute("aria-checked") === "true")).toHaveLength(0);
    fireEvent.click(screen.getByText("Valider le contrôle manuel et terminer"));
    expect(onValidate).not.toHaveBeenCalled();
    expect(screen.getByText(/Contrôle incomplet : AVG, AVD, ARG, ARD/)).toBeTruthy();
    for (const short of ["AVG", "AVD", "ARG"]) {
      fireEvent.click(screen.getByRole("radiogroup", { name: `Statut ${short}` }).querySelectorAll("button")[0]!);
      fireEvent.click(screen.getByLabelText(`${short} profondeur non mesurée`));
    }
    fireEvent.click(screen.getByRole("radiogroup", { name: "Statut ARD" }).querySelectorAll("button")[2]!);
    fireEvent.change(screen.getByLabelText("ARD profondeur Milieu"), { target: { value: "1,4" } });
    fireEvent.click(screen.getByText("Valider le contrôle manuel et terminer"));
    expect(onValidate).not.toHaveBeenCalled(); // anomalie sans commentaire
    fireEvent.change(screen.getByLabelText("ARD commentaire"), { target: { value: "Usure au témoin" } });
    fireEvent.click(screen.getByText("Valider le contrôle manuel et terminer"));
    await waitFor(() => expect(onValidate).toHaveBeenCalledTimes(1));
    const [entries, reason] = onValidate.mock.calls[0] as unknown as [ManualTireEntries, string];
    expect(reason).toBe("unavailable");
    expect(entries.pneu_avg).toMatchObject({ status: "ok", depthNotMeasured: true, inner: "" });
    expect(entries.pneu_ard).toMatchObject({ status: "defect", center: "1,4", comment: "Usure au témoin" });
    expect(run).toHaveBeenCalledTimes(1); // aucune relance automatique
  });

  it("reprise sans perte : la saisie survit au retour à l’erreur puis au manuel", async () => {
    const manual = manualOf();
    render(<TourTiresAnalysis plate="P" tourId="tr" run={vi.fn(async () => down)} onValidate={vi.fn()} onBack={vi.fn()} manual={manual} />);
    await waitFor(() => screen.getByText("Contrôler les pneus manuellement et terminer"));
    fireEvent.click(screen.getByText("Contrôler les pneus manuellement et terminer"));
    await waitFor(() => screen.getByTestId("manual-pneu_avg"));
    fireEvent.change(screen.getByLabelText("AVG profondeur Gauche"), { target: { value: "5" } });
    fireEvent.click(screen.getByText("Retour (saisie conservée)"));
    fireEvent.click(screen.getByText("Contrôler les pneus manuellement et terminer"));
    await waitFor(() => expect((screen.getByLabelText("AVG profondeur Gauche") as HTMLInputElement).value).toBe("5"));
  });

  it("règles : motif d’échec et offre de secours", () => {
    expect(tourTireFailureReason({ status: 503 })).toBe("unavailable");
    expect(tourTireFailureReason({ httpStatus: null })).toBe("unavailable");
    expect(tourTireFailureReason({ blocked: true })).toBe("budget");
    expect(tourTireFailureReason({ status: 402, blocked: true })).toBe("budget");
    expect(tourTireFallbackOffered({ status: 503 }, TIRE_STEP_DEFAULT_MODEL)).toBe(true);
    expect(tourTireFallbackOffered({ blocked: true }, TIRE_STEP_DEFAULT_MODEL)).toBe(false);
    expect(tourTireFallbackOffered({ status: 429, blocked: true }, TIRE_STEP_DEFAULT_MODEL)).toBe(false);
    expect(tourTireFallbackOffered({ status: 503 }, TOUR_TIRES_FALLBACK_MODEL.id)).toBe(false);
  });

  it("règles : OK impossible sous le minimum légal, profondeur hors bornes refusée", () => {
    const e = Object.fromEntries(TOUR_TIRE_KEYS.map((k) => [k, { ...emptyManualTire(), status: "ok" as const, depthNotMeasured: true }])) as ManualTireEntries;
    expect(validateManualTires(e)).toEqual([]);
    e.pneu_avg = { ...e.pneu_avg, depthNotMeasured: false, center: "1.2" };
    e.pneu_avd = { ...e.pneu_avd, depthNotMeasured: false, center: "40" };
    const issues = validateManualTires(e);
    expect(issues.map((i) => i.key)).toEqual(["pneu_avg", "pneu_avd"]);
    expect(issues[0]!.messages.join()).toContain("minimum légal");
    expect(issues[1]!.messages.join()).toContain("invalide");
  });

  it("enregistrement : pression conservée, aucune donnée IA ni mesure inventée, reprise fidèle", () => {
    const now = new Date("2026-12-11T08:00:00Z");
    const none = buildManualTirePatch({ ...emptyManualTire(), status: "ok", depthNotMeasured: true }, { actor: { id: "u", name: "Dominique" }, reason: "unavailable", now });
    expect(none).toMatchObject({ status: "ok", measure_value: null, comment: null });
    expect(none.tire_analysis["tourStep"]).toBeNull();
    for (const k of ["ai", "final", "grade", "confirmed", "confirmedRef", "quote"]) expect(none.tire_analysis).not.toHaveProperty(k);
    const merged = mergeTourTireAnalysis({ pressure_checked: true }, none.tire_analysis);
    expect(tirePressureState(merged)).toBe("checked");
    expect(merged["manualControl"]).toMatchObject({ byName: "Dominique", aiFailure: "unavailable", depthNotMeasured: true, at: "2026-12-11T08:00:00.000Z" });

    const measured = buildManualTirePatch({ ...emptyManualTire(), status: "watch", inner: "3,5", outer: "2.8", comment: " Usure extérieure " }, { actor: { id: "u", name: null }, reason: null, now });
    expect(measured).toMatchObject({ status: "watch", measure_value: "2.8", measure_unit: "mm", comment: "Usure extérieure" });
    const step = measured.tire_analysis["tourStep"] as ReturnType<typeof normalizeTireStep>;
    expect(step.depth).toMatchObject({ inner_mm: 3.5, center_mm: null, outer_mm: 2.8 });
    expect(step.sidewall.size).toBeNull();
    const back = preloadManualTires([{ point_key: "pneu_avg", status: "watch", comment: "Usure extérieure", tire_analysis: mergeTourTireAnalysis({ pressure_checked: false }, measured.tire_analysis) }]);
    expect(back.pneu_avg).toMatchObject({ status: "watch", inner: "3.5", center: "", outer: "2.8", comment: "Usure extérieure" });
    expect(back.pneu_avd.status).toBeNull();
  });
});

describe("Délai dur de 5 s et saisie manuelle immédiate", () => {
  const storedPoints = TOUR_TIRE_KEYS.map((k) => ({ point_key: k, status: "ok", comment: null, tire_analysis: { pressure_checked: true } }));
  const manualOf = (onValidate = vi.fn(async () => {})) => ({
    load: vi.fn(async () => ({ photos: Object.fromEntries(TOUR_TIRE_KEYS.map((k) => [k, ["Bande", "Flanc", "Dimension"].map((l) => ({ label: l, url: `https://x/${k}/${l}` }))])), points: storedPoints })),
    onValidate,
  });
  type Ctl = { signal: AbortSignal; onReceived: () => void };
  const pending = () => {
    let resolve!: (v: TourTiresRun) => void; let control: Ctl | undefined;
    const run = vi.fn((_f: boolean, _o?: { fallback: true }, c?: Ctl) => { control = c; return new Promise<TourTiresRun>((r) => { resolve = r; }); });
    return { run, resolve: (v: TourTiresRun) => resolve(v), control: () => control! };
  };
  const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); };
  const timers = () => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  afterEach(() => { vi.useRealTimers(); });

  it("réponse complète avant 5 s : comportement existant, aucun formulaire manuel ensuite", async () => {
    timers(); const p = pending(); const manual = manualOf();
    render(<TourTiresAnalysis plate="P" tourId="d1" run={p.run} onValidate={vi.fn()} onBack={vi.fn()} manual={manual} />);
    act(() => { vi.advanceTimersByTime(4_900); });
    expect(screen.getByText("Analyse IA en cours")).toBeTruthy();
    p.resolve(okRun()); await flush();
    expect(screen.getByText(/Synthèse des quatre roues/)).toBeTruthy();
    act(() => { vi.advanceTimersByTime(20_000); });
    expect(screen.getByText(/Synthèse des quatre roues/)).toBeTruthy();
    expect(manual.load).not.toHaveBeenCalled();
    expect(p.control().signal.aborted).toBe(false);
  });

  it("5 s sans réponse : formulaire manuel automatique, requête annulée, 12 photos, rien de prérempli, réponse tardive ignorée", async () => {
    timers(); const p = pending(); const onValidate = vi.fn(async () => {}); const manual = manualOf(onValidate); const onAi = vi.fn();
    render(<TourTiresAnalysis plate="P" tourId="d2" run={p.run} onValidate={onAi} onBack={vi.fn()} manual={manual} />);
    act(() => { vi.advanceTimersByTime(4_999); });
    expect(screen.queryByTestId("manual-pneu_avg")).toBeNull();
    act(() => { vi.advanceTimersByTime(1); }); await flush();
    expect(screen.queryByText("Analyse IA en cours")).toBeNull();
    expect(screen.getByTestId("manual-pneu_avg")).toBeTruthy();
    expect(p.control().signal.aborted).toBe(true);
    expect(screen.getAllByRole("img")).toHaveLength(12);
    expect(screen.getAllByRole("radio").filter((r) => r.getAttribute("aria-checked") === "true")).toHaveLength(0);
    for (const short of ["AVG", "AVD", "ARG", "ARD"]) expect((screen.getByLabelText(`${short} profondeur Milieu`) as HTMLInputElement).value).toBe("");
    fireEvent.change(screen.getByLabelText("AVG profondeur Milieu"), { target: { value: "4,2" } });
    // Réponse tardive : ni écrasement, ni changement d'écran, ni relance.
    p.resolve(okRun()); await flush(); act(() => { vi.advanceTimersByTime(60_000); }); await flush();
    expect(screen.queryByText(/Synthèse des quatre roues/)).toBeNull();
    expect((screen.getByLabelText("AVG profondeur Milieu") as HTMLInputElement).value).toBe("4,2");
    expect(p.run).toHaveBeenCalledTimes(1);
    // Poursuite du tour sans attendre.
    for (const short of ["AVG", "AVD", "ARG", "ARD"]) fireEvent.click(screen.getByRole("radiogroup", { name: `Statut ${short}` }).querySelectorAll("button")[0]!);
    for (const short of ["AVD", "ARG", "ARD"]) fireEvent.click(screen.getByLabelText(`${short} profondeur non mesurée`));
    fireEvent.click(screen.getByText("Valider le contrôle manuel et terminer")); await flush();
    expect(onValidate).toHaveBeenCalledTimes(1);
    const [entries, reason] = onValidate.mock.calls[0] as unknown as [ManualTireEntries, string];
    expect(reason).toBe("timeout");
    expect(entries.pneu_avg).toMatchObject({ status: "ok", center: "4,2" });
    expect(onAi).not.toHaveBeenCalled();
  });

  it("clic « Saisie manuelle » pendant l’analyse : bascule immédiate, annulation, réponse tardive en erreur ignorée", async () => {
    timers(); const p = pending(); const onValidate = vi.fn(async () => {});
    render(<TourTiresAnalysis plate="P" tourId="d3" run={p.run} onValidate={vi.fn()} onBack={vi.fn()} manual={manualOf(onValidate)} />);
    fireEvent.click(screen.getByText("Saisie manuelle")); await flush();
    expect(screen.getByTestId("manual-pneu_avg")).toBeTruthy();
    expect(screen.getByText(/Vous avez choisi la saisie manuelle/)).toBeTruthy();
    expect(p.control().signal.aborted).toBe(true);
    p.resolve({ ok: false, error: "Trop tard", reason: "unavailable" }); await flush(); act(() => { vi.advanceTimersByTime(30_000); }); await flush();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByTestId("manual-pneu_avg")).toBeTruthy();
    expect(p.run).toHaveBeenCalledTimes(1);
  });

  it("résultat reçu à temps mais enregistrement bloqué : nouveau délai de 5 s puis manuel", async () => {
    timers(); const p = pending();
    render(<TourTiresAnalysis plate="P" tourId="d4" run={p.run} onValidate={vi.fn()} onBack={vi.fn()} manual={manualOf()} />);
    act(() => { vi.advanceTimersByTime(4_000); p.control().onReceived(); vi.advanceTimersByTime(4_000); });
    expect(screen.getByText("Analyse IA en cours")).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1_000); }); await flush();
    expect(screen.getByTestId("manual-pneu_avg")).toBeTruthy();
  });

  it("erreur avant 5 s : écran d’erreur habituel, le délai ne rebascule rien ensuite", async () => {
    timers(); const run = vi.fn(async (): Promise<TourTiresRun> => ({ ok: false, error: "Budget atteint", reason: "budget", fallbackLabel: null }));
    render(<TourTiresAnalysis plate="P" tourId="d5" run={run} onValidate={vi.fn()} onBack={vi.fn()} manual={manualOf()} />);
    await flush();
    expect(screen.getByText(/budget ou quota atteint/)).toBeTruthy();
    act(() => { vi.advanceTimersByTime(30_000); }); await flush();
    expect(screen.getByText(/budget ou quota atteint/)).toBeTruthy();
    expect(screen.queryByTestId("manual-pneu_avg")).toBeNull();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("mode édition : relance IA limitée à 5 s, valeurs enregistrées intactes, réponse tardive ignorée", async () => {
    timers(); vi.spyOn(window, "confirm").mockReturnValue(true);
    let resolve!: (v: TourTiresRun) => void; let ctl: Ctl | undefined;
    const rerun = vi.fn((c?: Ctl) => { ctl = c; return new Promise<TourTiresRun>((r) => { resolve = r; }); });
    const initial = Object.fromEntries(TOUR_TIRE_KEYS.map((k) => [k, { result: normalizeTireStep(wheel(6.5)), status: "ok", reason: "" }])) as never;
    render(<TourTiresAnalysis plate="P" tourId="d6" run={vi.fn()} onValidate={vi.fn()} onBack={vi.fn()} edit={{ initial, proof: {}, rerun, onSave: vi.fn() }} />);
    fireEvent.click(screen.getByText(/Relancer l’analyse IA/));
    expect(screen.getByText("Saisie manuelle")).toBeTruthy();
    act(() => { vi.advanceTimersByTime(5_000); });
    expect(ctl!.signal.aborted).toBe(true);
    expect(screen.queryByText("Saisie manuelle")).toBeNull();
    expect((screen.getByText("Valider les corrections") as HTMLButtonElement).disabled).toBe(false);
    resolve(okRun()); await flush();
    expect(screen.getAllByDisplayValue("6.5")).toHaveLength(12);
    expect(screen.queryByDisplayValue("5.5")).toBeNull();
    vi.restoreAllMocks();
  });
});
