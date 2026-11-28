import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { authorizeFaurie } from "./faurie-access.server";
import { readFaurieCredentials, readFaurieStatus } from "./faurie-store.server";
import { classifyFaurieEvidence, faurieMatch, type FaurieArticleKind, type FaurieDiagnostic } from "./faurie-recipe";
import { faurieDdaSale, parseFaurieResults } from "./faurie-results";
import { faurieLoginAndSearch, withFaurieSlot } from "./faurie-session.server";

const DEADLINE_MS = 40_000;

/** Consultation lecture seule via le parcours normal du portail (une connexion, aucune relance, aucun panier/devis/commande). */
export async function runFaurieRecipe(
  context: { supabase: SupabaseClient<Database>; userId: string },
  input: { siteId: string; action: "connection" | "search"; reference: string | null; kind: FaurieArticleKind | null },
): Promise<FaurieDiagnostic> {
  const started = Date.now();
  const base = { ...input, origin: "server" as const, article: null };
  const end = (d: Partial<FaurieDiagnostic> & Pick<FaurieDiagnostic, "outcome" | "stage" | "message">): FaurieDiagnostic =>
    ({ ...base, httpStatus: null, ...d, at: new Date().toISOString(), durationMs: Date.now() - started });

  const siteId = await authorizeFaurie(context, input.siteId);
  const status = await readFaurieStatus(siteId);
  if (!status.configured) return end({ outcome: "blocked", stage: "configuration", message: "Aucun accès Castels enregistré. Aucun appel fournisseur effectué." });
  const creds = await readFaurieCredentials(siteId);
  if (!creds) return end({ outcome: "blocked", stage: "configuration", message: "Accès Castels incomplets. Aucun appel fournisseur effectué." });

  const slot = await withFaurieSlot(() => consult(creds));
  if (slot === "busy") return end({ outcome: "rate_limited", stage: "configuration", message: "Une consultation Faurie est déjà en cours. Réessayez dans quelques secondes." });
  if (slot === "too_soon") return end({ outcome: "rate_limited", stage: "configuration", message: "Consultation Faurie trop rapprochée (10 s minimum). Aucun appel effectué." });
  return slot;

  async function consult(creds: { username: string; password: string }): Promise<FaurieDiagnostic> {
  const signal = AbortSignal.timeout(DEADLINE_MS);
  try {
    const s = await faurieLoginAndSearch(creds.username, creds.password, input.action === "search" ? input.reference : null, signal);
    const stage = s.stage === "portal" || s.stage === "login" || s.stage === "menu" ? "authentification" : "catalogue";
    const trail = s.steps.map((x) => `${x.step} ${x.status ?? "—"}`).join(" → ");
    if (s.antiRobot) return end({ outcome: "anti_robot", stage, httpStatus: s.httpStatus, message: `${s.blocker} Étapes : ${trail}.` });
    if (s.blocker) {
      const outcome = s.httpStatus !== null && s.httpStatus !== 200
        ? classifyFaurieEvidence({ httpStatus: s.httpStatus, action: input.action, reference: input.reference, article: null })
        : s.authenticated ? "unusable" : s.stage === "login" ? "login_page" : "unusable";
      return end({ outcome, stage, httpStatus: s.httpStatus, message: `${s.blocker} Étapes : ${trail}.` });
    }
    if (input.action === "connection") {
      return end({ outcome: "catalogue_verified", stage: "catalogue", httpStatus: s.httpStatus,
        message: `Catalogue authentifié Castels atteint (menu avec déconnexion, catalogue et recherche par référence). Étapes : ${trail}.` });
    }
    const parsed = parseFaurieResults(s.resultsHtml ?? "");
    const ref = input.reference ?? "";
    const article = parsed.articles.find((a) => faurieMatch(ref, a.reference) === "exact") ?? parsed.articles[0] ?? null;
    if (article) {
      const { data: settings } = input.kind === "pneu"
        ? await context.supabase.from("commercial_settings").select("margin_pct,min_margin_ht").limit(1).maybeSingle()
        : { data: null };
      article.ddaSale = faurieDdaSale(input.kind, article.purchase, settings ?? null);
      const outcome = faurieMatch(ref, article.reference) === "exact" ? "found" : "replacement";
      return end({ outcome, stage: "catalogue", httpStatus: s.httpStatus, article,
        message: `${parsed.count ?? parsed.articles.length} résultat(s) Faurie. ${article.ddaSale ? "Prix de vente DDA calculé avec la règle pneus existante." : "Prix de vente DDA non disponible : aucune règle de vente applicable."} Étapes : ${trail}.` });
    }
    return end({ outcome: parsed.count === 0 ? "not_found" : "unusable", stage: "catalogue", httpStatus: s.httpStatus,
      message: parsed.count === 0 ? `Aucun résultat Faurie pour ${ref}. Étapes : ${trail}.` : `Tableau de résultats non reconnu. Étapes : ${trail}.` });
  } catch (e) {
    const timeout = signal.aborted || (e instanceof Error && e.name === "AbortError");
    return end({ outcome: timeout ? "timeout" : "unusable", stage: "authentification",
      message: timeout ? "Délai Faurie dépassé (40 s). Aucune relance automatique." : "Consultation Faurie interrompue (erreur réseau ou réponse inattendue)." });
  }
  }
}
