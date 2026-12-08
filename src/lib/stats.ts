import { supabase } from "@/integrations/supabase/client";
import { BUCKET } from "./photo";

export type ProdEntry = {
  id: string;
  import_id: string;
  site_id: string | null;
  user_id: string | null;
  winmotor_name: string;
  period_start: string;
  period_end: string;
  hours_purchased: number | null;
  hours_spent: number | null;
  hours_billed: number | null;
  productivity_ratio: number | null;
  profitability_ratio: number | null;
};

export type ProdImport = {
  id: string;
  site_id: string | null;
  site_label: string | null;
  period_start: string;
  period_end: string;
  kind: string;
  status: string;
  file_name: string | null;
  storage_path: string | null;
  totals: unknown;
  imported_by_name: string | null;
  created_at: string;
};

export type Operator = {
  id: string;
  alias: string;
  normalized: string;
  user_id: string | null;
  site_id: string | null;
  trade?: string | null;
};

/** Normalisation d'identité : accents, casse, ponctuation, ordre NOM/PRÉNOM indifférent. */
export function normPerson(v: string | null | undefined): string {
  return (v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .sort()
    .join(" ");
}

const MONTHS = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

export function periodLabel(start: string, end?: string): string {
  const s = new Date(`${start}T00:00:00`);
  const e = end ? new Date(`${end}T00:00:00`) : s;
  const label = `${MONTHS[s.getMonth()]} ${s.getFullYear()}`;
  if (end && (e.getMonth() !== s.getMonth() || e.getFullYear() !== s.getFullYear())) {
    return `${label} → ${MONTHS[e.getMonth()]} ${e.getFullYear()}`;
  }
  return label;
}

export function pct(ratio: number | null | undefined): string {
  return ratio === null || ratio === undefined ? "—" : `${Math.round(ratio * 100)} %`;
}

export function hours(v: number | null | undefined): string {
  return v === null || v === undefined ? "—" : `${v.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} h`;
}

export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export function endOfMonth(start: string): string {
  const d = new Date(`${start}T00:00:00`);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ lecture */

export async function fetchMyEntries(userId: string): Promise<ProdEntry[]> {
  const { data, error } = await supabase
    .from("productivity_entries")
    .select("*")
    .eq("user_id", userId)
    .order("period_start", { ascending: false });
  if (error) throw error;
  return (data ?? []) as ProdEntry[];
}

export async function fetchEntriesForPeriod(periodStart: string): Promise<ProdEntry[]> {
  const { data, error } = await supabase
    .from("productivity_entries")
    .select("*")
    .eq("period_start", periodStart)
    .order("winmotor_name");
  if (error) throw error;
  return (data ?? []) as ProdEntry[];
}

export async function fetchImports(): Promise<ProdImport[]> {
  const { data, error } = await supabase
    .from("productivity_imports")
    .select("*")
    .order("period_start", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as ProdImport[];
}

export async function fetchOperators(): Promise<Operator[]> {
  const { data, error } = await supabase.from("winmotor_operators").select("*").order("alias");
  if (error) throw error;
  return (data ?? []) as Operator[];
}

/** Mémorise définitivement le rapprochement productif Winmotor ↔ utilisateur DDA. */
export async function linkOperator(alias: string, siteId: string | null, userId: string | null) {
  const existing = await supabase
    .from("winmotor_operators")
    .select("id")
    .eq("normalized", normPerson(alias))
    .maybeSingle();
  if (existing.data?.id) {
    const { error } = await supabase
      .from("winmotor_operators")
      .update({ user_id: userId })
      .eq("id", existing.data.id);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("winmotor_operators")
      .insert({ alias, site_id: siteId, user_id: userId });
    if (error) throw error;
  }
  // rattachement rétroactif de l'historique déjà importé
  const { error: e2 } = await supabase
    .from("productivity_entries")
    .update({ user_id: userId })
    .eq("winmotor_name", alias);
  if (e2) throw e2;
}

/* ------------------------------------------------- métier des productifs */

export type Trade = "mecanique" | "carrosserie";
export type TradeFilter = "tous" | Trade | "non_affecte";

export const TRADE_LABEL: Record<Trade | "non_affecte", string> = {
  mecanique: "Mécanique",
  carrosserie: "Carrosserie",
  non_affecte: "Non affecté",
};

export function asTrade(v: unknown): Trade | null {
  return v === "mecanique" || v === "carrosserie" ? v : null;
}

export function asTradeFilter(v: unknown): TradeFilter {
  return v === "mecanique" || v === "carrosserie" || v === "non_affecte" ? v : "tous";
}

/**
 * Métier par productif, uniquement d'après l'affectation explicite enregistrée
 * sur le rattachement WinMotor : jamais déduit du nom. Deux fiches du même nom
 * avec des métiers contradictoires => non affecté.
 */
export function tradeIndex(operators: Pick<Operator, "alias" | "normalized" | "trade">[]): Map<string, Trade | null> {
  const index = new Map<string, Trade | null>();
  for (const o of operators) {
    const key = o.normalized || normPerson(o.alias);
    const trade = asTrade(o.trade);
    if (!index.has(key)) index.set(key, trade);
    else if (trade && index.get(key) !== trade) index.set(key, index.get(key) ? null : trade);
  }
  return index;
}

export function tradeOf(name: string, index: Map<string, Trade | null>): Trade | null {
  return index.get(normPerson(name)) ?? null;
}

/** Périmètre filtré par métier ; « tous » renvoie les lignes telles quelles. */
export function filterByTrade<T extends { winmotor_name: string }>(
  entries: T[],
  index: Map<string, Trade | null>,
  filter: TradeFilter,
): T[] {
  if (filter === "tous") return entries;
  const wanted = filter === "non_affecte" ? null : filter;
  return entries.filter((e) => tradeOf(e.winmotor_name, index) === wanted);
}

/** Repère visuel fixe par métier, partagé par Productivité et Utilisateurs. */
export const TRADE_MARK: Record<Trade | "non_affecte", string> = {
  mecanique: "bg-gray-500",
  carrosserie: "bg-red-600",
  non_affecte: "border border-dashed border-muted-foreground bg-transparent",
};

export type UserTradeState = {
  /** Nom productif saisi, nettoyé ; vide = aucun rattachement possible. */
  alias: string;
  blocked: null | "no_alias" | "other_user";
  /** Métier enregistré pour ce nom productif. */
  current: Trade | null;
  /** Métier affiché tant que le manager n'a rien choisi. */
  proposed: Trade | null;
  /** Le métier proposé vient de l'ancien nom productif du même utilisateur. */
  carried: boolean;
};

/**
 * Métier d'un utilisateur d'après SON rattachement WinMotor (jamais ses droits ni son nom de fiche).
 * Un nom productif rattaché à un autre utilisateur n'est jamais modifiable d'ici.
 */
export function userTradeState(
  operators: Pick<Operator, "alias" | "normalized" | "trade" | "user_id">[],
  userId: string,
  typedAlias: string,
): UserTradeState {
  const alias = typedAlias.trim().toUpperCase();
  const key = normPerson(alias);
  if (!key) return { alias: "", blocked: "no_alias", current: null, proposed: null, carried: false };
  const keyOf = (o: Pick<Operator, "alias" | "normalized">) => o.normalized || normPerson(o.alias);
  const rows = operators.filter((o) => keyOf(o) === key);
  if (rows.some((o) => o.user_id && o.user_id !== userId)) {
    return { alias, blocked: "other_user", current: null, proposed: null, carried: false };
  }
  const current = tradeOf(alias, tradeIndex(rows));
  if (current || rows.some((o) => o.user_id === userId)) {
    return { alias, blocked: null, current, proposed: current, carried: false };
  }
  // Nom productif nouveau ou renommé : reprendre le métier unique déjà affecté à cet utilisateur.
  const own = new Set(
    operators.filter((o) => o.user_id === userId).map((o) => asTrade(o.trade)).filter((t): t is Trade => t !== null),
  );
  const previous = own.size === 1 ? ([...own][0] ?? null) : null;
  return { alias, blocked: null, current, proposed: previous, carried: previous !== null };
}

/** Métier à écrire à l'enregistrement de la fiche, ou null s'il ne faut rien écrire. */
export function userTradeWrite(
  state: UserTradeState,
  choice: { touched: boolean; trade: Trade | null },
): { trade: Trade | null } | null {
  if (state.blocked) return null;
  const wanted = choice.touched ? choice.trade : state.proposed;
  if (!choice.touched && !state.carried) return null;
  return wanted === state.current ? null : { trade: wanted };
}

/** Affecte ou efface (null) le métier d'un productif. Ne touche ni aux imports ni aux valeurs. */
export async function setOperatorTrade(alias: string, siteId: string | null, trade: Trade | null) {
  const existing = await supabase
    .from("winmotor_operators")
    .select("id")
    .eq("normalized", normPerson(alias));
  if (existing.error) throw existing.error;
  const ids = (existing.data ?? []).map((r) => r.id);
  if (ids.length) {
    const { error } = await supabase.from("winmotor_operators").update({ trade }).in("id", ids);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("winmotor_operators").insert({ alias, site_id: siteId, trade });
    if (error) throw error;
  }
}

/* ------------------------------------------------------ import mensuel PDF */

export type ImportRow = {
  name: string;
  userId: string | null;
  hours_purchased: number | null;
  hours_spent: number | null;
  hours_billed: number | null;
  productivity: number | null;
  profitability: number | null;
};

export type ParsedReport = {
  site: string | null;
  period_start: string | null;
  period_end: string | null;
  rows: ImportRow[];
};

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function parseReportJson(json: string, operators: Operator[]): ParsedReport {
  const raw = JSON.parse(json) as Record<string, unknown>;
  const byNorm = new Map(operators.map((o) => [o.normalized, o.user_id]));
  const rows = Array.isArray(raw["rows"]) ? (raw["rows"] as Record<string, unknown>[]) : [];
  return {
    site: (raw["site"] as string) ?? null,
    period_start: (raw["period_start"] as string) ?? null,
    period_end: (raw["period_end"] as string) ?? null,
    rows: rows
      .map((r) => String(r["name"] ?? "").trim() && r)
      .filter(Boolean)
      .map((r) => {
        const row = r as Record<string, unknown>;
        const name = String(row["name"]).trim().toUpperCase();
        return {
          name,
          userId: byNorm.get(normPerson(name)) ?? null,
          hours_purchased: num(row["hours_purchased"]),
          hours_spent: num(row["hours_spent"]),
          hours_billed: num(row["hours_billed"]),
          productivity: num(row["productivity"]),
          profitability: num(row["profitability"]),
        };
      }),
  };
}

export async function findExistingImport(siteId: string | null, periodStart: string) {
  const q = supabase
    .from("productivity_imports")
    .select("*")
    .eq("period_start", periodStart)
    .eq("status", "active")
    .eq("kind", "mensuel");
  const { data, error } = siteId ? await q.eq("site_id", siteId) : await q;
  if (error) throw error;
  return ((data ?? []) as ProdImport[])[0] ?? null;
}

export async function uploadReportFile(file: File): Promise<string | null> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "pdf";
  const path = `productivite/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type || "application/pdf", upsert: false });
  if (error) return null;
  return path;
}

export async function openReportFile(storagePath: string) {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, 3600);
  if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
}

/** Enregistre un import ; remplace l'existant en conservant sa trace dans l'historique. */
export async function saveImport(opts: {
  siteId: string | null;
  siteLabel: string | null;
  periodStart: string;
  periodEnd: string;
  rows: ImportRow[];
  fileName: string | null;
  storagePath: string | null;
  importedBy: string | null;
  importedByName: string | null;
  replaceId?: string | null;
}) {
  if (opts.replaceId) {
    const { error } = await supabase
      .from("productivity_imports")
      .update({ status: "replaced" })
      .eq("id", opts.replaceId);
    if (error) throw error;
  }

  const ins = await supabase
    .from("productivity_imports")
    .insert({
      site_id: opts.siteId,
      site_label: opts.siteLabel,
      period_start: opts.periodStart,
      period_end: opts.periodEnd,
      kind: "mensuel",
      status: "active",
      file_name: opts.fileName,
      storage_path: opts.storagePath,
      imported_by: opts.importedBy,
      imported_by_name: opts.importedByName,
      totals: {
        hours_purchased: sum(opts.rows.map((r) => r.hours_purchased)),
        hours_spent: sum(opts.rows.map((r) => r.hours_spent)),
        hours_billed: sum(opts.rows.map((r) => r.hours_billed)),
      },
    })
    .select("id")
    .single();
  if (ins.error) throw ins.error;
  const importId = ins.data.id as string;

  if (opts.replaceId) {
    await supabase.from("productivity_imports").update({ replaced_by: importId }).eq("id", opts.replaceId);
    await supabase.from("productivity_entries").delete().eq("import_id", opts.replaceId);
  }

  const { error } = await supabase.from("productivity_entries").insert(
    opts.rows.map((r) => ({
      import_id: importId,
      site_id: opts.siteId,
      user_id: r.userId,
      winmotor_name: r.name,
      period_start: opts.periodStart,
      period_end: opts.periodEnd,
      hours_purchased: r.hours_purchased,
      hours_spent: r.hours_spent,
      hours_billed: r.hours_billed,
      productivity_ratio: r.productivity,
      profitability_ratio: r.profitability,
    })),
  );
  if (error) throw error;

  // mémorisation des rapprochements validés à l'écran
  for (const r of opts.rows) {
    await linkOperatorIfNeeded(r.name, opts.siteId, r.userId);
  }
  return importId;
}

async function linkOperatorIfNeeded(alias: string, siteId: string | null, userId: string | null) {
  const { data } = await supabase
    .from("winmotor_operators")
    .select("id, user_id")
    .eq("normalized", normPerson(alias))
    .maybeSingle();
  if (!data) {
    await supabase.from("winmotor_operators").insert({ alias, site_id: siteId, user_id: userId });
  } else if (userId && data.user_id !== userId) {
    await supabase.from("winmotor_operators").update({ user_id: userId }).eq("id", data.id);
  }
}

function sum(values: (number | null)[]): number | null {
  const ok = values.filter((v): v is number => v !== null);
  return ok.length ? Math.round(ok.reduce((a, b) => a + b, 0) * 100) / 100 : null;
}

/* ------------------------------------------------- réclamation mensuelle */

export type MissingReport = { siteId: string | null; siteLabel: string; periodStart: string };

/**
 * À partir du 1er du mois, réclame le rapport du mois précédent, par établissement.
 */
export async function fetchMissingReports(now = new Date()): Promise<MissingReport[]> {
  const previous = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const [{ data: sites }, { data: imports }] = await Promise.all([
    supabase.from("sites").select("id, name").eq("active", true),
    supabase
      .from("productivity_imports")
      .select("site_id, period_start")
      .eq("status", "active")
      .eq("kind", "mensuel"),
  ]);
  const done = new Set(((imports ?? []) as { site_id: string | null; period_start: string }[]).map(
    (i) => `${i.site_id}|${i.period_start}`,
  ));
  return ((sites ?? []) as { id: string; name: string }[])
    .filter((s) => !done.has(`${s.id}|${previous}`))
    .map((s) => ({ siteId: s.id, siteLabel: s.name, periodStart: previous }));
}

/* ------------------------------------------------- statistiques DDA (tours) */

export type TourStats = { today: number; week: number };

/**
 * Indicateurs temps réel des tours terminés, périmètre site actif (ou tous les
 * sites si siteId = null), tous compagnons confondus — même statut/date de
 * référence que le bloc mensuel (status=completed, completed_at, non archivés).
 */
export async function fetchTourStats(siteId: string | null): Promise<TourStats> {
  const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = (now.getDay() + 6) % 7;
  const weekStart = new Date(day.getTime() - dow * 86400000);
  let q = supabase
    .from("vehicle_inspections")
    .select("completed_at, duration_seconds")
    .eq("status", "completed")
    .is("archived_at", null)
    .gte("completed_at", weekStart.toISOString());
  if (siteId) q = q.eq("site_id", siteId);
  const { data, error } = await q;
  if (error) throw error;
  const rows = (data ?? []) as { completed_at: string | null; duration_seconds: number | null }[];
  let today = 0;
  let week = 0;
  for (const r of rows) {
    if (!r.completed_at) continue;
    const d = new Date(r.completed_at);
    if (d >= day) today++;
    if (d >= weekStart) week++;
  }
  return { today, week };
}

export function durationLabel(seconds: number | null): string {
  if (!seconds) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m ? `${m} min ${String(s).padStart(2, "0")} s` : `${s} s`;
}

/* ------------------------------------------- périodes multi-mois (v2.7) */

export type PeriodRange = { start: string; end: string };

export function addMonths(startIso: string, delta: number): string {
  const d = new Date(`${startIso}T00:00:00`);
  return monthKey(new Date(d.getFullYear(), d.getMonth() + delta, 1));
}

/** Dernier mois complet : en août, juillet. */
export function lastCompleteMonth(now = new Date()): string {
  return monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
}

export function defaultRange(now = new Date()): PeriodRange {
  const m = lastCompleteMonth(now);
  return { start: m, end: m };
}

export function rangeLabel(range: PeriodRange): string {
  return periodLabel(range.start, endOfMonth(range.end));
}

/** Liste de mois du plus récent au plus ancien, pour le sélecteur. */
export function monthOptions(count = 36, now = new Date()): string[] {
  const first = monthKey(new Date(now.getFullYear(), now.getMonth(), 1));
  return Array.from({ length: count }, (_, i) => addMonths(first, -i));
}

export async function fetchEntriesInRange(range: PeriodRange, userId?: string): Promise<ProdEntry[]> {
  let q = supabase
    .from("productivity_entries")
    .select("*")
    .gte("period_start", range.start)
    .lte("period_start", range.end);
  if (userId) q = q.eq("user_id", userId);
  const { data, error } = await q.order("period_start", { ascending: false }).order("winmotor_name");
  if (error) throw error;
  return (data ?? []) as ProdEntry[];
}

export type Aggregate = {
  purchased: number | null;
  spent: number | null;
  billed: number | null;
  productivity: number | null;
  profitability: number | null;
  months: number;
};

/** Agrégation d'une période : les ratios sont recalculés sur les totaux, jamais moyennés. */
export function aggregate(entries: ProdEntry[]): Aggregate {
  const purchased = sum(entries.map((e) => e.hours_purchased));
  const spent = sum(entries.map((e) => e.hours_spent));
  const billed = sum(entries.map((e) => e.hours_billed));
  return {
    purchased,
    spent,
    billed,
    productivity: billed !== null && purchased ? billed / purchased : null,
    profitability: billed !== null && spent ? billed / spent : null,
    months: new Set(entries.map((e) => e.period_start)).size,
  };
}

/** Regroupe par productif (utile pour la vue équipe agrégée). */
export function groupByOperator(entries: ProdEntry[]): { name: string; userId: string | null; agg: Aggregate }[] {
  const map = new Map<string, ProdEntry[]>();
  for (const e of entries) {
    const list = map.get(e.winmotor_name) ?? [];
    list.push(e);
    map.set(e.winmotor_name, list);
  }
  return [...map.entries()]
    .map(([name, list]) => ({ name, userId: list.find((l) => l.user_id)?.user_id ?? null, agg: aggregate(list) }))
    .sort((a, b) => (b.agg.productivity ?? 0) - (a.agg.productivity ?? 0));
}

/* ------------------------------------ tours véhicule terminés (par période) */

export type TourRow = {
  site_id: string | null;
  completed_by_name: string | null;
  started_at: string | null;
  finished_at: string | null;
  completed_at: string | null;
  duration_seconds: number | null;
};

export type TourAgg = { count: number; avgSeconds: number | null };

/** Durée d'un tour terminé : début → fin réels (secours : duration_seconds). */
export function tourDuration(t: TourRow): number | null {
  if (t.started_at && (t.finished_at ?? t.completed_at)) {
    const s = new Date(t.started_at).getTime();
    const e = new Date((t.finished_at ?? t.completed_at) as string).getTime();
    const d = Math.round((e - s) / 1000);
    if (Number.isFinite(d) && d > 0) return d;
  }
  return t.duration_seconds && t.duration_seconds > 0 ? t.duration_seconds : null;
}

export function aggregateTours(rows: TourRow[]): TourAgg {
  const durations = rows.map(tourDuration).filter((d): d is number => d !== null);
  return {
    count: rows.length,
    avgSeconds: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
  };
}

/**
 * Répartition par site, vue groupe : les tours sans site sont affichés
 * explicitement plutôt que perdus.
 */
export function groupToursBySite(
  rows: TourRow[],
  siteNames: Record<string, string>,
): { siteId: string | null; name: string; agg: TourAgg }[] {
  const map = new Map<string, TourRow[]>();
  for (const r of rows) {
    const key = r.site_id ?? "";
    const list = map.get(key) ?? [];
    list.push(r);
    map.set(key, list);
  }
  return [...map.entries()]
    .map(([key, list]) => ({
      siteId: key || null,
      name: key ? (siteNames[key] ?? "Site inconnu") : "Site non renseigné",
      agg: aggregateTours(list),
    }))
    .sort((a, b) => b.agg.count - a.agg.count);
}

export function groupToursByOperator(rows: TourRow[]): { name: string; agg: TourAgg }[] {
  const map = new Map<string, TourRow[]>();
  for (const r of rows) {
    const name = (r.completed_by_name ?? "").trim() || "Non rattaché";
    const list = map.get(name) ?? [];
    list.push(r);
    map.set(name, list);
  }
  return [...map.entries()]
    .map(([name, list]) => ({ name, agg: aggregateTours(list) }))
    .sort((a, b) => b.agg.count - a.agg.count);
}

/** Tours terminés sur la période (bornes de mois inclusives). */
export async function fetchCompletedToursInRange(range: PeriodRange): Promise<TourRow[]> {
  const from = new Date(`${range.start}T00:00:00`).toISOString();
  const to = new Date(`${endOfMonth(range.end)}T23:59:59`).toISOString();
  const { data, error } = await supabase
    .from("vehicle_inspections")
    .select("site_id, completed_by_name, started_at, finished_at, completed_at, duration_seconds")
    .eq("status", "completed")
    .is("archived_at", null)
    .gte("completed_at", from)
    .lte("completed_at", to);
  if (error) throw error;
  return (data ?? []) as TourRow[];
}
