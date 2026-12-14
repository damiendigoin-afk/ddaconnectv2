import { describe, expect, it } from "vitest";
import {
  GMAIL_QUOTA_MESSAGE, GMAIL_SYNC_BUDGET, GmailApiError, classifyGmailError, gmailAccountNotice, gmailFailure, parseRetryAfter, quotaCooldownMs,
} from "@/lib/gmail-quota";
import { runGmailAccountSync, runGmailSyncAll, type GmailSyncDeps, type SyncAccountState } from "@/lib/gmail-sync.server";

const QUOTA_BODY = JSON.stringify({ error: { code: 403, message: "Quota exceeded for quota metric 'Queries' and limit 'Queries per minute per user'", errors: [{ reason: "rateLimitExceeded", domain: "usageLimits" }], status: "RESOURCE_EXHAUSTED", details: [{ metadata: { quota_limit: "totalQueryCostPerMinutePerUser", quota_limit_value: "6000" } }] } });
const PERM_BODY = JSON.stringify({ error: { code: 403, message: "Request had insufficient authentication scopes.", errors: [{ reason: "insufficientPermissions" }], status: "PERMISSION_DENIED" } });
const quota = (call = "Gmail get failed", retry: number | null = null, status = 403) => new GmailApiError(call, status, "quota", "rateLimitExceeded", retry, QUOTA_BODY);
const permission = () => new GmailApiError("Gmail list failed", 403, "permission", "insufficientPermissions", null, PERM_BODY);

const T0 = Date.parse("2026-12-14T08:00:00Z");

/** Boîte Gmail simulée : `mailbox` du plus récent au plus ancien, pages de `pageSize`, jetons = position. */
function world(opts: { mailbox: string[]; imported?: string[]; account?: Partial<SyncAccountState>; pageSize?: number; getFail?: (id: string, n: number) => Error | null; listFail?: (token: string | undefined, n: number) => Error | null; duplicates?: string[]; gone?: string[] }) {
  const pageSize = opts.pageSize ?? 100;
  const state = {
    account: { id: "acc", address: "sandra@dda-lalinde.fr", backfill_page_token: null, backfill_complete: false, quota_cooldown_until: null, quota_strikes: 0, sync_engine_version: 2, ...opts.account } as SyncAccountState & Record<string, unknown>,
    lease: null as { token: string; until: number } | null,
    receipts: new Set(opts.imported ?? []),
    seen: new Set<string>(),
    now: T0,
    lists: [] as (string | undefined)[],
    gets: [] as string[],
    saved: [] as Record<string, unknown>[],
  };
  let tokenN = 0;
  const deps: GmailSyncDeps = {
    now: () => state.now,
    rand: () => 0,
    newToken: () => `tok${++tokenN}`,
    loadAccount: async () => ({ ...state.account }),
    claimLease: async (_id, token, untilIso, nowIso) => {
      if (state.lease && state.lease.until >= Date.parse(nowIso)) return false;
      state.lease = { token, until: Date.parse(untilIso) };
      return true;
    },
    releaseLease: async (_id, token, patch) => {
      if (state.lease?.token !== token) return;
      Object.assign(state.account, patch);
      state.saved.push(patch);
      state.lease = null;
    },
    accessToken: async () => "access",
    knownIds: async (_id, ids) => new Set(ids.filter((i) => state.receipts.has(i) || state.seen.has(i))),
    markSeen: async (_id, id) => { state.seen.add(id); },
    list: async (_a, pageToken) => {
      state.lists.push(pageToken);
      const err = opts.listFail?.(pageToken, state.lists.length);
      if (err) throw err;
      const from = pageToken ? Number(pageToken) : 0;
      const ids = opts.mailbox.slice(from, from + pageSize);
      const out: { ids: string[]; nextPageToken?: string } = { ids };
      if (from + pageSize < opts.mailbox.length) out.nextPageToken = String(from + pageSize);
      return out;
    },
    get: async (_a, id) => {
      state.gets.push(id);
      const err = opts.getFail?.(id, state.gets.length);
      if (err) throw err;
      if (opts.gone?.includes(id)) return null;
      return { id, payload: { headers: [{ name: "From", value: "f@x.fr" }, { name: "To", value: "bl@dda-lalinde.fr" }, { name: "Date", value: "Mon, 14 Dec 2026 08:00:00 +0000" }] } };
    },
    ingest: async (msg) => {
      if (opts.duplicates?.includes(msg.gmailMessageId)) return { duplicate: true };
      state.receipts.add(msg.gmailMessageId);
      return { duplicate: false };
    },
  };
  return { deps, state };
}
const ids = (n: number, prefix = "m") => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);

describe("classement des erreurs Gmail", () => {
  it("403 rateLimitExceeded / userRateLimitExceeded et 429 = quota temporaire", () => {
    expect(classifyGmailError(403, QUOTA_BODY)).toMatchObject({ kind: "quota", reason: "rateLimitExceeded" });
    expect(classifyGmailError(403, JSON.stringify({ error: { errors: [{ reason: "userRateLimitExceeded" }] } })).kind).toBe("quota");
    expect(classifyGmailError(429, "Too Many Requests").kind).toBe("quota");
  });
  it("403 d'autorisation = refus durable, pas un quota ; 401 = reconnexion ; 404 = message disparu", () => {
    expect(classifyGmailError(403, PERM_BODY)).toMatchObject({ kind: "permission", reason: "insufficientPermissions" });
    expect(classifyGmailError(403, JSON.stringify({ error: { errors: [{ reason: "domainPolicy" }] } })).kind).toBe("permission");
    expect(classifyGmailError(401, "{}").kind).toBe("auth");
    expect(classifyGmailError(404, "{}").kind).toBe("not_found");
    expect(classifyGmailError(400, JSON.stringify({ error: { message: "Invalid pageToken" } })).kind).toBe("invalid_cursor");
    expect(classifyGmailError(503, "").kind).toBe("temporary");
  });
  it("message utilisateur : quota sans demande de reconnexion, Retry-After repris", async () => {
    const e = await gmailFailure("Gmail list failed", { status: 403, text: async () => QUOTA_BODY, headers: { get: (n) => (n === "retry-after" ? "120" : null) } });
    expect(e.message).toBe(GMAIL_QUOTA_MESSAGE);
    expect(e.message).not.toMatch(/reconnect/i);
    expect(e.retryAfterSec).toBe(120);
    expect(permission().message).toMatch(/Accès Gmail refusé/);
  });
  it("Retry-After en secondes ou en date", () => {
    expect(parseRetryAfter("30")).toBe(30);
    expect(parseRetryAfter("Mon, 14 Dec 2026 08:02:00 GMT", T0)).toBe(120);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter("bientôt")).toBeNull();
  });
  it("pause : Retry-After borné, sinon 5 min doublées, plafond 60 min, aléa ≤ 20 %", () => {
    const min = 60_000;
    expect(quotaCooldownMs(1, 120, 0)).toBe(2 * min);
    expect(quotaCooldownMs(1, 5, 0)).toBe(min);
    expect(quotaCooldownMs(1, 86400, 0)).toBe(60 * min);
    expect(quotaCooldownMs(1, null, 0)).toBe(5 * min);
    expect(quotaCooldownMs(2, null, 0)).toBe(10 * min);
    expect(quotaCooldownMs(1, null, 1)).toBe(6 * min);
    expect(quotaCooldownMs(50, null, 1)).toBe(60 * min);
    expect(quotaCooldownMs(1, null, 0, "dailyLimitExceeded")).toBe(60 * min);
  });
  it("budget d'une passe ≤ 10 % de 6 000 unités/minute", () => {
    expect((GMAIL_SYNC_BUDGET.maxMessages + GMAIL_SYNC_BUDGET.maxLists) * 5).toBeLessThanOrEqual(600);
  });
  it("affichage de la boîte : pause en cours, puis plus rien ; une vraie erreur reste affichée", () => {
    const until = new Date(T0 + 600_000).toISOString();
    expect(gmailAccountNotice({ quota_cooldown_until: until, last_error: GMAIL_QUOTA_MESSAGE }, T0)).toContain(GMAIL_QUOTA_MESSAGE);
    expect(gmailAccountNotice({ quota_cooldown_until: until, last_error: GMAIL_QUOTA_MESSAGE }, T0 + 700_000)).toBeNull();
    expect(gmailAccountNotice({ quota_cooldown_until: null, last_error: "Accès Gmail refusé" }, T0)).toBe("Accès Gmail refusé");
  });
});

describe("relève d'une boîte Gmail", () => {
  it("limite : 100 messages par passe, nouveaux mails d'abord, historique repris sans perte aux passes suivantes", async () => {
    const mailbox = ids(250);
    const w = world({ mailbox });
    const r1 = await runGmailAccountSync(w.deps, "acc");
    expect(r1).toMatchObject({ status: "ok", fetched: 100, ingested: 100, backfillRemaining: true, error: null });
    expect(w.state.gets).toEqual(mailbox.slice(0, 100));
    expect(w.state.account["last_sync_count"]).toBe(100);
    const r2 = await runGmailAccountSync(w.deps, "acc");
    expect(r2.fetched).toBe(100);
    const r3 = await runGmailAccountSync(w.deps, "acc");
    expect(r3).toMatchObject({ fetched: 50, backfillRemaining: false });
    expect(w.state.receipts.size).toBe(250);
    expect(new Set(w.state.gets).size).toBe(w.state.gets.length); // aucun message lu deux fois
    const r4 = await runGmailAccountSync(w.deps, "acc");
    expect(r4).toMatchObject({ fetched: 0, status: "ok" });
    expect(w.state.lists.length).toBeLessThanOrEqual(3 * GMAIL_SYNC_BUDGET.maxLists + 1);
  });

  it("page partiellement importée : le repère d'historique reste sur la même page", async () => {
    const mailbox = ids(300);
    // pages 1 et 2 connues sauf 40 messages de la page 2 ; repère sur la page 2.
    const imported = [...mailbox.slice(0, 100), ...mailbox.slice(140, 200)];
    const w = world({ mailbox, imported, account: { backfill_page_token: "100" } });
    const r = await runGmailAccountSync(w.deps, "acc", { maxMessages: 30 });
    expect(r.fetched).toBe(30);
    expect(w.state.account.backfill_page_token).toBe("100");
    await runGmailAccountSync(w.deps, "acc", { maxMessages: 30 });
    expect(w.state.account.backfill_page_token).toBe("200");
    expect(mailbox.slice(100, 200).every((id) => w.state.receipts.has(id))).toBe(true);
  });

  it("403 quota sur un message : passe arrêtée, repère inchangé, compteurs partiels fiables, pause persistante, pas de boucle", async () => {
    const mailbox = ids(120);
    const w = world({ mailbox, account: { backfill_complete: true }, getFail: (_id, n) => (n === 8 ? quota() : null) });
    const r = await runGmailAccountSync(w.deps, "acc");
    expect(r).toMatchObject({ status: "quota", notice: GMAIL_QUOTA_MESSAGE, error: null, fetched: 7, ingested: 7 });
    expect(w.state.gets).toHaveLength(8); // aucun nouvel essai
    expect(w.state.account).toMatchObject({ last_error: GMAIL_QUOTA_MESSAGE, last_sync_count: 7, quota_strikes: 1 });
    expect(Date.parse(w.state.account.quota_cooldown_until!)).toBe(T0 + 5 * 60_000);
    expect(w.state.lease).toBeNull();

    // Pendant la pause : aucun appel Gmail.
    const lists = w.state.lists.length;
    const again = await runGmailAccountSync(w.deps, "acc");
    expect(again).toMatchObject({ status: "cooldown", notice: GMAIL_QUOTA_MESSAGE, error: null, fetched: 0 });
    expect(w.state.lists).toHaveLength(lists);

    // Après la pause : reprise, le message en échec est relu, rien n'est perdu.
    w.state.now = T0 + 6 * 60_000;
    const resumed = await runGmailAccountSync(w.deps, "acc");
    expect(resumed.status).toBe("ok");
    expect(w.state.receipts.has("m8")).toBe(true);
    expect(w.state.account).toMatchObject({ quota_strikes: 0, quota_cooldown_until: null, last_error: null });
  });

  it("403 quota sur la liste (incident Sandra) : pause, Retry-After respecté, historique conservé", async () => {
    const w = world({ mailbox: ids(500), imported: ids(219), account: { backfill_page_token: "200", quota_strikes: 1 }, listFail: () => quota("Gmail list failed", 900) });
    const r = await runGmailAccountSync(w.deps, "acc");
    expect(r).toMatchObject({ status: "quota", fetched: 0, backfillRemaining: true });
    expect(w.state.account).toMatchObject({ backfill_page_token: "200", backfill_complete: false, quota_strikes: 2 });
    expect(Date.parse(w.state.account.quota_cooldown_until!)).toBe(T0 + 15 * 60_000);
    expect(w.state.lists).toHaveLength(1);
    expect(w.state.receipts.size).toBe(219);
  });

  it("429 : même traitement que le quota", async () => {
    const w = world({ mailbox: ids(10), getFail: (_id, n) => (n === 1 ? quota("Gmail get failed", null, 429) : null) });
    const r = await runGmailAccountSync(w.deps, "acc");
    expect(r.status).toBe("quota");
    expect(w.state.account.quota_cooldown_until).not.toBeNull();
  });

  it("erreur d'autorisation : échec réel, aucune pause quota, repère inchangé", async () => {
    const w = world({ mailbox: ids(300), imported: ids(100), account: { backfill_page_token: "100" }, listFail: () => permission() });
    const r = await runGmailAccountSync(w.deps, "acc");
    expect(r.status).toBe("error");
    expect(r.error).toMatch(/Accès Gmail refusé/);
    expect(r.notice).toBeNull();
    expect(w.state.account).toMatchObject({ backfill_page_token: "100", quota_cooldown_until: null, quota_strikes: 0 });
    expect(w.state.account["last_error"]).toMatch(/Accès Gmail refusé/);
  });

  it("concurrence : une seule relève par boîte, l'autre ne touche ni Gmail ni l'état", async () => {
    const w = world({ mailbox: ids(20) });
    const [a, b] = await Promise.all([runGmailAccountSync(w.deps, "acc"), runGmailAccountSync(w.deps, "acc")]);
    expect([a.status, b.status].sort()).toEqual(["locked", "ok"]);
    expect(w.state.gets).toHaveLength(20);
    expect(w.state.saved).toHaveLength(1);
  });

  it("verrou : expire seul après une relève interrompue ; une relève dépassée n'écrase pas l'état", async () => {
    const w = world({ mailbox: ids(5) });
    w.state.lease = { token: "ancienne", until: T0 + 60_000 };
    expect((await runGmailAccountSync(w.deps, "acc")).status).toBe("locked");
    w.state.now = T0 + 11 * 60_000;
    expect((await runGmailAccountSync(w.deps, "acc")).status).toBe("ok");
    // L'ancienne relève tente d'écrire après coup : refusée, son jeton ne détient plus le verrou.
    await w.deps.releaseLease("acc", "ancienne", { backfill_page_token: "999" });
    expect(w.state.account.backfill_page_token).toBeNull();
  });

  it("afflux de nouveaux mails supérieur au budget : aucun message perdu même si l'historique était terminé", async () => {
    const old = ids(100, "old");
    const mailbox = [...ids(150, "new"), ...old];
    const w = world({ mailbox, imported: old, account: { backfill_complete: true } });
    const r1 = await runGmailAccountSync(w.deps, "acc");
    expect(r1).toMatchObject({ fetched: 100, backfillRemaining: true });
    // Aucun nouveau mail ensuite : la page 1 est entièrement connue, le rattrapage lit les 50 restants.
    const r2 = await runGmailAccountSync(w.deps, "acc");
    expect(r2).toMatchObject({ fetched: 50, backfillRemaining: false });
    expect(w.state.receipts.size).toBe(250);
  });

  it("doublon de la même boîte (copie envoyée + reçue) : mémorisé, jamais relu", async () => {
    const w = world({ mailbox: ["a", "b", "c"], duplicates: ["b"], account: { backfill_complete: true } });
    expect(await runGmailAccountSync(w.deps, "acc")).toMatchObject({ fetched: 3, ingested: 2, duplicates: 1 });
    const gets = w.state.gets.length;
    expect((await runGmailAccountSync(w.deps, "acc")).fetched).toBe(0);
    expect(w.state.gets).toHaveLength(gets);
  });

  it("message disparu (404) : ignoré sans erreur ; repère Gmail expiré : reprise depuis le début", async () => {
    const w = world({ mailbox: ["a", "b"], gone: ["a"], account: { backfill_complete: true } });
    expect(await runGmailAccountSync(w.deps, "acc")).toMatchObject({ status: "ok", fetched: 1, missing: 1 });
    const stale = world({ mailbox: ids(300), imported: ids(300), account: { backfill_page_token: "périmé" }, listFail: (t) => (t === "périmé" ? new GmailApiError("Gmail list failed", 400, "invalid_cursor", null, null, "Invalid pageToken") : null) });
    expect((await runGmailAccountSync(stale.deps, "acc")).status).toBe("ok");
    expect(stale.state.account.backfill_page_token).toBeNull();
  });

  it("historique non terminé parcouru par l'ancien moteur : revérifié une fois depuis le début, messages sautés récupérés", async () => {
    const mailbox = ids(300);
    const imported = mailbox.filter((id) => id !== "m150"); // message sauté par l'ancien moteur
    const w = world({ mailbox, imported, account: { backfill_page_token: "200", sync_engine_version: 1 } });
    const r = await runGmailAccountSync(w.deps, "acc");
    expect(r).toMatchObject({ fetched: 1, backfillRemaining: false });
    expect(w.state.gets).toEqual(["m150"]);
    expect(w.state.account["sync_engine_version"]).toBe(2);
    // Boîte dont l'historique est terminé : aucune relance.
    const done = world({ mailbox, imported, account: { backfill_complete: true, sync_engine_version: 1 } });
    expect((await runGmailAccountSync(done.deps, "acc")).fetched).toBe(0);
    expect(done.state.lists).toHaveLength(1);
  });

  it("panne d'import (base) au milieu d'une page : erreur réelle, repère inchangé, message repris ensuite", async () => {
    const w = world({ mailbox: ids(150), imported: ids(100), account: { backfill_page_token: "100" } });
    let boom = true;
    const ingest = w.deps.ingest;
    w.deps.ingest = async (m, a) => { if (boom && m.gmailMessageId === "m120") throw new Error("base indisponible"); return ingest(m, a); };
    const r = await runGmailAccountSync(w.deps, "acc");
    expect(r).toMatchObject({ status: "error", error: "base indisponible", fetched: 20, ingested: 19 });
    expect(w.state.account).toMatchObject({ backfill_page_token: "100", last_sync_count: 20 });
    boom = false;
    await runGmailAccountSync(w.deps, "acc");
    expect(w.state.receipts.size).toBe(150);
  });
});

describe("relève de toutes les boîtes", () => {
  const res = (id: string, over: Record<string, unknown> = {}) => ({ accountId: id, address: `${id}@x.fr`, fetched: 0, ingested: 0, duplicates: 0, missing: 0, backfillRemaining: false, status: "ok" as const, notice: null, error: null, cooldownUntil: null, ...over });
  it("non-régression : trois boîtes à jour relevées l'une après l'autre, totaux exacts", async () => {
    const order: string[] = [];
    const out = await runGmailSyncAll(["a", "b", "c"], async (id) => { order.push(id); return res(id, { fetched: 2, ingested: 1, duplicates: 1 }); });
    expect(order).toEqual(["a", "b", "c"]);
    expect(out).toMatchObject({ accounts: 3, fetched: 6, ingested: 3, duplicates: 3, errors: 0, quota: 0 });
  });
  it("quota sur une boîte : les autres continuent, ce n'est pas une erreur", async () => {
    const out = await runGmailSyncAll(["a", "b", "c"], async (id) => (id === "b" ? res(id, { status: "quota", notice: GMAIL_QUOTA_MESSAGE }) : res(id, { fetched: 3, ingested: 3 })));
    expect(out).toMatchObject({ errors: 0, quota: 1, ingested: 6 });
  });
  it("plafond par relève : les boîtes restantes sont reportées sans appel", async () => {
    const called: string[] = [];
    const out = await runGmailSyncAll(["a", "b", "c", "d"], async (id) => { called.push(id); return res(id, { fetched: 100, ingested: 100 }); });
    expect(called).toEqual(["a", "b"]);
    expect(out.details.map((d) => d.status)).toEqual(["ok", "ok", "deferred", "deferred"]);
    expect(out.errors).toBe(0);
  });
});
