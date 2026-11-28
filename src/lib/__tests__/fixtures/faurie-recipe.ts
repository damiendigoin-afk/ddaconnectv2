import type { FaurieArticle, FaurieArticleKind } from "../../faurie-recipe";

/** SIMULATION LOCALE : repères utilisateur du 28/11/2026, jamais une réponse réseau Faurie.
 * HT/TTC inconnu. Les deux candidats sans valeurs ne sont PAS confirmés au catalogue.
 */
export const FAURIE_FIXTURE_ORIGIN = "fixture" as const;
export function simulatedArticle(reference: string, designation: string | null, catalogue: number | null, purchase: number | null, quantity: number | null): FaurieArticle {
  const price = (amount: number | null) => amount === null ? null : { amount, currency: "EUR", taxBasis: null, source: "SIMULATION — repère portail fourni par le demandeur", promotion: null };
  return { reference, designation, catalogue: price(catalogue), purchase: price(purchase), ddaSale: null,
    availability: { quantity, status: null, leadTime: null, scope: null }, tyre: null };
}
export const FAURIE_RECIPE_FIXTURES: ReadonlyArray<{ kind: FaurieArticleKind; candidate: boolean; article: FaurieArticle }> = [
  { kind: "pneu", candidate: false, article: { ...simulatedArticle("7711647762", "Michelin CrossClimate 2 XL · 195/65 R15 95V", 114, 76.38, 194),
    tyre: { brand: "Michelin", model: "CrossClimate 2 XL", dimension: "195/65 R15", indices: "95V", season: null } } },
  { kind: "pneu", candidate: false, article: { ...simulatedArticle("7711700174", "Kleber Quadraxer 3 XL · 195/65 R15 95H", 94, 62.98, 85),
    tyre: { brand: "Kleber", model: "Quadraxer 3 XL", dimension: "195/65 R15", indices: "95H", season: null } } },
  { kind: "pneu", candidate: false, article: { ...simulatedArticle("7711700210", "Kleber Quadraxer 3 XL · 195/65 R15 95V", 98.5, 66, 0),
    tyre: { brand: "Kleber", model: "Quadraxer 3 XL", dimension: "195/65 R15", indices: "95V", season: null } } },
  { kind: "piece", candidate: false, article: simulatedArticle("214992066R", "Convergent G", 119.25, 87.05, 10) },
  { kind: "piece", candidate: true, article: simulatedArticle("149566215R", "Électrovanne de pilotage turbo", null, null, null) },
  { kind: "piece", candidate: true, article: simulatedArticle("8200650777", "Capteur de température d’eau", null, null, null) },
];