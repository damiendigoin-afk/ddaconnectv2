import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { authorizeFaurie } from "./faurie-access.server";
import { readFaurieStatus } from "./faurie-store.server";
import { FAURIE_BLOCKER } from "./faurie";
import type { FaurieArticleKind, FaurieDiagnostic } from "./faurie-recipe";

/** Aucun protocole autorisé connu : vérifie la configuration, sans lire/déchiffrer les accès ni appeler Faurie. */
export async function runFaurieRecipe(
  context: { supabase: SupabaseClient<Database>; userId: string },
  input: { siteId: string; action: "connection" | "search"; reference: string | null; kind: FaurieArticleKind | null },
): Promise<FaurieDiagnostic> {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = Symbol("deadline");
  try {
    const configuration = await Promise.race([
      (async () => {
        const siteId = await authorizeFaurie(context, input.siteId);
        return readFaurieStatus(siteId);
      })(),
      new Promise<typeof timeout>((resolve) => { timer = setTimeout(() => resolve(timeout), 10_000); }),
    ]);
    const expired = configuration === timeout;
    return {
      ...input, origin: "server", at: new Date().toISOString(), durationMs: Date.now() - started,
      outcome: expired ? "timeout" : "blocked", stage: "configuration", httpStatus: null, article: null,
      message: expired ? "Délai de vérification de la configuration dépassé. Aucun appel Faurie effectué."
        : `${configuration.configured ? "Accès Castels enregistré." : "Aucun accès Castels enregistré."} ${FAURIE_BLOCKER} Aucun appel fournisseur effectué.`,
    };
  } finally { if (timer !== undefined) clearTimeout(timer); }
}