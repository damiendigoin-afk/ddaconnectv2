/**
 * Lecture d'affichage d'une offre pneus déjà chiffrée par priceTireLine.
 * Aucun recalcul métier : le prix de VENTE unitaire HT est celui du moteur
 * (base HT + marge, arrondi au centime), jamais le prix d'achat. La pose
 * n'y est jamais incluse.
 */
import { LEGACY_CP_REFERENCE_SOURCE } from "@/lib/tire-reference";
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

export const REFERENCE_UNAVAILABLE_LABEL = "Remise non calculable : tarif de référence indisponible";

/**
 * Tarif de référence enregistré avec l'offre. L'ancienne valeur « prix public CentralePneus » était le prix
 * d'achat : elle n'est jamais présentée comme tarif de référence (archives non modifiées).
 */
function savedReference(o: SevenOffer): { ref: number; source: string } | null {
  const ref = Number(o.referenceUnitHt);
  const source = (o.referenceSource ?? "").trim();
  if (o.referenceUnitHt == null || !Number.isFinite(ref) || ref <= 0 || !source || source === LEGACY_CP_REFERENCE_SOURCE) return null;
  return { ref, source };
}

export type OfferDiscountStatus =
  | ({ kind: "discount" } & OfferDiscount)
  | { kind: "none"; label: string; referenceTtc: number; source: string }
  | { kind: "unavailable"; label: string };

/**
 * État de remise d'une offre vendable, calculé à l'affichage sur les valeurs enregistrées (jamais de lecture
 * fournisseur) : (1 − vente HT / référence HT) × 100, un pneu, hors montage, 1 décimale.
 * Référence absente => « non calculable » ; vente ≥ référence => aucune remise annoncée.
 */
export function offerDiscountStatus(o: SevenOffer): OfferDiscountStatus | null {
  if (!o.available) return null;
  const sell = offerPriceLines(o).unitSellHt;
  if (sell == null || sell <= 0) return null;
  const saved = savedReference(o);
  if (!saved) return { kind: "unavailable", label: REFERENCE_UNAVAILABLE_LABEL };
  const pct = Math.round((1 - sell / saved.ref) * 1000) / 10;
  const referenceTtc = cents(saved.ref * 1.2);
  if (!(pct > 0)) return { kind: "none", label: "Sans remise sur le tarif de référence", referenceTtc, source: saved.source };
  return { kind: "discount", pct, label: `Remise de ${pct.toFixed(1).replace(".", ",")} %`, referenceTtc, source: saved.source };
}

/** Remise positive uniquement (badge). */
export function offerDiscount(o: SevenOffer): OfferDiscount | null {
  const s = offerDiscountStatus(o);
  return s?.kind === "discount" ? { pct: s.pct, label: s.label, referenceTtc: s.referenceTtc, source: s.source } : null;
}

/** Mention client : périmètre de la remise et origine des tarifs de référence imprimés. */
export function discountNote(visible: SevenOffer[]): string | null {
  const sources = [...new Set(visible.map((o) => { const s = offerDiscountStatus(o); return s && s.kind !== "unavailable" ? s.source : null; }).filter((x): x is string => !!x))];
  if (!sources.length) return null;
  return `Remise calculée sur le pneu seul, hors montage. Tarif de référence : ${sources.join(" ; ")}.`;
}
