/**
 * Contrôle manuel des 4 pneus quand l'analyse automatique échoue en fin de tour.
 * Règles pures : aucun statut par défaut, aucune mesure inventée (seules les
 * profondeurs saisies sont enregistrées, « non mesurée » est un choix explicite).
 */
import { finiteOrNull } from "./measure";
import { DEPTH_MAX_MM, DEPTH_MIN_MM, normalizeTireStep, wearLevel } from "./tire-step";
import { TOUR_TIRE_KEYS, type TourTireKey } from "./tour-tire-analysis";
import type { TireStatus } from "./tour-tire-correction";

/** Pourquoi l'analyse automatique n'a pas abouti (affichage et choix proposés). */
export type TourTireFailureReason = "unavailable" | "budget" | "missing_photos" | "invalid_response" | "other" | "timeout" | "operator";

export const TOUR_TIRE_FAILURE_TITLE: Record<TourTireFailureReason, string> = {
  unavailable: "Service d’analyse temporairement indisponible",
  budget: "Analyse automatique bloquée : budget ou quota atteint",
  missing_photos: "Photos pneus incomplètes",
  invalid_response: "Analyse automatique inexploitable",
  other: "Analyse automatique impossible",
  timeout: "Analyse automatique trop longue",
  operator: "Analyse automatique interrompue",
};

/** Modèle de secours déjà validé dans le projet (État pneus, lecture Renault) ; jamais utilisé sans clic. */
export const TOUR_TIRES_FALLBACK_MODEL = { id: "google/gemini-3.8-flash", label: "Gemini 3.8 Flash" } as const;

export function tourTireFailureReason(res: { blocked?: boolean; status?: number; httpStatus?: number | null }): TourTireFailureReason {
  const status = res.status ?? res.httpStatus ?? null;
  if (status === 402 || (res.blocked && status == null)) return "budget";
  if (status == null || status >= 500 || status === 429 || status === 408) return "unavailable";
  return "other";
}

/** Relance de secours proposée seulement après une panne du service (5xx ou réseau), jamais sur budget/quota. */
export function tourTireFallbackOffered(res: { blocked?: boolean; status?: number; httpStatus?: number | null }, usedModel: string): boolean {
  if (res.blocked || usedModel === TOUR_TIRES_FALLBACK_MODEL.id) return false;
  const status = res.status ?? res.httpStatus ?? null;
  return status == null || status >= 500;
}

export type ManualTireEntry = {
  status: TireStatus | null;
  inner: string; center: string; outer: string;
  /** Choix explicite de l'opérateur : aucune profondeur relevée sur cette roue. */
  depthNotMeasured: boolean;
  comment: string;
};
export type ManualTireEntries = Record<TourTireKey, ManualTireEntry>;

export const emptyManualTire = (): ManualTireEntry => ({ status: null, inner: "", center: "", outer: "", depthNotMeasured: false, comment: "" });

export const TOUR_TIRE_SHORT: Record<TourTireKey, string> = { pneu_avg: "AVG", pneu_avd: "AVD", pneu_arg: "ARG", pneu_ard: "ARD" };

type PointLike = { point_key: string; status: string; comment?: string | null; tire_analysis?: unknown };

/** Reprise : seul un contrôle manuel DÉJÀ validé par un opérateur est rechargé ; jamais un statut par défaut. */
export function preloadManualTires(points: PointLike[], draft?: Partial<Record<TourTireKey, Partial<ManualTireEntry>>> | null): ManualTireEntries {
  const out = {} as ManualTireEntries;
  for (const key of TOUR_TIRE_KEYS) {
    const entry = emptyManualTire();
    const p = points.find((x) => x.point_key === key);
    entry.comment = (p?.comment ?? "").trim();
    const mc = (p?.tire_analysis as { manualControl?: { status?: string; depths?: Record<string, unknown>; depthNotMeasured?: boolean } } | null)?.manualControl;
    if (p && mc && (p.status === "ok" || p.status === "watch" || p.status === "defect") && mc.status === p.status) {
      entry.status = p.status;
      for (const [f, k] of [["inner", "inner_mm"], ["center", "center_mm"], ["outer", "outer_mm"]] as const) {
        const n = finiteOrNull(mc.depths?.[k]);
        entry[f] = n === null ? "" : String(n);
      }
      entry.depthNotMeasured = mc.depthNotMeasured === true;
    }
    const d = draft?.[key];
    if (d) {
      if (d.status === "ok" || d.status === "watch" || d.status === "defect" || d.status === null) entry.status = d.status;
      for (const f of ["inner", "center", "outer", "comment"] as const) if (typeof d[f] === "string") entry[f] = d[f];
      if (typeof d.depthNotMeasured === "boolean") entry.depthNotMeasured = d.depthNotMeasured;
    }
    out[key] = entry;
  }
  return out;
}

type Depths = { inner_mm: number | null; center_mm: number | null; outer_mm: number | null };

function parseDepths(e: ManualTireEntry): { depths: Depths; invalid: boolean } {
  let invalid = false;
  const one = (raw: string): number | null => {
    if (!raw.trim()) return null;
    const n = finiteOrNull(raw);
    if (n === null || n < DEPTH_MIN_MM || n > DEPTH_MAX_MM) { invalid = true; return null; }
    return n;
  };
  const depths = { inner_mm: one(e.inner), center_mm: one(e.center), outer_mm: one(e.outer) };
  return { depths, invalid };
}

export type ManualTireIssue = { key: TourTireKey; messages: string[] };

/** Champs manquants ou incohérents, roue par roue. Liste vide = validation possible. */
export function validateManualTires(entries: Partial<ManualTireEntries>): ManualTireIssue[] {
  const issues: ManualTireIssue[] = [];
  for (const key of TOUR_TIRE_KEYS) {
    const e = entries[key] ?? emptyManualTire();
    const messages: string[] = [];
    const { depths, invalid } = parseDepths(e);
    const values = [depths.inner_mm, depths.center_mm, depths.outer_mm].filter((v): v is number => v !== null);
    if (!e.status) messages.push("statut à choisir");
    if (invalid) messages.push(`profondeur invalide (entre ${DEPTH_MIN_MM} et ${DEPTH_MAX_MM} mm)`);
    else if (!values.length && !e.depthNotMeasured) messages.push("profondeur à saisir, ou cocher « Profondeur non mesurée »");
    if (e.status === "ok" && values.some((v) => wearLevel(v) === "critique")) messages.push("profondeur au minimum légal : le statut OK est impossible");
    if ((e.status === "watch" || e.status === "defect") && !e.comment.trim()) messages.push("commentaire obligatoire pour une anomalie");
    if (messages.length) issues.push({ key, messages });
  }
  return issues;
}

export type ManualTirePatch = {
  status: TireStatus;
  measure_value: string | null;
  measure_unit: "mm";
  comment: string | null;
  tire_analysis: Record<string, unknown>;
};

/**
 * Enregistrement d'une roue contrôlée à la main. Ne produit aucun champ « IA »
 * (ni marque, ni dimension, ni estimation) : statut choisi + profondeurs saisies.
 */
export function buildManualTirePatch(
  entry: ManualTireEntry,
  ctx: { actor: { id: string | null; name: string | null }; reason: TourTireFailureReason | null; now?: Date },
): ManualTirePatch {
  if (!entry.status) throw new Error("Statut pneu manquant.");
  const { depths } = parseDepths(entry);
  const values = [depths.inner_mm, depths.center_mm, depths.outer_mm].filter((v): v is number => v !== null);
  const at = (ctx.now ?? new Date()).toISOString();
  const tourStep = values.length
    ? normalizeTireStep({ depth: { ...depths, points_mm: values, note: "Profondeur relevée par l’opérateur (contrôle manuel)" } })
    : null;
  return {
    status: entry.status,
    measure_value: values.length ? String(Math.min(...values)) : null,
    measure_unit: "mm",
    comment: entry.comment.trim() || null,
    tire_analysis: {
      tourStep,
      manualStatus: entry.status,
      manualControl: {
        source: "operateur", at, byId: ctx.actor.id, byName: ctx.actor.name,
        aiFailure: ctx.reason, status: entry.status, depths, depthNotMeasured: !values.length,
      },
    },
  };
}

/* Brouillon local (onglet) : la saisie survit à un retour au tour ou à un rechargement. */
const DRAFT_PREFIX = "dda.tourTiresManual.";
export function readManualDraft(tourId: string): Partial<Record<TourTireKey, Partial<ManualTireEntry>>> | null {
  try {
    const raw = typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(DRAFT_PREFIX + tourId);
    const v: unknown = raw ? JSON.parse(raw) : null;
    return v && typeof v === "object" ? (v as Partial<Record<TourTireKey, Partial<ManualTireEntry>>>) : null;
  } catch { return null; }
}
export function writeManualDraft(tourId: string, entries: ManualTireEntries | null) {
  try {
    if (typeof sessionStorage === "undefined") return;
    if (entries) sessionStorage.setItem(DRAFT_PREFIX + tourId, JSON.stringify(entries));
    else sessionStorage.removeItem(DRAFT_PREFIX + tourId);
  } catch { /* stockage indisponible : la saisie reste à l'écran */ }
}
