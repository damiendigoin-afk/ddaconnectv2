/** Contrat assaini de recette, indépendant de tout protocole fournisseur non documenté. */
export type FaurieArticleKind = "piece" | "pneu";
export type FauriePrice = { amount: number | null; currency: string | null; taxBasis: "HT" | "TTC" | null; source: string | null; promotion: string | null };
export type FaurieArticle = {
  reference: string;
  designation: string | null;
  purchase: FauriePrice | null;
  catalogue: FauriePrice | null;
  ddaSale: FauriePrice | null;
  availability: { quantity: number | null; status: string | null; leadTime: string | null; scope: string | null };
  tyre: { brand: string | null; model: string | null; dimension: string | null; indices: string | null; season: string | null } | null;
};
export type FaurieOutcome = "blocked" | "catalogue_verified" | "found" | "replacement" | "not_found" | "portal_reachable" | "login_page" | "bad_request" | "auth_required" | "forbidden" | "rate_limited" | "provider_error" | "timeout" | "unusable" | "anti_robot" | "local_invalid";
export type FaurieDiagnostic = {
  siteId: string;
  origin: "server" | "fixture" | "local";
  action: "connection" | "search";
  reference: string | null;
  kind: FaurieArticleKind | null;
  outcome: FaurieOutcome;
  stage: "configuration" | "validation_locale" | "authentification" | "catalogue";
  at: string;
  durationMs: number;
  httpStatus: number | null;
  message: string;
  article: FaurieArticle | null;
};

export const FAURIE_WITNESSES: ReadonlyArray<{ reference: string; kind: FaurieArticleKind; label: string; observed: boolean }> = [
  { reference: "7711647762", kind: "pneu", label: "Michelin CrossClimate 2 XL · 95V", observed: true },
  { reference: "7711700174", kind: "pneu", label: "Kleber Quadraxer 3 XL · 95H", observed: true },
  { reference: "7711700210", kind: "pneu", label: "Kleber Quadraxer 3 XL · 95V", observed: true },
  { reference: "214992066R", kind: "piece", label: "Convergent G", observed: true },
  { reference: "149566215R", kind: "piece", label: "Électrovanne de pilotage turbo", observed: false },
  { reference: "8200650777", kind: "piece", label: "Capteur de température d’eau", observed: false },
];

export const FAURIE_OUTCOME_LABEL: Record<FaurieOutcome, string> = {
  blocked: "Consultation catalogue indisponible", catalogue_verified: "Catalogue vérifié", found: "Correspondance exacte",
  replacement: "Référence différente / remplacement à vérifier", not_found: "Référence introuvable",
  portal_reachable: "Portail joignable", login_page: "Page de connexion — catalogue non confirmé",
  bad_request: "Requête refusée", auth_required: "Authentification requise ou expirée", forbidden: "Accès refusé",
  rate_limited: "Limitation de fréquence", provider_error: "Erreur fournisseur", timeout: "Délai dépassé",
  unusable: "Réponse inexploitable", anti_robot: "Contrôle anti-robot — essai arrêté", local_invalid: "Saisie invalide",
};

export function normalizeFaurieReference(value: string): string { return value.trim().toUpperCase(); }
export function validFaurieReference(value: string): boolean { return /^[A-Z0-9-]{1,60}$/.test(normalizeFaurieReference(value)); }
export function faurieMatch(requested: string, returned: string): "exact" | "different" {
  return normalizeFaurieReference(requested) === normalizeFaurieReference(returned) ? "exact" : "different";
}
export function faurieQuantity(value: number | null): number | null {
  return value !== null && Number.isFinite(value) && value >= 0 && Number.isInteger(value) ? value : null;
}
export function faurieStock(a: FaurieArticle["availability"]): "out_of_stock" | "quantity_known" | "unknown" {
  const q = faurieQuantity(a.quantity);
  return q === 0 ? "out_of_stock" : q === null ? "unknown" : "quantity_known";
}
export function faurieMoney(p: FauriePrice | null): string {
  if (!p || p.amount === null || !Number.isFinite(p.amount) || p.amount < 0) return "Non communiqué";
  const amount = p.amount.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${amount} ${p.currency ?? "Devise non communiquée"} · ${p.taxBasis ?? "Base fiscale non communiquée"}`;
}

/** Preuves explicites uniquement : un HTTP 200 et un article isolé ne prouvent pas l'authentification. */
export function classifyFaurieEvidence(e: {
  httpStatus: number | null; timeout?: boolean; antiRobotExplicit?: boolean; publicPage?: boolean;
  loginPage?: boolean; authenticatedCatalogue?: boolean; explicitEmpty?: boolean;
  action: "connection" | "search"; reference: string | null; article: FaurieArticle | null;
}): FaurieOutcome {
  if (e.timeout) return "timeout";
  if (e.antiRobotExplicit) return "anti_robot";
  if (e.httpStatus === 400) return "bad_request";
  if (e.httpStatus === 401) return "auth_required";
  if (e.httpStatus === 403) return "forbidden";
  if (e.httpStatus === 429) return "rate_limited";
  if (e.httpStatus !== null && e.httpStatus >= 500) return "provider_error";
  if (e.httpStatus !== 200) return "unusable";
  if (e.loginPage) return "login_page";
  if (e.publicPage) return "portal_reachable";
  if (!e.authenticatedCatalogue) return "unusable";
  if (e.article && !validFaurieReference(e.article.reference)) return "unusable";
  if (e.action === "connection" && (e.article || e.explicitEmpty)) return "catalogue_verified";
  if (e.article && e.reference) return faurieMatch(e.reference, e.article.reference) === "exact" ? "found" : "replacement";
  return e.explicitEmpty ? "not_found" : "unusable";
}