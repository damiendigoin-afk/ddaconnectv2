/** Conversion pure des pneus Faurie au format commun du moteur pneus (aucune saison ni disponibilité inventée). */
import type { FaurieArticle } from "./faurie-recipe";
import { districashSeason } from "./districash";
import { globalBrandTier } from "./tire-brand-reference";
import { normalizeTireSize, type TireOffer, type TireSeason } from "./tires";

/**
 * Saison : le filtre saison Faurie ne renvoie aucun résultat (colonne Type vide, constaté le 28/11/2026),
 * donc saison lue dans la désignation avec la règle Districash existante ; sinon offre écartée.
 */

export type FaurieTyreRes = {
  ok: boolean; error: string; consultedAt: string;
  results: { articles: FaurieArticle[] }[];
};

export function faurieTyreOffers(
  res: FaurieTyreRes, quantity: number, tierOf: (brand: string) => string | null,
): { offers: TireOffer[]; warning: string } {
  if (!res.ok) return { offers: [], warning: `Faurie : ${res.error}` };
  const seen = new Set<string>();
  const offers: TireOffer[] = [];
  let total = 0, noStock = 0, noPrice = 0, noBrand = 0, noSeason = 0, winter = 0;
  for (const { articles } of res.results) {
    for (const a of articles) {
      if (seen.has(a.reference)) continue;
      seen.add(a.reference); total++;
      const q = a.availability.quantity;
      const brand = a.tyre?.brand?.trim().toUpperCase() ?? "";
      if (a.purchase?.amount == null || a.purchase.taxBasis !== "HT") { noPrice++; continue; }
      if (q === null || q < quantity) { noStock++; continue; }
      if (!brand) { noBrand++; continue; }
      const season: TireSeason | null = districashSeason(a.designation ?? "");
      if (season === null) { noSeason++; continue; }
      if (season === "hiver") { winter++; continue; }
      const ix = /^(\d{2,3})([A-Z]\d?)$/.exec(a.tyre?.indices ?? "");
      const sizeTxt = a.tyre?.dimension ?? /\d{3}\/\d{2}\s*Z?R\s*\d{2}/i.exec(a.designation ?? "")?.[0] ?? null;
      offers.push({
        id: `faurie:${a.reference}`,
        tier: globalBrandTier(brand) ?? tierOf(brand) ?? "",
        season,
        is3pmsf: false,
        brand,
        model: a.designation ?? "",
        size: sizeTxt ? normalizeTireSize(sizeTxt) : "",
        purchase_price_ht: a.purchase.amount,
        // Catalogue HT de la même référence : tarif de référence d'affichage uniquement, jamais un prix de vente DDA.
        reference_price_ht: a.catalogue?.taxBasis === "HT" ? a.catalogue.amount : null,
        reference_source: "tarif catalogue Faurie AutoConnect",
        price_kind: "purchase_ht",
        mount_price_ttc: 0,
        source: "Faurie AutoConnect (prix d'achat HT, compte Castels)",
        source_url: null,
        product_url: null,
        price_date: res.consultedAt.slice(0, 10),
        active: true,
        created_at: res.consultedAt,
        updated_at: res.consultedAt,
        load_index: ix?.[1] ?? null,
        speed_index: ix?.[2] ?? null,
        availability: `Disponible (${q} en stock Faurie)`,
        supplier_ref: a.reference,
        supplier_key: "faurie",
      } as unknown as TireOffer);
    }
  }
  const excluded = [noStock ? `${noStock} en stock insuffisant` : "", noPrice ? `${noPrice} sans prix HT` : "", noBrand ? `${noBrand} sans marque` : "", noSeason ? `${noSeason} de saison non identifiée` : "", winter ? `${winter} hiver` : ""].filter(Boolean);
  let warning = offers.length ? "" : "Faurie : aucun pneu été/4 saisons en stock suffisant pour cette dimension.";
  if (excluded.length) warning = [warning, `Faurie : ${total} pneu(s) lus, écartés : ${excluded.join(", ")}.`].filter(Boolean).join(" ");
  return { offers, warning };
}
