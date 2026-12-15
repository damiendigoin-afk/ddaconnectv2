/** Écran « Analyse des 4 pneus » de fin de tour : lance UNE analyse IA groupée, attente, puis correction/validation. */
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { tourTireAnalysisError } from "@/lib/tour-tire-analysis-error";

import { AppShell } from "@/components/AppShell";
import { TireTreadOverlay } from "@/components/TireTreadOverlay";
import { estimatedAnalysisProgress, replacementRecommendation, TOUR_TIRE_ANALYSIS_DEADLINE_MS, TOUR_TIRE_KEYS, type TourTireKey } from "@/lib/tour-tire-analysis";
import { EXPERIMENTAL_DEPTH_NOTICE, zoneLabels, type TireStepResult } from "@/lib/tire-step";
import { autoStatusFromResult, TIRE_STATUS_LABEL, type TireEditState, type TireStatus } from "@/lib/tour-tire-correction";
import {
  emptyManualTire, preloadManualTires, readManualDraft, TOUR_TIRE_FAILURE_TITLE, TOUR_TIRE_SHORT, validateManualTires, writeManualDraft,
  type ManualTireEntries, type ManualTireEntry, type ManualTireIssue, type TourTireFailureReason,
} from "@/lib/tour-tire-manual";

export type TourTiresRun =
  | { ok: true; results: Record<TourTireKey, TireStepResult>; proof?: Partial<Record<TourTireKey, { mainPhotoUrl?: string | null }>> }
  | { ok: false; error: string; reason?: TourTireFailureReason | null; fallbackLabel?: string | null };

/** Contrôle d'une analyse en cours : annulation réseau et signal « résultat complet reçu » (avant enregistrement). */
export type TourTiresRunControl = { signal: AbortSignal; onReceived: () => void };

const STOP_MESSAGE: Record<"timeout" | "operator", string> = {
  timeout: `L’analyse automatique n’a pas répondu en ${TOUR_TIRE_ANALYSIS_DEADLINE_MS / 1000} secondes.`,
  operator: "Analyse automatique interrompue à votre demande.",
};

export type TourTiresManualPhoto = { label: string; url: string };
export type TourTiresManual = {
  /** Photos déjà prises et roues enregistrées ; aucun appel d'analyse. */
  load: () => Promise<{
    photos: Partial<Record<TourTireKey, TourTiresManualPhoto[]>>;
    points: { point_key: string; status: string; comment?: string | null; tire_analysis?: unknown }[];
  }>;
  /** Enregistre les statuts/mesures saisis puis lance la clôture habituelle. */
  onValidate: (entries: ManualTireEntries, reason: TourTireFailureReason | null) => Promise<void>;
};

type Props = {
  plate: string;
  tourId: string;
  run: (force: boolean, opts?: { fallback: true }, control?: TourTiresRunControl) => Promise<TourTiresRun>;
  /** Contrôle manuel proposé dès que l'analyse automatique échoue. */
  manual?: TourTiresManual;
  onValidate: (results: Partial<Record<TourTireKey, TireStepResult>>) => Promise<void>;
  onBack: () => void;
  /** Mode édition (tour clôturé) : données enregistrées préchargées, AUCUN appel IA automatique. */
  edit?: {
    initial: Partial<Record<TourTireKey, TireEditState>>;
    proof: Partial<Record<TourTireKey, { mainPhotoUrl?: string | null }>>;
    /** Relance IA volontaire : ne doit rien enregistrer. */
    rerun: (control?: TourTiresRunControl) => Promise<TourTiresRun>;
    onSave: (edits: Partial<Record<TourTireKey, TireEditState>>) => Promise<{ missingReason?: TourTireKey[] } | void>;
  };
};

export function TourTiresAnalysis(props: Props) {
  return props.edit ? <TourTiresEdit {...props} edit={props.edit} /> : <TourTiresInitial {...props} />;
}

function TourTiresInitial({ plate, tourId, run, onValidate, onBack, manual }: Props) {
  const [state, setState] = useState<"running" | "review" | "error" | "manual">("running");
  const [reason, setReason] = useState<TourTireFailureReason | null>(null);
  const [fallbackLabel, setFallbackLabel] = useState<string | null>(null);
  const [progress, setProgress] = useState(4);
  const [error, setError] = useState("");
  const [results, setResults] = useState<Partial<Record<TourTireKey, TireStepResult>>>({});
  const [proof, setProof] = useState<Partial<Record<TourTireKey, { mainPhotoUrl?: string | null }>>>({});
  const inFlight = useRef(false);
  const started = useRef(false);
  // Chaque lancement porte un numéro : une réponse dont le numéro n'est plus courant est ignorée.
  const seq = useRef(0);
  const live = useRef<{ abort: AbortController; tick: number; deadline: number } | null>(null);

  function release() {
    const l = live.current; live.current = null;
    if (l) { window.clearInterval(l.tick); window.clearTimeout(l.deadline); }
    inFlight.current = false;
    return l;
  }

  /** Délai dépassé ou clic « Saisie manuelle » : requête annulée, réponse tardive neutralisée, formulaire manuel immédiat. */
  function stop(why: "timeout" | "operator") {
    if (!live.current) return;
    seq.current += 1;
    release()?.abort.abort();
    setReason(why); setError(STOP_MESSAGE[why]); setFallbackLabel(null);
    setState(manual ? "manual" : "error");
  }

  async function launch(force: boolean, fallback = false) {
    if (inFlight.current) return;
    inFlight.current = true;
    const mine = ++seq.current;
    setState("running"); setError(""); setProgress(4); setReason(null); setFallbackLabel(null);
    const t0 = Date.now();
    const abort = new AbortController();
    const onDeadline = () => { if (seq.current === mine) stop("timeout"); };
    live.current = {
      abort,
      tick: window.setInterval(() => setProgress(estimatedAnalysisProgress(Date.now() - t0)), 350),
      deadline: window.setTimeout(onDeadline, TOUR_TIRE_ANALYSIS_DEADLINE_MS),
    };
    const control: TourTiresRunControl = {
      signal: abort.signal,
      // Résultat complet reçu à temps : l'enregistrement dispose à son tour du même délai, jamais d'attente sans fin.
      onReceived: () => {
        const l = live.current; if (seq.current !== mine || !l) return;
        window.clearTimeout(l.deadline); l.deadline = window.setTimeout(onDeadline, TOUR_TIRE_ANALYSIS_DEADLINE_MS);
      },
    };
    try {
      const r = fallback ? await run(false, { fallback: true }, control) : await run(force, undefined, control);
      if (seq.current !== mine) return;
      if (!r.ok) { setError(r.error || "Analyse IA impossible."); setReason(r.reason ?? "other"); setFallbackLabel(r.fallbackLabel ?? null); setState("error"); return; }
      setResults(r.results); setProof(r.proof ?? {}); setProgress(100); setState("review");
    } catch (e) {
      if (seq.current !== mine) return;
      setError(tourTireAnalysisError(e)); setReason("unavailable"); setState("error");
    } finally { if (seq.current === mine) release(); }
  }

  // Déclenchement automatique, une seule fois, à l'ouverture (clic « Terminer le tour »).
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void launch(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setDepth(key: TourTireKey, field: "inner_mm" | "center_mm" | "outer_mm", value: number | null) {
    setResults((all) => {
      const current = all[key]; if (!current) return all;
      const depth = { ...current.depth, [field]: value };
      depth.points_mm = [depth.inner_mm, depth.center_mm, depth.outer_mm].filter((v): v is number => v !== null);
      return { ...all, [key]: { ...current, depth } };
    });
  }

  const recommendation = replacementRecommendation(results);
  return (
    <AppShell title="Analyse des 4 pneus" subtitle={plate} back={{ to: "/tour/$tourId", params: { tourId } }}>
      <div className="space-y-4">
        {state === "running" ? (
          <section className="card-surface space-y-3 p-5 text-center" role="status">
            <Loader2 className="mx-auto h-9 w-9 animate-spin text-brand" />
            <h2 className="font-extrabold uppercase">Analyse IA en cours</h2>
            <div className="h-3 overflow-hidden rounded-full bg-secondary"><div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} /></div>
            <p className="text-sm font-bold">{progress} % estimé</p>
            <p className="text-xs text-muted-foreground">Les 12 photos des quatre roues sont analysées ensemble. Sans réponse en {TOUR_TIRE_ANALYSIS_DEADLINE_MS / 1000} secondes, la saisie manuelle s’ouvre automatiquement.</p>
            {manual ? (
              <Button onClick={() => stop("operator")} className="h-auto min-h-12 w-full whitespace-normal rounded-xl bg-brand px-4 py-4 text-base font-extrabold uppercase text-brand-foreground">Saisie manuelle</Button>
            ) : null}
          </section>
        ) : null}
        {state === "error" ? (
          <section className="card-surface space-y-3 border-2 border-destructive p-4" role="alert">
            <h2 className="font-extrabold uppercase text-destructive">{TOUR_TIRE_FAILURE_TITLE[reason ?? "other"]}</h2>
            <p className="font-bold text-destructive">{error}</p>
            <p className="text-sm">
              {reason === "missing_photos"
                ? "Les photos déjà prises sont conservées. Reprenez seulement les photos manquantes, ou contrôlez les pneus manuellement."
                : reason === "budget"
                  ? "Vos photos et vos saisies sont conservées. L’analyse automatique ne peut pas être relancée pour le moment : contrôlez les pneus manuellement pour terminer."
                  : "Vos photos et vos saisies sont conservées. Vous pouvez relancer l’analyse ou contrôler les pneus manuellement pour terminer."}
            </p>
            {manual ? (
              <Button onClick={() => setState("manual")} className="h-auto w-full whitespace-normal rounded-xl bg-brand px-4 py-4 text-base font-extrabold uppercase text-brand-foreground">Contrôler les pneus manuellement et terminer</Button>
            ) : null}
            {reason !== "budget" && reason !== "missing_photos" ? (
              <Button variant="outline" onClick={() => void launch(/inexploitable|Réponse IA illisible/i.test(error))} className="w-full rounded-xl border-2 border-border px-4 py-3 font-bold uppercase">Réessayer</Button>
            ) : null}
            {fallbackLabel ? (
              <Button variant="outline" onClick={() => void launch(false, true)} className="h-auto w-full whitespace-normal rounded-xl border-2 border-border px-4 py-3 font-bold uppercase">Relancer avec le modèle de secours ({fallbackLabel})</Button>
            ) : null}
            <Button variant="outline" onClick={onBack} className="w-full rounded-xl border-2 border-border px-4 py-3 font-bold uppercase">Revenir au tour</Button>
          </section>
        ) : null}
        {state === "manual" && manual ? (
          <ManualTires tourId={tourId} manual={manual} reason={reason} onCancel={() => setState("error")} />
        ) : null}
        {state === "review" ? (
          <>
            <section className="card-surface p-4">
              <h2 className="font-extrabold uppercase">Synthèse des quatre roues</h2>
              <p className="mt-1 text-sm font-bold">{recommendation.label}</p>
              <p className="mt-1 text-xs text-muted-foreground">{EXPERIMENTAL_DEPTH_NOTICE}</p>
            </section>
            {TOUR_TIRE_KEYS.map((key) => {
              const r = results[key]; if (!r) return null;
              const src = proof[key]?.mainPhotoUrl; const labels = zoneLabels(r.depth.inner_side);
              return (
                <section key={key} className="card-surface space-y-3 p-4" data-testid={`wheel-${key}`}>
                  <h3 className="font-extrabold uppercase">{key.replace("pneu_", "Pneu ")}</h3>
                  {src ? <TireTreadOverlay src={src} values={[r.depth.inner_mm, r.depth.center_mm, r.depth.outer_mm]} labels={labels} onAdjust={(i, v) => setDepth(key, (["inner_mm", "center_mm", "outer_mm"] as const)[i]!, v)} /> : null}
                  <div className="grid grid-cols-3 gap-2">
                    {(["inner_mm", "center_mm", "outer_mm"] as const).map((f, i) => (
                      <label key={f} className="text-center text-[10px] font-bold uppercase">{labels[i]}
                        <input aria-label={`${key} ${labels[i]}`} inputMode="decimal" value={r.depth[f] ?? ""} onChange={(e) => { const n = Number(e.target.value.replace(",", ".")); setDepth(key, f, e.target.value && Number.isFinite(n) ? Math.min(12, Math.max(0, n)) : null); }} className="mt-1 w-full rounded-lg border-2 border-border px-2 py-2 text-center text-lg" />
                      </label>
                    ))}
                  </div>
                  <p className="text-sm"><b>Usure :</b> {r.wear.pattern ?? "non déterminée"} · <b>Témoin :</b> {r.wear.wear_indicator ?? "non déterminé"}</p>
                  <p className="text-sm text-muted-foreground">{r.wear.recommendation ?? r.wear.observations.join(" · ")}</p>
                </section>
              );
            })}
            <button onClick={() => void onValidate(results)} className="w-full rounded-xl bg-brand px-4 py-5 text-lg font-extrabold uppercase text-brand-foreground">Valider les pneus et terminer</button>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}

const STATUS_ORDER: TireStatus[] = ["ok", "watch", "defect"];
const STATUS_ON: Record<TireStatus, string> = {
  ok: "border-status-ok bg-status-ok-soft text-status-ok",
  watch: "border-status-watch bg-status-watch-soft text-status-watch",
  defect: "border-status-defect bg-status-defect-soft text-status-defect",
};

/** Contrôle manuel après échec de l'analyse : aucun statut présélectionné, aucune mesure préremplie par l'IA. */
function ManualTires({ tourId, manual, reason, onCancel }: { tourId: string; manual: TourTiresManual; reason: TourTireFailureReason | null; onCancel: () => void }) {
  const [entries, setEntries] = useState<ManualTireEntries | null>(null);
  const [photos, setPhotos] = useState<Partial<Record<TourTireKey, TourTiresManualPhoto[]>>>({});
  const [loadError, setLoadError] = useState("");
  const [issues, setIssues] = useState<ManualTireIssue[]>([]);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const loading = useRef(false);

  async function load() {
    if (loading.current) return;
    loading.current = true; setLoadError("");
    try {
      const r = await manual.load();
      setPhotos(r.photos);
      setEntries(preloadManualTires(r.points, readManualDraft(tourId)));
    } catch {
      // Les photos sont un confort : sans elles, la saisie reste possible.
      setLoadError("Photos ou saisies précédentes non chargées. Vous pouvez tout de même saisir le contrôle.");
      setEntries(preloadManualTires([], readManualDraft(tourId)));
    } finally { loading.current = false; }
  }
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  function patch(key: TourTireKey, p: Partial<ManualTireEntry>) {
    setEntries((all) => {
      if (!all) return all;
      const next = { ...all, [key]: { ...(all[key] ?? emptyManualTire()), ...p } };
      writeManualDraft(tourId, next);
      return next;
    });
    setIssues((list) => list.filter((i) => i.key !== key));
  }

  async function submit() {
    if (busy || !entries) return;
    const found = validateManualTires(entries);
    setIssues(found); setSaveError("");
    if (found.length) return;
    setBusy(true);
    try { await manual.onValidate(entries, reason); writeManualDraft(tourId, null); }
    catch (e) { setSaveError(e instanceof Error && e.message ? e.message : "Contrôle non enregistré. Réessayez : votre saisie est conservée."); }
    finally { setBusy(false); }
  }

  if (!entries) return <section className="card-surface p-5 text-center" role="status"><Loader2 className="mx-auto h-7 w-7 animate-spin text-brand" /><p className="mt-2 text-sm font-bold">Chargement des photos…</p></section>;
  return (
    <>
      <section className="card-surface space-y-1 p-4">
        <h2 className="font-extrabold uppercase">Contrôle manuel des 4 pneus</h2>
        <p className="text-sm">{reason === "operator" ? "Vous avez choisi la saisie manuelle." : reason === "timeout" ? STOP_MESSAGE.timeout : "L’analyse automatique n’a pas abouti."} Vos photos sont conservées. Indiquez pour chaque roue ce que vous avez réellement contrôlé : rien n’est prérempli ni déduit des photos.</p>
        {loadError ? <p className="text-sm font-bold text-status-watch">{loadError}</p> : null}
      </section>
      {TOUR_TIRE_KEYS.map((key) => {
        const e = entries[key]; const issue = issues.find((i) => i.key === key); const short = TOUR_TIRE_SHORT[key];
        return (
          <section key={key} className={`card-surface space-y-3 border-2 p-4 ${issue ? "border-destructive" : "border-transparent"}`} data-testid={`manual-${key}`}>
            <h3 className="font-extrabold uppercase">Pneu {short}</h3>
            {photos[key]?.length ? (
              <div className="grid grid-cols-3 gap-2">
                {photos[key]!.map((ph) => (
                  <a key={ph.url} href={ph.url} target="_blank" rel="noreferrer" className="block text-center text-[10px] font-bold uppercase">
                    <img src={ph.url} alt={`${short} ${ph.label}`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
                    {ph.label}
                  </a>
                ))}
              </div>
            ) : <p className="text-xs text-muted-foreground">Aucune photo affichable pour cette roue.</p>}
            <div role="radiogroup" aria-label={`Statut ${short}`} className="grid grid-cols-3 gap-2">
              {STATUS_ORDER.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={e.status === s} onClick={() => patch(key, { status: s })}
                  className={`min-h-11 rounded-lg border-2 px-2 py-2 text-xs font-bold uppercase ${e.status === s ? STATUS_ON[s] : "border-border bg-card text-muted-foreground"}`}>
                  {TIRE_STATUS_LABEL[s]}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {([["inner", "Gauche"], ["center", "Milieu"], ["outer", "Droite"]] as const).map(([f, label]) => (
                <label key={f} className="text-center text-[10px] font-bold uppercase">{label} (mm)
                  <input aria-label={`${short} profondeur ${label}`} inputMode="decimal" disabled={e.depthNotMeasured} value={e[f]} onChange={(ev) => patch(key, { [f]: ev.target.value })}
                    className="mt-1 w-full rounded-lg border-2 border-border px-2 py-2 text-center text-lg disabled:opacity-40" />
                </label>
              ))}
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
              <input type="checkbox" aria-label={`${short} profondeur non mesurée`} checked={e.depthNotMeasured} onChange={(ev) => patch(key, ev.target.checked ? { depthNotMeasured: true, inner: "", center: "", outer: "" } : { depthNotMeasured: false })} className="h-5 w-5" />
              Profondeur non mesurée
            </label>
            <label className="block text-xs font-bold uppercase">Commentaire
              <textarea aria-label={`${short} commentaire`} value={e.comment} onChange={(ev) => patch(key, { comment: ev.target.value })} rows={2}
                className="mt-1 w-full rounded-lg border-2 border-border px-2 py-2 text-sm normal-case" placeholder="Obligatoire si à surveiller ou à remplacer" />
            </label>
            {issue ? <p role="alert" className="text-sm font-bold text-destructive">À compléter : {issue.messages.join(" ; ")}.</p> : null}
          </section>
        );
      })}
      {issues.length ? <p role="alert" className="rounded-lg border-2 border-destructive p-3 text-sm font-bold text-destructive">Contrôle incomplet : {issues.map((i) => TOUR_TIRE_SHORT[i.key]).join(", ")}.</p> : null}
      {saveError ? <p role="alert" className="rounded-lg border-2 border-destructive p-3 text-sm font-bold text-destructive">{saveError}</p> : null}
      <button disabled={busy} aria-busy={busy} onClick={() => void submit()} className="w-full rounded-xl bg-brand px-4 py-5 text-lg font-extrabold uppercase text-brand-foreground disabled:opacity-50">
        {busy ? "Enregistrement…" : "Valider le contrôle manuel et terminer"}
      </button>
      <button disabled={busy} onClick={onCancel} className="w-full rounded-xl border-2 border-border px-4 py-3 text-sm font-bold uppercase">Retour (saisie conservée)</button>
    </>
  );
}

function TourTiresEdit({ plate, tourId, onBack, edit }: Props & { edit: NonNullable<Props["edit"]> }) {
  const [rows, setRows] = useState(edit.initial);
  const [proof, setProof] = useState(edit.proof);
  const [busy, setBusy] = useState<"" | "ai" | "save">("");
  const [error, setError] = useState("");
  const [missing, setMissing] = useState<TourTireKey[]>([]);
  const aiSeq = useRef(0);
  const aiLive = useRef<{ abort: AbortController; deadline: number } | null>(null);

  /** Relance trop longue ou interrompue : valeurs affichées inchangées, écran de nouveau modifiable. */
  function stopAi(why: "timeout" | "operator") {
    const l = aiLive.current; if (!l) return;
    aiLive.current = null; aiSeq.current += 1;
    window.clearTimeout(l.deadline); l.abort.abort();
    setBusy(""); setError(`${STOP_MESSAGE[why]} Les valeurs affichées sont inchangées : corrigez-les manuellement.`);
  }

  function patch(key: TourTireKey, p: Partial<TireEditState>) {
    setRows((all) => { const cur = all[key]; return cur ? { ...all, [key]: { ...cur, ...p } } : all; });
  }
  function setDepth(key: TourTireKey, field: "inner_mm" | "center_mm" | "outer_mm", value: number | null) {
    const cur = rows[key]?.result; if (!cur) return;
    const depth = { ...cur.depth, [field]: value };
    depth.points_mm = [depth.inner_mm, depth.center_mm, depth.outer_mm].filter((v): v is number => v !== null);
    patch(key, { result: { ...cur, depth } });
  }

  async function rerun() {
    if (busy) return;
    if (!window.confirm("Relancer l’analyse IA ? Les valeurs affichées seront remplacées (rien n’est enregistré avant validation).")) return;
    setBusy("ai"); setError("");
    const mine = ++aiSeq.current; const abort = new AbortController();
    aiLive.current = { abort, deadline: window.setTimeout(() => { if (aiSeq.current === mine) stopAi("timeout"); }, TOUR_TIRE_ANALYSIS_DEADLINE_MS) };
    try {
      const r = await edit.rerun({ signal: abort.signal, onReceived: () => {} });
      if (aiSeq.current !== mine) return;
      if (!r.ok) { setError(r.error || "Analyse IA impossible."); return; }
      setRows((all) => {
        const next = { ...all };
        for (const k of TOUR_TIRE_KEYS) { const res = r.results[k]; if (res && next[k]) next[k] = { ...next[k]!, result: res, status: autoStatusFromResult(res) }; }
        return next;
      });
      setProof((p) => ({ ...p, ...(r.proof ?? {}) }));
    } catch (e) { if (aiSeq.current === mine) setError(tourTireAnalysisError(e)); }
    finally {
      if (aiSeq.current === mine) { const l = aiLive.current; aiLive.current = null; if (l) window.clearTimeout(l.deadline); setBusy(""); }
    }
  }

  async function save() {
    if (busy) return;
    setBusy("save"); setError(""); setMissing([]);
    try {
      const r = await edit.onSave(rows);
      if (r && r.missingReason?.length) { setMissing(r.missingReason); setError("Indiquez la raison de chaque correction."); }
    } catch (e) { setError(e instanceof Error && e.message ? e.message : "Corrections non enregistrées."); }
    finally { setBusy(""); }
  }

  const results = Object.fromEntries(TOUR_TIRE_KEYS.flatMap((k) => (rows[k]?.result ? [[k, rows[k]!.result!]] : []))) as Partial<Record<TourTireKey, TireStepResult>>;
  const recommendation = replacementRecommendation(results);
  return (
    <AppShell title="Analyse des 4 pneus" subtitle={plate} back={{ to: "/tour/$tourId", params: { tourId } }}>
      <div className="space-y-4">
        <p className="rounded-lg bg-status-watch-soft px-3 py-2 text-xs font-bold uppercase text-status-watch">Mode édition — résultats enregistrés, l’IA n’est pas relancée automatiquement</p>
        <section className="card-surface p-4">
          <h2 className="font-extrabold uppercase">Synthèse des quatre roues</h2>
          <p className="mt-1 text-sm font-bold">{recommendation.label}</p>
          <p className="mt-1 text-xs text-muted-foreground">{EXPERIMENTAL_DEPTH_NOTICE}</p>
        </section>
        {error ? <p role="alert" className="rounded-lg border-2 border-destructive p-3 text-sm font-bold text-destructive">{error}</p> : null}
        {TOUR_TIRE_KEYS.map((key) => {
          const row = rows[key]; if (!row) return null;
          const r = row.result; const src = proof[key]?.mainPhotoUrl; const labels = zoneLabels(r?.depth.inner_side ?? null);
          return (
            <section key={key} className="card-surface space-y-3 p-4" data-testid={`wheel-${key}`}>
              <h3 className="font-extrabold uppercase">{key.replace("pneu_", "Pneu ")}</h3>
              {src && r ? <TireTreadOverlay src={src} values={[r.depth.inner_mm, r.depth.center_mm, r.depth.outer_mm]} labels={labels} onAdjust={(i, v) => setDepth(key, (["inner_mm", "center_mm", "outer_mm"] as const)[i]!, v)} /> : null}
              {src && !r ? <img src={src} alt={`Bande de roulement ${key}`} className="w-full rounded-lg" /> : null}
              {r ? (
                <div className="grid grid-cols-3 gap-2">
                  {(["inner_mm", "center_mm", "outer_mm"] as const).map((f, i) => (
                    <label key={f} className="text-center text-[10px] font-bold uppercase">{labels[i]}
                      <input aria-label={`${key} ${labels[i]}`} inputMode="decimal" value={r.depth[f] ?? ""} onChange={(e) => { const n = Number(e.target.value.replace(",", ".")); setDepth(key, f, e.target.value && Number.isFinite(n) ? Math.min(12, Math.max(0, n)) : null); }} className="mt-1 w-full rounded-lg border-2 border-border px-2 py-2 text-center text-lg" />
                    </label>
                  ))}
                </div>
              ) : <p className="text-sm text-muted-foreground">Aucune analyse enregistrée pour cette roue.</p>}
              <div role="radiogroup" aria-label={`Statut ${key}`} className="grid grid-cols-3 gap-2">
                {STATUS_ORDER.map((s) => (
                  <button key={s} type="button" role="radio" aria-checked={row.status === s} onClick={() => patch(key, { status: s })}
                    className={`rounded-lg border-2 px-2 py-2 text-xs font-bold uppercase ${row.status === s ? (s === "ok" ? "border-status-ok bg-status-ok-soft text-status-ok" : s === "watch" ? "border-status-watch bg-status-watch-soft text-status-watch" : "border-status-defect bg-status-defect-soft text-status-defect") : "border-border bg-card text-muted-foreground"}`}>
                    {TIRE_STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
              <label className="block text-xs font-bold uppercase">Raison de la correction
                <textarea aria-label={`Raison ${key}`} value={row.reason} onChange={(e) => patch(key, { reason: e.target.value })} rows={2}
                  className={`mt-1 w-full rounded-lg border-2 px-2 py-2 text-sm normal-case ${missing.includes(key) ? "border-destructive" : "border-border"}`} placeholder="Obligatoire si le statut ou une mesure change" />
              </label>
              {r ? <p className="text-sm"><b>Usure :</b> {r.wear.pattern ?? "non déterminée"} · <b>Témoin :</b> {r.wear.wear_indicator ?? "non déterminé"}</p> : null}
            </section>
          );
        })}
        <button disabled={!!busy} onClick={() => void save()} className="w-full rounded-xl bg-brand px-4 py-5 text-lg font-extrabold uppercase text-brand-foreground disabled:opacity-50">
          {busy === "save" ? "Enregistrement…" : "Valider les corrections"}
        </button>
        <button disabled={!!busy} onClick={() => void rerun()} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-border bg-card px-4 py-3 text-sm font-bold uppercase disabled:opacity-50">
          {busy === "ai" ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Relancer l’analyse IA
        </button>
        {busy === "ai" ? (
          <button onClick={() => stopAi("operator")} className="min-h-12 w-full rounded-xl bg-brand px-4 py-4 text-base font-extrabold uppercase text-brand-foreground">Saisie manuelle</button>
        ) : null}
        <button disabled={busy === "save"} onClick={onBack} className="w-full rounded-xl border-2 border-border px-4 py-3 text-sm font-bold uppercase">Retour sans enregistrer</button>
      </div>
    </AppShell>
  );
}
