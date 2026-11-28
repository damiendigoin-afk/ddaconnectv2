/** Recherche pneus par dimension Faurie (lecture seule), compte Castels uniquement, sans repli. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { authorizeFaurieQuote } from "./faurie-access.server";
import { readFaurieCredentials } from "./faurie-store.server";
import { parseFaurieResults } from "./faurie-results";
import { faurieLoginAndSearch, withFaurieSlot } from "./faurie-session.server";
import type { FaurieTyreRes } from "./faurie-tyres";

export async function faurieTyreSearchForSite(
  context: { supabase: SupabaseClient<Database>; userId: string },
  input: { siteId: string; width: string; height: string; diameter: string },
): Promise<FaurieTyreRes> {
  const consultedAt = new Date().toISOString();
  const fail = (error: string): FaurieTyreRes => ({ ok: false, error, consultedAt, results: [] });
  const siteId = await authorizeFaurieQuote(context, input.siteId);
  const creds = await readFaurieCredentials(siteId);
  if (!creds) return fail("aucun accès Castels enregistré.");
  const r = await withFaurieSlot(async () => {
    try {
      const s = await faurieLoginAndSearch(creds.username, creds.password, null, AbortSignal.timeout(40_000), false,
        { width: input.width, height: input.height, diameter: input.diameter, seasons: [""] });
      if (s.blocker || !s.authenticated) return fail(s.blocker ?? "session non prouvée.");
      return {
        ok: true, error: "", consultedAt,
        results: (s.tyreResults ?? []).map((t) => ({ articles: parseFaurieResults(t.html).articles })),
      } satisfies FaurieTyreRes;
    } catch (e) {
      return fail(e instanceof Error && e.name === "TimeoutError" ? "délai dépassé (40 s)." : "consultation interrompue.");
    }
  });
  if (r === "busy") return fail("une consultation est déjà en cours, réessayez.");
  if (r === "too_soon") return fail("consultation trop rapprochée (10 s minimum), réessayez.");
  return r;
}
