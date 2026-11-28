import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const mocks = vi.hoisted(() => ({ admin: vi.fn(), encrypt: vi.fn(), signedIn: true }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.admin } }));
vi.mock("../crypto.server", () => ({ encryptSecret: mocks.encrypt }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: ({ next }: { next: () => unknown }) => {
    if (!mocks.signedIn) throw new Error("Unauthenticated");
    return next();
  },
}));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let middleware: Array<(args: unknown) => unknown> = [];
    let validate: ((input: unknown) => unknown) | undefined;
    return {
      middleware(items: typeof middleware) { middleware = items; return this; },
      inputValidator(fn: (input: unknown) => unknown) { validate = fn; return this; },
      handler(fn: (args: unknown) => unknown) {
        return async (args: Record<string, unknown>) => {
          const run = (index: number): unknown => {
            const current = middleware[index];
            return current ? current({ ...args, next: () => run(index + 1) })
              : fn({ ...args, data: validate ? validate(args["data"]) : args["data"] });
          };
          return run(0);
        };
      },
    };
  },
}));

import { getFaurieSettings, saveFaurieSettings, deleteFaurieSettings } from "../faurie.functions";
import { readFaurieStatus, storeFaurieCredentials } from "../faurie-store.server";
import { FAURIE_PORTAL, faurieProvider } from "../faurie";

const CASTELS = "23f64579-eaa9-406d-aec7-d29731ba0020";
const LALINDE = "92f38b10-7444-44e1-8d86-84ce6b510a59";
type Result = { data: unknown; error: { message: string } | null };
function query(result: Result) {
  const q = {
    select: vi.fn(() => q), eq: vi.fn(() => q),
    upsert: vi.fn(() => q), delete: vi.fn(() => q),
    maybeSingle: vi.fn(async () => result),
    then: (resolve: (v: Result) => unknown) => Promise.resolve(result).then(resolve),
  };
  return q;
}
function fixture(options: { active?: boolean; manager?: boolean; access?: boolean; site?: boolean; rpcError?: boolean; storageError?: boolean; configured?: boolean } = {}) {
  let saved = options.configured === true;
  const store = query({ data: null, error: options.storageError ? { message: "private database detail" } : null });
  store.maybeSingle.mockImplementation(async () => ({ data: saved ? { updated_at: "2026-11-28T16:06:00Z" } : null, error: options.storageError ? { message: "private database detail" } : null }));
  store.upsert.mockImplementation(() => { saved = true; return store; });
  store.delete.mockImplementation(() => { saved = false; return store; });
  mocks.admin.mockReturnValue(store);
  const site = query({ data: options.site === false ? null : { id: CASTELS, code: "castillon", active: true }, error: null });
  const rpc = vi.fn(async (name: string) => ({
    data: name === "is_active_user" ? options.active !== false : name === "has_role" ? options.manager !== false : options.access !== false,
    error: options.rpcError ? { message: "rpc failed" } : null,
  }));
  const context = { supabase: { rpc, from: vi.fn(() => site) } as unknown as SupabaseClient<Database>, userId: "operator" };
  return { context, store, site, rpc };
}
// RPC builders are replaced by executable handlers for the tests only.
function call(fn: unknown, context: unknown, data?: unknown): Promise<unknown> {
  return (fn as (args: Record<string, unknown>) => Promise<unknown>)({ context, ...(data === undefined ? {} : { data }) });
}
const credentials = { siteId: CASTELS, username: "fixture-user", password: "fixture-password" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.signedIn = true;
  mocks.encrypt.mockReturnValue("encrypted-fixture");
});

describe("Faurie — paramètres Castels seulement", () => {
  it("fixe le portail exact sans endpoint panier/commande", () => {
    expect(FAURIE_PORTAL).toBe("https://autoconnect.reyrey-neo.fr/autoconnect/neo/FAURIEHUBPR");
  });
  it("refuse une session absente avant toute lecture des secrets", async () => {
    const f = fixture(); mocks.signedIn = false;
    for (const fn of [getFaurieSettings, saveFaurieSettings, deleteFaurieSettings])
      await expect(call(fn, f.context, credentials)).rejects.toThrow("Unauthenticated");
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it.each([{ manager: false }, { active: false }, { access: false }, { site: false }, { rpcError: true }])("refuse les contrôles serveur négatifs %j", async (options) => {
    const f = fixture(options);
    for (const fn of [getFaurieSettings, saveFaurieSettings, deleteFaurieSettings])
      await expect(call(fn, f.context, fn === getFaurieSettings ? undefined : fn === deleteFaurieSettings ? { siteId: CASTELS } : credentials)).rejects.toThrow();
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("refuse Lalinde en sauvegarde et suppression, sans toucher au coffre", async () => {
    const f = fixture();
    for (const fn of [saveFaurieSettings, deleteFaurieSettings])
      await expect(call(fn, f.context, fn === saveFaurieSettings ? { ...credentials, siteId: LALINDE } : { siteId: LALINDE })).rejects.toThrow("limité au garage Castels");
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("ne consulte que le site actif castillon et son droit explicite", async () => {
    const f = fixture();
    await call(getFaurieSettings, f.context);
    expect(f.site.eq).toHaveBeenCalledWith("code", "castillon");
    expect(f.site.eq).toHaveBeenCalledWith("active", true);
    expect(f.rpc).toHaveBeenCalledWith("user_can_access_site", { _user_id: "operator", _site_id: CASTELS });
  });
  it("chiffre les deux champs et isole le provider par garage", async () => {
    const f = fixture();
    const result = await call(saveFaurieSettings, f.context, credentials);
    expect(mocks.encrypt).toHaveBeenCalledTimes(2);
    expect(f.store.upsert).toHaveBeenCalledWith(expect.objectContaining({ provider: `faurie:${CASTELS}`, username_enc: "encrypted-fixture", password_enc: "encrypted-fixture", updated_by: "operator" }), { onConflict: "provider" });
    expect(result).toEqual({ ok: true });
  });
  it("recharge le statut après sauvegarde puis suppression ciblée", async () => {
    const f = fixture();
    expect(await call(getFaurieSettings, f.context)).toEqual({ siteId: CASTELS, configured: false, updatedAt: null });
    await call(saveFaurieSettings, f.context, credentials);
    expect(await call(getFaurieSettings, f.context)).toEqual({ siteId: CASTELS, configured: true, updatedAt: "2026-11-28T16:06:00Z" });
    await call(deleteFaurieSettings, f.context, { siteId: CASTELS });
    expect(await call(getFaurieSettings, f.context)).toEqual({ siteId: CASTELS, configured: false, updatedAt: null });
    expect(f.store.eq).toHaveBeenCalledWith("provider", faurieProvider(CASTELS));
  });
  it("ne lit ni ne renvoie les champs secrets pour le statut", async () => {
    const f = fixture({ configured: true });
    expect(await readFaurieStatus(CASTELS)).toEqual({ configured: true, updatedAt: "2026-11-28T16:06:00Z" });
    expect(f.store.select).toHaveBeenCalledWith("updated_at");
    expect(mocks.encrypt).not.toHaveBeenCalled();
  });
  it("ne fait aucun appel réseau Faurie pendant le cycle de paramétrage", async () => {
    const f = fixture(); const fetch = vi.spyOn(globalThis, "fetch");
    try {
      await call(saveFaurieSettings, f.context, credentials);
      await call(getFaurieSettings, f.context);
      await call(deleteFaurieSettings, f.context, { siteId: CASTELS });
      expect(fetch).not.toHaveBeenCalled();
    } finally { fetch.mockRestore(); }
  });
  it.each(["", "   "])("refuse les mots de passe vides avant stockage", async (password) => {
    const f = fixture();
    await expect(call(saveFaurieSettings, f.context, { ...credentials, password })).rejects.toThrow();
    expect(mocks.admin).not.toHaveBeenCalled();
  });
  it("ne transforme pas une erreur de statut en non configuré", async () => {
    fixture({ storageError: true });
    await expect(readFaurieStatus(CASTELS)).rejects.toThrow("Lecture du statut Faurie impossible.");
  });
  it("assainit les erreurs de stockage et chiffrement sans journalisation", async () => {
    fixture({ storageError: true });
    const log = vi.spyOn(console, "error");
    try {
      await expect(storeFaurieCredentials(CASTELS, credentials.username, credentials.password, "operator")).rejects.toThrow("Enregistrement sécurisé Faurie impossible.");
      mocks.encrypt.mockImplementation(() => { throw new Error("private crypto detail"); });
      await expect(storeFaurieCredentials(CASTELS, credentials.username, credentials.password, "operator")).rejects.toThrow("Enregistrement sécurisé Faurie impossible.");
      expect(log).not.toHaveBeenCalled();
    } finally { log.mockRestore(); }
  });
});