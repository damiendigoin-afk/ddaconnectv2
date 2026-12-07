/**
 * Lecture d'affichage d'une offre pneus déjà chiffrée par priceTireLine.
 * Aucun recalcul métier : le prix de VENTE unitaire HT est celui du moteur
 * (base HT + marge, arrondi au centime), jamais le prix d'achat. La pose
 * n'y est jamais incluse.
 */
import type { SevenOffer } from "@/lib/tires";

export type OfferPriceLines = {
  /** Prix de vente unitaire HT d'UN pneu, hors montage (ligne pièce WinMotor). */
  unitSellHt: number | null;
  quantity: number;
  /** Pneus HT = unitaire HT × quantité. */
  tiresHt: number | null;
  /** Montage (main-d'œuvre) TTC, déjà multiplié par la quantité. */
  mountTtc: number | null;
  totalTtc: number | null;
};

export function offerPriceLines(o: SevenOffer): OfferPriceLines {
  const quantity = Math.max(1, Number(o.quantity) || 1);
  const unit = Number.isFinite(o.unitSellHt as number) ? (o.unitSellHt as number) : null;
  return {
    unitSellHt: unit,
    quantity,
    tiresHt: o.tiresHt ?? (unit == null ? null : Math.round(unit * quantity * 100) / 100),
    mountTtc: o.mountTtc ?? null,
    totalTtc: o.totalTtc ?? null,
  };
}

export function euroFr(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v.toFixed(2).replace(".", ",")} €`;
}

export const UNIT_HT_LABEL = "Prix de vente unitaire HT / pneu";

export type OfferDiscount = {
  /** Remise en %, arrondie à 1 décimale, toujours > 0. */
  pct: number;
  label: string;
  /** Tarif de référence d'UN pneu, TTC, hors montage. */
  referenceTtc: number;
  source: string;
};

const cents = (n: number) => Math.round(n * 100) / 100;

/** Prix de vente d'UN pneu TTC, hors montage (affichage : HT du moteur × 1,20). */
export function unitSellTtc(o: SevenOffer): number | null {
  const unit = offerPriceLines(o).unitSellHt;
  return unit == null ? null : cents(unit * 1.2);
}

/**
 * Remise affichée au client : écart entre le tarif de référence enregistré avec l'offre et le prix de vente DDA,
 * même base (HT, un pneu, hors montage). Rien si la référence manque, n'a pas de source ou n'est pas supérieure.
 */
export function offerDiscount(o: SevenOffer): OfferDiscount | null {
  if (!o.available) return null;
  const ref = Number(o.referenceUnitHt);
  const sell = offerPriceLines(o).unitSellHt;
  const source = (o.referenceSource ?? "").trim();
  if (o.referenceUnitHt == null || !Number.isFinite(ref) || ref <= 0 || sell == null || sell <= 0 || !source) return null;
  const pct = Math.round(((ref - sell) / ref) * 1000) / 10;
  if (!(pct > 0)) return null;
  return { pct, label: `Remise de ${pct.toFixed(1).replace(".", ",")} %`, referenceTtc: cents(ref * 1.2), source };
}

/** Mention client : périmètre de la remise et origine des tarifs de référence des offres remisées affichées. */
export function discountNote(visible: SevenOffer[]): string | null {
  const sources = [...new Set(visible.map((o) => offerDiscount(o)?.source).filter((x): x is string => !!x))];
  if (!sources.length) return null;
  return `Remise calculée sur le pneu seul, hors montage. Tarif de référence : ${sources.join(" ; ")}.`;
}
