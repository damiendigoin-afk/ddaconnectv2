import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Anti-doublon des notifications de clôture TDV (incident DM-066-TJ, 30/11) :
 * transport mail FAUX, base simulée avec la même sémantique que
 * claim_tour_notification / settle_tour_notification (contrainte unique).
 */
// Garde-fou : aucun client réel ne peut joindre la base pendant ces tests.
vi.hoisted(() => {
  process.env["SUPABASE_URL"] = "http://127.0.0.1:9";
  process.env["SUPABASE_SERVICE_ROLE_KEY"] = "test-only";
});

type Row = Record<string, unknown>;
type Claim = { status: string; attempt: number; provider_id: string | null };

const db = {
  claims: new Map<string, Claim>(),
  emailLogs: [] as Row[],
  recipients: ["fo@test.fr"] as string[],
  claimError: false,
};
type Send = { to: string; key: string };
let sends: Send[] = [];
let provider: (to: string, key: string) => Promise<{ ok: boolean; status: number; id?: string; error?: string }>;

const tick = () => new Promise((r) => setTimeout(r, 0));

const sb = {
  rpc: async (fn: string, a: Row) => {
    await tick();
    const k = `${a["_inspection"]}|${String(a["_recipient"]).toLowerCase()}`;
    if (fn === "claim_tour_notification") {
      if (db.claimError) return { data: null, error: { message: "boom" } };
      const c = db.claims.get(k);
      if (!c) {
        db.claims.set(k, { status: "reserved", attempt: 1, provider_id: null });
        return { data: { claimed: true, attempt: 1, status: "reserved" }, error: null };
      }
      if (c.status === "failed") {
        c.status = "reserved";
        c.attempt += 1;
        return { data: { claimed: true, attempt: c.attempt, status: "reserved" }, error: null };
      }
      return { data: { claimed: false, attempt: c.attempt, status: c.status }, error: null };
    }
    const c = db.claims.get(k);
    if (a["_attempt"] === null) {
      if (a["_status"] === "sent" && (!c || ["failed", "uncertain"].includes(c.status)))
        db.claims.set(k, { status: "sent", attempt: c?.attempt ?? 1, provider_id: a["_provider_id"] as string });
      else if (a["_status"] === "uncertain" && (!c || c.status === "failed"))
        db.claims.set(k, { status: "uncertain", attempt: c?.attempt ?? 1, provider_id: null });
    } else if (c && c.attempt === a["_attempt"] && c.status === "reserved") {
      c.status = a["_status"] as string;
      c.provider_id = a["_provider_id"] as string | null;
    }
    return { data: null, error: null };
  },
  from: (table: string) => {
    const api: Record<string, unknown> = {};
    const rowsFor = () => {
      if (table === "tour_notification_recipients")
        return { data: db.recipients.map((email) => ({ email })), error: null };
      return { data: [], error: null };
    };
    Object.assign(api, {
      select: () => api,
      eq: () => api,
      or: () => Promise.resolve(rowsFor()),
      order: () => api,
      in: () => api,
      limit: () => Promise.resolve(rowsFor()),
      then: (r: (v: unknown) => unknown) => r(rowsFor()),
      insert: (values: Row) => {
        const id = `${table}-${Math.random()}`;
        if (table === "email_logs") db.emailLogs.push({ ...values, id });
        return { select: () => ({ single: async () => ({ data: { id }, error: null }) }) };
      },
      update: (values: Row) => ({
        eq: async (_c: string, id: string) => {
          const l = db.emailLogs.find((x) => x["id"] === id);
          if (l) Object.assign(l, values);
          return { error: null };
        },
      }),
      single: async () =>
        table === "vehicle_inspections"
          ? {
              data: { id: "t1", site_id: "s1", status: "completed", vehicle: { plate: "DM-066-TJ" }, repair_order: null },
              error: null,
            }
          : { data: null, error: null },
    });
    return api;
  },
};

vi.mock("@/integrations/supabase/client.server", () => { return { supabaseAdmin: sb }; });
vi.mock("../public-url.server", () => ({ publicOrigin: (o: string) => o }));
let pdfLength = 1000;
vi.mock("../tour-pdf.server", () => ({
  tourLogoUrl: () => "",
  buildTourPdf: async () => ({ base64: "JVBERi0".padEnd(pdfLength++, "A"), photoCount: 0 }),
}));
vi.mock("../email.server", () => {
  const send = async (i: { to: string; idempotencyKey: string }) => {
    sends.push({ to: i.to, key: i.idempotencyKey });
    return provider(i.to, i.idempotencyKey);
  };
  return { brandedEmail: (x: string) => x, emailButton: () => "", sendEmail: send, sendEmailWithAttachments: send };
});

import { notifyTourCompleted } from "../tour-notify.server";
import { sendTourFallbackNotice } from "../tour-notify-fallback.server";
import { classifyProviderOutcome, frontOfficeErrorMessage, UNCERTAIN_SEND_MESSAGE } from "../tour-notify-core";

const auto = () =>
  notifyTourCompleted({ inspectionId: "t1", origin: "https://x.test", mode: "automatic", logId: null });
const fallback = () => sendTourFallbackNotice({ inspectionId: "t1", origin: "https://x.test", logId: null, reason: "test" });

beforeAll(async () => {
  // Charge une fois les modules dynamiques avant les tests concurrents.
  db.recipients = [];
  await auto();
  await fallback();
});

beforeEach(() => {
  db.claims.clear();
  db.emailLogs = [];
  db.recipients = ["fo@test.fr"];
  db.claimError = false;
  sends = [];
  let n = 0;
  provider = async () => ({ ok: true, status: 200, id: `re_${++n}` });
});

describe("notification automatique de clôture : une seule par tour et destinataire", () => {
  it("12 clôtures simultanées => 1 seul appel fournisseur, un seul envoi journalisé", async () => {
    const res = await Promise.all(Array.from({ length: 12 }, auto));
    expect(sends).toHaveLength(1);
    expect(db.emailLogs.filter((l) => l["status"] === "sent")).toHaveLength(1);
    expect(res.filter((r) => r.ok).length).toBeGreaterThanOrEqual(1);
    // Aucune requête concurrente ne prétend « déjà envoyé » pendant la réservation.
    for (const r of res.filter((x) => !x.ok)) expect(r.error).toMatch(/en cours/);
  });

  it("relance après succès => 0 appel supplémentaire", async () => {
    await auto();
    const again = await auto();
    expect(sends).toHaveLength(1);
    expect(again.ok).toBe(true);
  });

  it("destinataires multiples en concurrence : un envoi par destinataire", async () => {
    db.recipients = ["a@test.fr", "b@test.fr", "A@test.fr "];
    await Promise.all(Array.from({ length: 6 }, auto));
    expect(sends.map((s) => s.to).sort()).toEqual(["a@test.fr", "b@test.fr"]);
  });

  it("panne partielle : seul le destinataire refusé (4xx) peut être retenté", async () => {
    db.recipients = ["a@test.fr", "b@test.fr"];
    provider = async (to) => (to === "b@test.fr" ? { ok: false, status: 422, error: "invalid" } : { ok: true, status: 200, id: "re_a" });
    const first = await auto();
    expect(first.ok).toBe(false);
    provider = async () => ({ ok: true, status: 200, id: "re_b" });
    await auto();
    expect(sends.map((s) => s.to)).toEqual(["a@test.fr", "b@test.fr", "b@test.fr"]);
    // Clé stable par réservation, distincte à la nouvelle réservation.
    expect(sends[1]?.key).not.toBe(sends[2]?.key);
    expect(sends[2]?.key).toMatch(/-a2$/);
  });

  it("clé fournisseur indépendante de la taille du PDF", async () => {
    db.recipients = ["a@test.fr"];
    provider = async () => ({ ok: false, status: 422, error: "x" });
    await auto();
    db.claims.get("t1|a@test.fr")!.status = "failed";
    db.claims.get("t1|a@test.fr")!.attempt = 0; // force même numéro de réservation
    await auto();
    expect(sends[0]?.key).toBe(sends[1]?.key);
  });

  it("409, 5xx, réseau ou réponse sans id => incertain, sans succès fictif ni renvoi", async () => {
    for (const r of [
      { ok: false, status: 409, error: "invalid_idempotent_request" },
      { ok: false, status: 503, error: "down" },
      { ok: true, status: 200 },
    ]) {
      db.claims.clear();
      sends = [];
      provider = async () => r;
      const a = await auto();
      expect(a.ok).toBe(false);
      expect(db.claims.get("t1|fo@test.fr")?.status).toBe("uncertain");
      const b = await auto();
      expect(b.ok).toBe(false);
      expect(b.error).toMatch(/incertaine/);
      expect(sends).toHaveLength(1);
    }
    db.claims.clear();
    sends = [];
    provider = async () => {
      throw new Error("timeout");
    };
    expect((await auto()).ok).toBe(false);
    expect(db.claims.get("t1|fo@test.fr")?.status).toBe("uncertain");
  });

  it("409 Resend : message rendu incertain, jamais « déjà envoyée » ni JSON, première réponse et retry", async () => {
    for (const name of ["invalid_idempotent_request", "concurrent_idempotent_requests"]) {
      const raw = JSON.stringify({ statusCode: 409, name, message: "x" });
      for (const mode of ["automatic", "manual"] as const) {
        db.claims.clear();
        sends = [];
        provider = async () => ({ ok: false, status: 409, error: raw });
        const call = () =>
          mode === "automatic"
            ? auto()
            : notifyTourCompleted({ inspectionId: "t1", origin: "https://x.test", mode: "manual" });
        const first = await call();
        expect(first.ok).toBe(false);
        expect(first.error).toBe(UNCERTAIN_SEND_MESSAGE);
        expect(frontOfficeErrorMessage(first.error)).toBe(UNCERTAIN_SEND_MESSAGE);
        const retry = await auto();
        const shown = frontOfficeErrorMessage(retry.error);
        expect(retry.ok).toBe(false);
        expect(shown).toMatch(/incertaine/);
        expect(shown).not.toMatch(/déjà envoyée|statusCode|\{/);
        expect(sends).toHaveLength(1);
      }
      db.claims.clear();
      sends = [];
      provider = async () => ({ ok: false, status: 409, error: raw });
      const f1 = await fallback();
      expect(f1.ok).toBe(false);
      expect(frontOfficeErrorMessage(f1.error)).toBe(UNCERTAIN_SEND_MESSAGE);
      const f2 = await fallback();
      expect(f2.ok).toBe(false);
      expect(frontOfficeErrorMessage(f2.error)).toMatch(/incertaine/);
      expect(frontOfficeErrorMessage(f2.error)).not.toMatch(/déjà envoyée|statusCode|\{/);
      expect(frontOfficeErrorMessage(raw)).toBe(UNCERTAIN_SEND_MESSAGE);
    }
  });

  it("manuel 409/réseau puis clôture auto => aucun nouvel appel fournisseur", async () => {
    const cases: Array<() => Promise<{ ok: boolean; status: number; error?: string }>> = [
      async () => ({ ok: false, status: 409, error: "invalid_idempotent_request" }),
      async () => ({ ok: false, status: 409, error: "concurrent_idempotent_requests" }),
      async () => {
        throw new Error("network");
      },
    ];
    for (const p of cases) {
      db.claims.clear();
      sends = [];
      provider = p;
      await notifyTourCompleted({ inspectionId: "t1", origin: "https://x.test", mode: "manual" });
      expect(db.claims.get("t1|fo@test.fr")?.status).toBe("uncertain");
      expect((await auto()).ok).toBe(false);
      expect((await fallback()).ok).toBe(false);
      expect(sends).toHaveLength(1);
    }
    // jamais de dégradation d'une preuve sent
    db.claims.set("t1|fo@test.fr", { status: "sent", attempt: 1, provider_id: "re_x" });
    provider = cases[0]!;
    await notifyTourCompleted({ inspectionId: "t1", origin: "https://x.test", mode: "manual" });
    expect(db.claims.get("t1|fo@test.fr")?.status).toBe("sent");
  });

  it("échec de réservation => aucun envoi", async () => {
    db.claimError = true;
    const r = await auto();
    expect(r.ok).toBe(false);
    expect(sends).toHaveLength(0);
  });

  it("secours concurrent au service complet : partage le verrou", async () => {
    await Promise.all([auto(), fallback(), auto(), fallback(), fallback()]);
    expect(sends).toHaveLength(1);
    const after = await fallback();
    expect(after.ok).toBe(true);
    expect(sends).toHaveLength(1);
  });

  it("renvoi manuel toujours possible, et l'enregistre pour bloquer l'automatique", async () => {
    await notifyTourCompleted({ inspectionId: "t1", origin: "https://x.test", mode: "manual", requestId: "11111111-1111-1111-1111-111111111111" });
    expect(sends).toHaveLength(1);
    expect(db.claims.get("t1|fo@test.fr")?.status).toBe("sent");
    await auto();
    expect(sends).toHaveLength(1);
    await notifyTourCompleted({ inspectionId: "t1", origin: "https://x.test", mode: "manual" });
    expect(sends).toHaveLength(2);
  });

  it("double clic manuel : même demande => même clé fournisseur", async () => {
    const requestId = "22222222-2222-2222-2222-222222222222";
    await Promise.all([1, 2].map(() => notifyTourCompleted({ inspectionId: "t1", origin: "https://x.test", mode: "manual", requestId })));
    expect(new Set(sends.map((s) => s.key)).size).toBe(1);
  });

  it("classification des issues fournisseur", () => {
    expect(classifyProviderOutcome({ ok: true, id: "re_1", status: 200 })).toBe("sent");
    expect(classifyProviderOutcome({ ok: false, status: 422 })).toBe("failed");
    expect(classifyProviderOutcome({ ok: false, status: 409 })).toBe("uncertain");
    expect(classifyProviderOutcome({ ok: false, status: 0, error: "network" })).toBe("uncertain");
  });
});
