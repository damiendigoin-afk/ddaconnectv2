/**
 * Visibilité client de l'entrée de gamme (devis pneus interne, écran/PDF).
 * Présentation seulement : les offres sauvegardées ne sont jamais modifiées.
 * Par saison : l'entrée est masquée si elle est indisponible/sans prix, ou si
 * son prix de vente n'est pas strictement inférieur au milieu comparable
 * (même saison, disponible, même quantité). Sans milieu comparable, elle reste.
 */
import type { SevenOffer } from "@/lib/tires";
import { offerPriceLines } from "@/lib/tire-quote-display";

export type EntryHideReason = "unavailable" | "not_cheaper";

function price(o: SevenOffer): { total: number | null; unit: number | null; mount: number | null; qty: number } {
  const pl = offerPriceLines(o);
  const fin = (v: number | null) => (v != null && Number.isFinite(v) ? v : null);
  return { total: fin(pl.totalTtc), unit: pl.unitSellHt, mount: fin(pl.mountTtc), qty: pl.quantity };
}

function isEntry(o: SevenOffer): boolean {
  return o.kind === "gamme" && (o.tier === "entree" || o.slot.startsWith("entree_"));
}

function seasonOf(o: SevenOffer): string | null {
  return o.season ?? (o.slot.includes("_") ? o.slot.slice(o.slot.indexOf("_") + 1) : null);
}

export function entryHideReason(entry: SevenOffer, offers: SevenOffer[]): EntryHideReason | null {
  if (!isEntry(entry)) return null;
  const e = price(entry);
  if (!entry.available || (e.unit == null && e.total == null)) return "unavailable";
  const season = seasonOf(entry);
  const mid = offers.find(
    (o) => o.kind === "gamme" && (o.tier === "milieu" || o.slot.startsWith("milieu_")) && seasonOf(o) === season,
  );
  if (!mid || !mid.available) return null;
  const m = price(mid);
  if (m.qty !== e.qty) return null;
  // Base homogène : total client TTC (même quantité, mêmes prestations) ; sinon unitaire HT client.
  const sameMount = e.mount === m.mount;
  if (e.total != null && m.total != null && sameMount) return e.total < m.total ? null : "not_cheaper";
  if (e.unit != null && m.unit != null && sameMount) return e.unit < m.unit ? null : "not_cheaper";
  return null;
}

export function hiddenEntrySlots(offers: SevenOffer[]): Map<string, EntryHideReason> {
  const out = new Map<string, EntryHideReason>();
  for (const o of offers) {
    const r = entryHideReason(o, offers);
    if (r) out.set(o.slot, r);
  }
  return out;
}

export function clientVisibleOffers(offers: SevenOffer[]): SevenOffer[] {
  const hidden = hiddenEntrySlots(offers);
  return offers.filter((o) => !hidden.has(o.slot));
}
