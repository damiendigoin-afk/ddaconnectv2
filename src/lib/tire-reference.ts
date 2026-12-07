/**
 * Tarif de référence rattaché par EAN exact (devis pneus interne). Pur, sans réseau.
 * Une offre CentralePneus ne porte aucun tarif catalogue : sa référence ne peut venir que du tarif public
 * Districash de la ligne au MÊME EAN, lue dans la MÊME recherche du MÊME site. Jamais de rapprochement par
 * marque, dimension ou modèle voisin ; tarifs contradictoires = aucune référence.
 */
import { parseDistricashLabel, type DistricashRow } from "./districash";
import type { SevenOffer } from "./tires";

export const EAN_REFERENCE_SOURCE = "tarif public Districash";
/** Ancienne source enregistrée à tort comme référence (c'était le prix d'achat public) : jamais un tarif catalogue. */
export const LEGACY_CP_REFERENCE_SOURCE = "prix public CentralePneus";
const CP_HOST = "www.centralepneus.fr";
const CP_PATH = /^\/pneu-auto(?:\/[a-z0-9][a-z0-9-]*){2,4}-(\d{3,10})$/;

export function validEan13(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{13}$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(value[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10 === Number(value[12]);
}

/** Fiche produit CentralePneus exacte : https, hôte et chemin attendus, sans paramètre. Sinon null. */
export function centralePneusProduct(url: string | null | undefined): { url: string; id: string } | null {
  if (!url) return null;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" || u.host !== CP_HOST || u.search || u.hash || u.username || u.password) return null;
  const m = CP_PATH.exec(u.pathname);
  return m?.[1] ? { url: `https://${CP_HOST}${u.pathname}`, id: m[1] } : null;
}

/**
 * EAN lu sur la fiche : la fiche doit être celle de l'identifiant demandé (item_id structuré) et ne déclarer
 * qu'un seul gtin13 valide. Toute ambiguïté => null.
 */
export function eanFromProductPage(html: string, productId: string): string | null {
  if (!new RegExp(`"item_id"\\s*:\\s*"tyre${productId}"`).test(html)) return null;
  const found = new Set<string>();
  const re = /gtin13"[^>]*>\s*(\d{8,14})\s*</gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) if (m[1]) found.add(m[1]);
  if (found.size !== 1) return null;
  const ean = [...found][0];
  return validEan13(ean) ? ean : null;
}

export type EanReference = { ean: string; referenceHt: number; size: string | null; load: string | null; speed: string | null };

const cents = (n: number) => Math.round(n * 100) / 100;
const normSize = (s: string | null | undefined) => (s ?? "").toUpperCase().replace(/[^0-9R]/g, "").replace(/ZR/, "R");
const normLoad = (s: string | null | undefined) => (s ?? "").trim().split("/")[0] ?? "";
const normSpeed = (s: string | null | undefined) => (s ?? "").trim().toUpperCase().slice(0, 1);

/**
 * Tarifs publics HT des lignes Districash reçues, par EAN valide, quelle que soit la disponibilité : un tarif de
 * référence n'est pas une offre de stock. Ne change rien aux lignes proposables.
 */
export function districashEanReferences(rows: readonly DistricashRow[]): EanReference[] {
  const out: EanReference[] = [];
  for (const r of rows) {
    const ean = (r.ean ?? "").trim();
    const ref = Number(r.referenceHt);
    if (!validEan13(ean) || !Number.isFinite(ref) || ref <= 0) continue;
    out.push({ ean, referenceHt: cents(ref), ...parseDistricashLabel(r.label) });
  }
  return out;
}

export type ReferenceIndex = Map<string, EanReference | "conflict">;
/** Un EAN portant deux tarifs (ou deux dimensions) différents n'est jamais arbitré : conflit. */
export function buildReferenceIndex(refs: readonly EanReference[]): ReferenceIndex {
  const index: ReferenceIndex = new Map();
  for (const r of refs) {
    const seen = index.get(r.ean);
    if (seen === undefined) index.set(r.ean, r);
    else if (seen !== "conflict" && (seen.referenceHt !== r.referenceHt || normSize(seen.size) !== normSize(r.size))) index.set(r.ean, "conflict");
  }
  return index;
}

export type ReferenceContext = {
  /** False tant que la consultation Districash de la même recherche n'a pas rendu son verdict. */
  settled: boolean;
  index: ReferenceIndex;
  /** EAN lu par fiche (url normalisée) : absent = pas encore lu, "pending" = lecture en cours, null = illisible. */
  eans: ReadonlyMap<string, string | null | "pending">;
  canReadEans: boolean;
};

export const isCentralePneusOffer = (o: Pick<SevenOffer, "available" | "supplier">) => o.available && o.supplier === "centralepneus";

type Patch = Pick<SevenOffer, "ean" | "referenceUnitHt" | "referenceSource" | "referenceNote">;
const none = (referenceNote: string, ean: string | null = null): Patch => ({ ean, referenceUnitHt: null, referenceSource: null, referenceNote });

/** État de la référence d'UNE offre : `pending` tant qu'une lecture utile est attendue, sinon valeurs figées. */
export function resolveReference(o: SevenOffer, ctx: ReferenceContext): { state: "na" } | { state: "pending" } | { state: "done"; patch: Patch } {
  if (!isCentralePneusOffer(o)) return { state: "na" };
  if (!ctx.settled) return { state: "pending" };
  if (!ctx.index.size) return { state: "done", patch: none("aucun tarif Districash lu pour cette recherche") };
  const product = centralePneusProduct(o.productUrl);
  if (!product || !ctx.canReadEans) return { state: "done", patch: none("fiche produit non liée") };
  const ean = ctx.eans.get(product.url);
  if (ean === undefined || ean === "pending") return { state: "pending" };
  if (ean === null) return { state: "done", patch: none("EAN non lu sur la fiche") };
  const ref = ctx.index.get(ean);
  if (ref === undefined) return { state: "done", patch: none("EAN absent des tarifs Districash lus", ean) };
  if (ref === "conflict") return { state: "done", patch: none("tarifs Districash contradictoires pour cet EAN", ean) };
  const differs = (a: string, b: string) => Boolean(a && b && a !== b);
  if (differs(normSize(ref.size), normSize(o.size)) || differs(normLoad(ref.load), normLoad(o.loadIndex)) || differs(normSpeed(ref.speed), normSpeed(o.speedIndex)))
    return { state: "done", patch: none("article Districash différent pour cet EAN", ean) };
  return { state: "done", patch: { ean, referenceUnitHt: ref.referenceHt, referenceSource: EAN_REFERENCE_SOURCE, referenceNote: null } };
}

/** Applique la référence résolue ; renvoie le MÊME objet si rien ne change (aucune écriture inutile). */
export function attachReference(o: SevenOffer, ctx: ReferenceContext): SevenOffer {
  const r = resolveReference(o, ctx);
  if (r.state !== "done") return o;
  const p = r.patch;
  const same = (o.ean ?? null) === p.ean && (o.referenceUnitHt ?? null) === p.referenceUnitHt
    && (o.referenceSource ?? null) === p.referenceSource && (o.referenceNote ?? null) === p.referenceNote;
  return same ? o : { ...o, ...p };
}
