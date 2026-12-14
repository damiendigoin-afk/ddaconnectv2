/**
 * Relève Gmail — règles pures : classement des erreurs Gmail, pause après dépassement de quota, budget d'une passe.
 *
 * Budget : Gmail compte 5 unités par messages.list, messages.get et attachments.get ; la limite constatée est de
 * 6 000 unités par minute et par boîte. Une passe est bornée à 100 messages lus (500 unités) et 20 pages listées
 * (100 unités), soit 600 unités au plus = 10 % de la minute : le reste couvre l'ouverture des pièces jointes (BL)
 * et une seconde relève déclenchée à la main sur une autre boîte.
 */

export const GMAIL_SYNC_BUDGET = { maxMessages: 100, maxLists: 20, maxDurationMs: 4 * 60_000 } as const;
/** Plafond de messages lus par relève complète (toutes boîtes) : la relève automatique reste courte. */
export const GMAIL_SYNC_RUN_MAX = 200;
/** Durée du verrou par boîte : supérieure à la durée maximale d'une passe, il expire seul si la relève est interrompue. */
export const GMAIL_SYNC_LEASE_MS = 10 * 60_000;

export const GMAIL_QUOTA_MESSAGE = "Quota Gmail temporairement atteint — reprise lors d'une prochaine synchronisation";
export const GMAIL_LOCKED_MESSAGE = "Synchronisation déjà en cours pour cette boîte";
export const GMAIL_PERMISSION_MESSAGE = "Accès Gmail refusé pour cette boîte (autorisation insuffisante ou règle du domaine)";
export const GMAIL_AUTH_MESSAGE = "Connexion Gmail expirée — reconnecter la boîte";

export type GmailErrorKind = "quota" | "permission" | "auth" | "not_found" | "invalid_cursor" | "temporary" | "other";

const QUOTA_REASONS = new Set(["ratelimitexceeded", "userratelimitexceeded", "quotaexceeded", "dailylimitexceeded", "resource_exhausted"]);
const DAILY_REASONS = new Set(["quotaexceeded", "dailylimitexceeded"]);

/** Classe une réponse Gmail en échec. Un 403 n'est un quota que si Gmail le dit ; sinon c'est un refus d'accès durable. */
export function classifyGmailError(status: number, body: string): { kind: GmailErrorKind; reason: string | null } {
  let reason: string | null = null;
  let message = body;
  try {
    const err = (JSON.parse(body) as { error?: { message?: string; status?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] } }).error;
    reason = err?.errors?.[0]?.reason ?? err?.details?.find((d) => d.reason)?.reason ?? err?.status ?? null;
    message = err?.message ?? body;
  } catch { /* corps non JSON : classement par statut et texte */ }
  const r = (reason ?? "").toLowerCase();
  if (status === 429) return { kind: "quota", reason: reason ?? "429" };
  if (status === 403) {
    if (QUOTA_REASONS.has(r) || /rate ?limit|quota exceeded|queries per minute/i.test(message)) return { kind: "quota", reason: reason ?? "rateLimit" };
    return { kind: "permission", reason };
  }
  if (status === 401) return { kind: "auth", reason };
  if (status === 404) return { kind: "not_found", reason };
  if (status === 400 && /page ?token/i.test(message)) return { kind: "invalid_cursor", reason };
  if (status >= 500) return { kind: "temporary", reason };
  return { kind: "other", reason };
}

/** Retry-After : secondes ou date HTTP ; null si absent ou illisible. */
export function parseRetryAfter(header: string | null | undefined, now = Date.now()): number | null {
  const v = (header ?? "").trim();
  if (!v) return null;
  if (/^\d+$/.test(v)) return Number(v);
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.max(0, Math.round((t - now) / 1000)) : null;
}

export class GmailApiError extends Error {
  constructor(
    readonly call: string,
    readonly status: number,
    readonly kind: GmailErrorKind,
    readonly reason: string | null,
    readonly retryAfterSec: number | null,
    detail: string,
  ) {
    super(
      kind === "quota" ? GMAIL_QUOTA_MESSAGE
        : kind === "permission" ? `${GMAIL_PERMISSION_MESSAGE}${reason ? ` (${reason})` : ""}`
          : kind === "auth" ? GMAIL_AUTH_MESSAGE
            : `${call} [${status}]: ${detail.slice(0, 300)}`,
    );
    this.name = "GmailApiError";
  }
}

export async function gmailFailure(call: string, res: { status: number; text(): Promise<string>; headers: { get(name: string): string | null } }): Promise<GmailApiError> {
  const body = await res.text().catch(() => "");
  const c = classifyGmailError(res.status, body);
  return new GmailApiError(call, res.status, c.kind, c.reason, parseRetryAfter(res.headers.get("retry-after")), body);
}

export const isGmailQuota = (e: unknown): e is GmailApiError => e instanceof GmailApiError && e.kind === "quota";

const MIN = 60_000;
/**
 * Pause après dépassement : Retry-After s'il est fourni (borné 1 min – 60 min) ; sinon 5 min doublées à chaque
 * dépassement consécutif, plafonnées à 60 min, avec 0–20 % d'aléa pour ne pas reprendre toutes les boîtes ensemble.
 * Limite journalière : 60 min d'emblée. Aucune attente dans la requête : la reprise se fait à une relève suivante.
 */
export function quotaCooldownMs(strikes: number, retryAfterSec: number | null, rand = Math.random(), reason: string | null = null): number {
  if (retryAfterSec !== null && retryAfterSec > 0) return Math.min(60 * MIN, Math.max(MIN, retryAfterSec * 1000));
  if (DAILY_REASONS.has((reason ?? "").toLowerCase())) return 60 * MIN;
  const base = Math.min(60 * MIN, 5 * MIN * 2 ** Math.max(0, Math.min(strikes, 6) - 1));
  return Math.min(60 * MIN, Math.round(base * (1 + 0.2 * Math.min(1, Math.max(0, rand)))));
}

/** Message à afficher sous une boîte Gmail connectée : pause quota en cours, sinon dernière erreur enregistrée. */
export function gmailAccountNotice(a: { quota_cooldown_until?: string | null | undefined; last_error: string | null }, now = Date.now()): string | null {
  if (a.quota_cooldown_until && Date.parse(a.quota_cooldown_until) > now) {
    return `${GMAIL_QUOTA_MESSAGE} (après ${new Date(a.quota_cooldown_until).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })})`;
  }
  // Pause terminée : l'ancien message de quota n'est plus d'actualité, la prochaine relève reprend.
  return a.last_error && a.last_error !== GMAIL_QUOTA_MESSAGE ? a.last_error : null;
}
