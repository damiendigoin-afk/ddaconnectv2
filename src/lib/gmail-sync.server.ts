/**
 * Server-only Gmail synchronisation engine.
 *
 * Une passe par boîte, sous verrou (lease atomique par boîte, partagé entre relève manuelle et automatique,
 * expirant seul) et sous budget (GMAIL_SYNC_BUDGET : messages lus + pages listées, tous appels Gmail compris) :
 *  1. Nouveaux mails — pages les plus récentes tant qu'elles contiennent des messages inconnus.
 *  2. Historique — reprend à email_accounts.backfill_page_token avec le budget restant.
 *
 * Règles de sûreté :
 *  - le repère d'historique n'avance qu'après import complet de la page ; page partielle ou échec = même page reprise ;
 *  - une phase 1 interrompue (budget) relance le parcours d'historique depuis le début : seules des pages sont
 *    relistées, les messages déjà connus ne sont jamais relus, aucun message n'est perdu ;
 *  - tout échec Gmail autre qu'un message disparu (404) arrête la passe ; quota (429 / 403 rateLimit) = pause
 *    persistante (quota_cooldown_until), sans attente ni nouvel essai dans la requête ;
 *  - l'état (repère, compteurs, message) n'est écrit que par le détenteur du verrou, y compris en import partiel.
 *
 * La déduplication reste assurée par le fingerprint + email_receipts côté ingestion ; gmail_seen_messages retient
 * les messages reconnus comme doublons d'un e-mail déjà reçu dans la même boîte, pour ne pas les relire à chaque passe.
 */

import { parseGmailMessage, type ParsedGmailMessage } from "@/lib/gmail-oauth.server";
import {
  GMAIL_AUTH_MESSAGE,
  GMAIL_LOCKED_MESSAGE,
  GMAIL_QUOTA_MESSAGE,
  GMAIL_SYNC_BUDGET,
  GMAIL_SYNC_LEASE_MS,
  GMAIL_SYNC_RUN_MAX,
  GmailApiError,
  isGmailQuota,
  quotaCooldownMs,
} from "@/lib/gmail-quota";

export type AccountSyncStatus = "ok" | "quota" | "cooldown" | "locked" | "deferred" | "error";

export interface AccountSyncResult {
  accountId: string;
  address: string;
  /** Messages réellement lus dans Gmail pendant cette passe (fiable même en import partiel). */
  fetched: number;
  ingested: number;
  duplicates: number;
  /** Messages listés mais disparus de Gmail avant lecture. */
  missing: number;
  backfillRemaining: boolean;
  status: AccountSyncStatus;
  /** Information non bloquante (quota, relève déjà en cours, report). */
  notice: string | null;
  /** Échec réel (accès refusé, connexion expirée, panne). */
  error: string | null;
  cooldownUntil: string | null;
}

export interface SyncBudget {
  /** Messages lus au plus dans la passe (nouveaux mails + historique). */
  maxMessages?: number;
  /** Pages listées au plus dans la passe. */
  maxLists?: number;
  maxDurationMs?: number;
}

export interface SyncAccountState {
  id: string;
  address: string;
  backfill_page_token: string | null;
  backfill_complete: boolean;
  quota_cooldown_until: string | null;
  quota_strikes: number;
  sync_engine_version: number;
}

export interface GmailSyncDeps {
  now(): number;
  rand(): number;
  newToken(): string;
  loadAccount(id: string): Promise<SyncAccountState | null>;
  /** Prend le verrou de la boîte en une seule écriture conditionnelle ; false si une relève le détient encore. */
  claimLease(id: string, token: string, untilIso: string, nowIso: string): Promise<boolean>;
  /** Écrit l'état et libère le verrou, seulement si ce jeton le détient encore. */
  releaseLease(id: string, token: string, patch: Record<string, unknown>): Promise<void>;
  accessToken(id: string): Promise<string>;
  knownIds(id: string, ids: string[]): Promise<Set<string>>;
  markSeen(id: string, gmailMessageId: string): Promise<void>;
  list(accessToken: string, pageToken: string | undefined): Promise<{ ids: string[]; nextPageToken?: string }>;
  /** null = message disparu (404) ; tout autre échec est levé. */
  get(accessToken: string, id: string): Promise<unknown | null>;
  ingest(msg: ParsedGmailMessage, account: SyncAccountState): Promise<{ duplicate: boolean }>;
}

function failureMessage(e: unknown): string {
  if (e instanceof GmailApiError) return e.message;
  const m = e instanceof Error ? e.message : String(e);
  return /invalid_grant/i.test(m) ? GMAIL_AUTH_MESSAGE : m;
}

/** Une passe de relève d'une boîte. Ne lève pas : l'issue est dans le résultat. */
export async function runGmailAccountSync(deps: GmailSyncDeps, accountId: string, budget: SyncBudget = {}): Promise<AccountSyncResult> {
  const result: AccountSyncResult = { accountId, address: "", fetched: 0, ingested: 0, duplicates: 0, missing: 0, backfillRemaining: false, status: "ok", notice: null, error: null, cooldownUntil: null };
  const fail = (e: unknown) => { result.status = "error"; result.error = failureMessage(e); return result; };

  let account: SyncAccountState | null;
  try { account = await deps.loadAccount(accountId); } catch (e) { return fail(e); }
  if (!account) return fail(new Error("Boîte introuvable"));
  result.address = account.address;
  result.backfillRemaining = !account.backfill_complete;

  const start = deps.now();
  // Pause quota en cours : aucun appel Gmail, aucune écriture.
  if (account.quota_cooldown_until && Date.parse(account.quota_cooldown_until) > start) {
    result.status = "cooldown";
    result.notice = GMAIL_QUOTA_MESSAGE;
    result.cooldownUntil = account.quota_cooldown_until;
    return result;
  }

  const token = deps.newToken();
  try {
    if (!(await deps.claimLease(accountId, token, new Date(start + GMAIL_SYNC_LEASE_MS).toISOString(), new Date(start).toISOString()))) {
      result.status = "locked";
      result.notice = GMAIL_LOCKED_MESSAGE;
      return result;
    }
  } catch (e) { return fail(e); }

  let left = Math.max(0, budget.maxMessages ?? GMAIL_SYNC_BUDGET.maxMessages);
  let lists = Math.max(1, budget.maxLists ?? GMAIL_SYNC_BUDGET.maxLists);
  const deadline = start + (budget.maxDurationMs ?? GMAIL_SYNC_BUDGET.maxDurationMs);
  // Historique non terminé parcouru par l'ancien moteur (repère possiblement avancé au-delà d'une page
  // partiellement importée) : une seule reprise depuis le début, sans rien relire de connu.
  const recheck = account.sync_engine_version < 2 && !account.backfill_complete;
  let cursor: string | null = recheck ? null : account.backfill_page_token;
  let complete = account.backfill_complete;
  let failure: unknown = null;
  const acc = account;

  try {
    const accessToken = await deps.accessToken(accountId);

    /** Importe les messages inconnus d'une page ; complete=false si le budget s'arrête avant la fin de la page. */
    const importPage = async (ids: string[]): Promise<{ fresh: number; complete: boolean }> => {
      if (!ids.length) return { fresh: 0, complete: true };
      const known = await deps.knownIds(accountId, ids);
      const fresh = ids.filter((id) => !known.has(id));
      for (const id of fresh) {
        if (left <= 0 || deps.now() >= deadline) return { fresh: fresh.length, complete: false };
        left -= 1;
        const raw = await deps.get(accessToken, id);
        const parsed = raw ? parseGmailMessage(raw) : null;
        if (!parsed) { result.missing += 1; continue; }
        result.fetched += 1;
        const ing = await deps.ingest(parsed, acc);
        if (ing.duplicate) { result.duplicates += 1; await deps.markSeen(accountId, id); }
        else result.ingested += 1;
      }
      return { fresh: fresh.length, complete: true };
    };
    const listPage = (pageToken: string | undefined) => { lists -= 1; return deps.list(accessToken, pageToken); };

    // --- Phase 1 : nouveaux mails (toujours en premier) ---
    let pageToken: string | undefined;
    let cut = false;
    for (;;) {
      if (lists <= 0) { cut = true; break; }
      const page = await listPage(pageToken);
      const r = await importPage(page.ids);
      if (!r.complete) { cut = true; break; }
      // Page entièrement déjà connue → plus rien de neuf au-delà.
      if (r.fresh === 0 || !page.nextPageToken) break;
      pageToken = page.nextPageToken;
    }

    if (cut) {
      // Des mails récents restent à lire plus bas : le parcours d'historique repart du début et les rattrapera.
      cursor = null;
      complete = false;
    } else if (!complete) {
      // --- Phase 2 : historique, avec le budget restant ---
      while (left > 0 && lists > 0 && deps.now() < deadline) {
        let page: { ids: string[]; nextPageToken?: string };
        try {
          page = await listPage(cursor ?? undefined);
        } catch (e) {
          if (e instanceof GmailApiError && e.kind === "invalid_cursor" && cursor) {
            cursor = null; // repère expiré côté Gmail : reprise depuis le début à la prochaine passe
            break;
          }
          throw e;
        }
        const r = await importPage(page.ids);
        if (!r.complete) break; // page partielle : même page à la prochaine passe
        if (!page.nextPageToken) { complete = true; cursor = null; break; }
        cursor = page.nextPageToken;
      }
    }
  } catch (e) {
    failure = e;
  }

  const end = deps.now();
  const patch: Record<string, unknown> = {
    backfill_page_token: cursor,
    backfill_complete: complete,
    sync_engine_version: 2,
    last_sync_at: new Date(end).toISOString(),
    last_sync_count: result.fetched,
  };
  if (!failure) {
    Object.assign(patch, { status: "connected", last_error: null, quota_strikes: 0, quota_cooldown_until: null });
  } else if (isGmailQuota(failure)) {
    const strikes = acc.quota_strikes + 1;
    const until = new Date(end + quotaCooldownMs(strikes, failure.retryAfterSec, deps.rand(), failure.reason)).toISOString();
    Object.assign(patch, { last_error: GMAIL_QUOTA_MESSAGE, quota_strikes: strikes, quota_cooldown_until: until });
    result.status = "quota";
    result.notice = GMAIL_QUOTA_MESSAGE;
    result.cooldownUntil = until;
  } else {
    fail(failure);
    patch["last_error"] = result.error;
  }
  result.backfillRemaining = !complete;

  try {
    await deps.releaseLease(accountId, token, patch);
  } catch (e) {
    if (!result.error) fail(new Error(`État de la relève non enregistré : ${failureMessage(e)}`));
  }
  return result;
}

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

function realDeps(admin: Admin): GmailSyncDeps {
  return {
    now: () => Date.now(),
    rand: () => Math.random(),
    newToken: () => crypto.randomUUID(),
    async loadAccount(id) {
      const { data, error } = await admin
        .from("email_accounts")
        .select("id, address, backfill_page_token, backfill_complete, quota_cooldown_until, quota_strikes, sync_engine_version")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async claimLease(id, token, untilIso, nowIso) {
      // Une seule instruction UPDATE conditionnelle : deux instances ne peuvent pas toutes deux obtenir la ligne.
      const { data, error } = await admin
        .from("email_accounts")
        .update({ sync_lease_until: untilIso, sync_lease_token: token })
        .eq("id", id)
        .or(`sync_lease_until.is.null,sync_lease_until.lt."${nowIso}"`)
        .select("id");
      if (error) throw error;
      return (data ?? []).length === 1;
    },
    async releaseLease(id, token, patch) {
      const { error } = await admin
        .from("email_accounts")
        .update({ ...patch, sync_lease_until: null, sync_lease_token: null })
        .eq("id", id)
        .eq("sync_lease_token", token);
      if (error) throw error;
    },
    async accessToken(id) {
      const { data: tokenRow, error } = await admin
        .from("email_oauth_tokens")
        .select("access_token, refresh_token, expires_at, scope")
        .eq("account_id", id)
        .maybeSingle();
      if (error) throw error;
      if (!tokenRow?.access_token) throw new Error("Aucun token Gmail pour cette boîte. Reconnectez Gmail.");
      const { getValidAccessToken } = await import("@/lib/gmail-oauth.server");
      const { accessToken, refreshed, newTokens } = await getValidAccessToken({
        access_token: tokenRow.access_token,
        refresh_token: tokenRow.refresh_token,
        expires_at: tokenRow.expires_at,
        scope: tokenRow.scope,
      });
      if (refreshed && newTokens) {
        await admin
          .from("email_oauth_tokens")
          .update({ access_token: newTokens.access_token ?? null, expires_at: newTokens.expires_at ?? null, updated_at: new Date().toISOString() })
          .eq("account_id", id);
      }
      return accessToken;
    },
    async knownIds(id, ids) {
      const [receipts, seen] = await Promise.all([
        admin.from("email_receipts").select("gmail_message_id").eq("account_id", id).in("gmail_message_id", ids),
        admin.from("gmail_seen_messages").select("gmail_message_id").eq("account_id", id).in("gmail_message_id", ids),
      ]);
      // Une lecture en échec ne doit jamais faire passer un message connu pour nouveau (ni l'inverse).
      if (receipts.error) throw receipts.error;
      if (seen.error) throw seen.error;
      return new Set([...(receipts.data ?? []), ...(seen.data ?? [])].map((r) => r.gmail_message_id).filter((v): v is string => !!v));
    },
    async markSeen(id, gmailMessageId) {
      const { error } = await admin
        .from("gmail_seen_messages")
        .upsert({ account_id: id, gmail_message_id: gmailMessageId }, { onConflict: "account_id,gmail_message_id", ignoreDuplicates: true });
      if (error) throw error;
    },
    async list(accessToken, pageToken) {
      const { listMessageIds } = await import("@/lib/gmail-oauth.server");
      return listMessageIds(accessToken, { pageToken, maxResults: 100 });
    },
    async get(accessToken, id) {
      const { getMessage } = await import("@/lib/gmail-oauth.server");
      return getMessage(accessToken, id);
    },
    async ingest(parsed, account) {
      const { ingestEmailServer } = await import("@/lib/emails-ingest.server");
      return ingestEmailServer({
        rfcMessageId: parsed.rfcMessageId,
        gmailMessageId: parsed.gmailMessageId,
        gmailThreadId: parsed.gmailThreadId,
        sentAt: parsed.sentAt,
        from: parsed.from,
        fromName: parsed.fromName,
        to: parsed.to,
        cc: parsed.cc,
        subject: parsed.subject,
        bodyText: parsed.bodyText,
        bodyHtml: parsed.bodyHtml,
        mailbox: account.address,
        accountId: account.id,
        attachments: parsed.attachments,
      });
    },
  };
}

/** Synchronise une boîte Gmail. Ne lève pas : les erreurs sont renvoyées dans le résultat. */
export async function syncGmailAccountServer(accountId: string, budget: SyncBudget = {}): Promise<AccountSyncResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return runGmailAccountSync(realDeps(supabaseAdmin), accountId, budget);
}

export interface SyncAllResult {
  accounts: number;
  fetched: number;
  ingested: number;
  duplicates: number;
  errors: number;
  /** Boîtes en pause quota (atteint pendant la relève ou pause encore en cours). */
  quota: number;
  backfillRemaining: boolean;
  details: AccountSyncResult[];
}

/**
 * Relève plusieurs boîtes l'une après l'autre. Dès que la relève a lu `runMax` messages, les boîtes restantes
 * sont reportées (l'ordre « relève la plus ancienne d'abord » les fait passer en tête la fois suivante).
 */
export async function runGmailSyncAll(ids: string[], syncOne: (id: string) => Promise<AccountSyncResult>, runMax = GMAIL_SYNC_RUN_MAX): Promise<SyncAllResult> {
  const details: AccountSyncResult[] = [];
  let fetched = 0;
  for (const id of ids) {
    if (fetched >= runMax) {
      details.push({ accountId: id, address: "", fetched: 0, ingested: 0, duplicates: 0, missing: 0, backfillRemaining: true, status: "deferred", notice: "Reportée à la prochaine relève", error: null, cooldownUntil: null });
      continue;
    }
    const r = await syncOne(id);
    fetched += r.fetched;
    details.push(r);
  }
  return {
    accounts: ids.length,
    fetched,
    ingested: details.reduce((s, d) => s + d.ingested, 0),
    duplicates: details.reduce((s, d) => s + d.duplicates, 0),
    errors: details.filter((d) => d.error).length,
    quota: details.filter((d) => d.status === "quota" || d.status === "cooldown").length,
    backfillRemaining: details.some((d) => d.backfillRemaining),
    details,
  };
}

/** Synchronise toutes les boîtes Gmail connectées, séquentiellement, la moins récemment relevée d'abord. */
export async function syncAllGmailAccountsServer(budget: SyncBudget = {}): Promise<SyncAllResult> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("email_accounts")
    .select("id")
    .eq("gmail_connected", true)
    .in("status", ["connected", "actif", "active"])
    .order("last_sync_at", { ascending: true, nullsFirst: true });
  if (error) throw error;
  const deps = realDeps(supabaseAdmin);
  return runGmailSyncAll(((data ?? []) as { id: string }[]).map((r) => r.id), (id) => runGmailAccountSync(deps, id, budget));
}
