/** Lecture pure du tableau resultats.jsp de Faurie AutoConnect (colonnes data-colName). Aucune URL ni champ caché n'est lu, hors valeur du champ « Prix d'achat ». */
import type { FaurieArticle, FaurieArticleKind, FauriePrice } from "./faurie-recipe";
import { applyMargin } from "./tires";

const decode = (s: string) => s.replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const text = (cell: string) => decode(cell.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

/** Règle fournisseur confirmée : prix d'achat et catalogue Faurie toujours HT (pièces et pneus), sans conversion. */
export function faurieAmount(raw: string | null): FauriePrice | null {
  if (!raw) return null;
  const m = /\d[\d .\u202f]*(?:[.,]\d+)?/.exec(raw.replace(/\u00a0/g, " "));
  if (!m) return null;
  let v = m[0].replace(/[ \u202f]/g, "");
  v = v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : /\.\d{3}$/.test(v) && !/\.\d{1,2}$/.test(v) ? v.replace(/\./g, "") : v;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return null;
  return { amount: n, currency: /€|EUR/i.test(raw) ? "EUR" : null, taxBasis: "HT", source: "Faurie AutoConnect", promotion: null };
}

function cells(row: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of row.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/gi)) {
    const name = /data-colName\s*=\s*"([^"]*)"/i.exec(m[1] ?? "")?.[1];
    if (name !== undefined) out[decode(name).trim()] ??= m[2] ?? "";
  }
  return out;
}

export type FaurieResults = { count: number | null; articles: FaurieArticle[] };

export function parseFaurieResults(html: string): FaurieResults {
  const count = /(\d+)\s*<\/?[^>]*>?\s*r[ée]sultat\(s\)/i.exec(html)?.[1] ?? /(\d+)\s*r[ée]sultat\(s\)/i.exec(text(html))?.[1];
  const body = /<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i.exec(html)?.[1] ?? "";
  const articles: FaurieArticle[] = [];
  for (const r of body.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) ?? []) {
    const c = cells(r);
    const reference = text(c["Réf."] ?? "");
    if (!reference) continue;
    const purchaseCell = c["Prix d'achat"] ?? "";
    const purchaseRaw = text(purchaseCell) || (/<input\b[^>]*\svalue\s*=\s*"([^"]*)"/i.exec(purchaseCell)?.[1] ?? "");
    const dispo = text(c["Dispo."] ?? c["Dispo. "] ?? "");
    const q = /^\d+$/.test(dispo) ? Number(dispo) : null;
    const brandCell = c["Marque"] ?? "";
    const brand = (text(brandCell) || /<img\b[^>]*\b(?:title|alt)\s*=\s*"([^"]+)"/i.exec(brandCell)?.[1]?.trim()) || null;
    const [w, h, d] = [text(c["L(mm)"] ?? ""), text(c["H(%)"] ?? ""), text(c['D(")'] ?? "")];
    const load = text(c["Charge"] ?? ""), speed = text(c["Vitesse"] ?? "");
    const isTyre = Boolean(brand || w || load);
    articles.push({
      reference,
      designation: text(c["Désignation"] ?? "") || null,
      purchase: faurieAmount(purchaseRaw),
      catalogue: faurieAmount(text(c["Prix catalogue"] ?? "")),
      ddaSale: null,
      availability: { quantity: q, status: q === null ? (dispo || null) : q === 0 ? "En rupture" : "Disponible", leadTime: null, scope: null },
      tyre: isTyre ? { brand, model: null, dimension: w && h && d ? `${w}/${h} R${d}` : null, indices: load || speed ? `${load}${speed}` : null, season: text(c["Type"] ?? "") || null } : null,
    });
  }
  return { count: count ? Number(count) : null, articles };
}

/** Vente DDA : règle pneus existante (applyMargin sur le prix d'achat HT) ; aucune règle pour les pièces ; jamais le catalogue Faurie. */
export function faurieDdaSale(
  kind: FaurieArticleKind | null, purchase: FauriePrice | null,
  settings: { margin_pct: number | null; min_margin_ht: number | null } | null,
): FauriePrice | null {
  if (kind !== "pneu" || !settings || purchase?.amount == null || purchase.taxBasis !== "HT") return null;
  if (settings.margin_pct == null && settings.min_margin_ht == null) return null;
  const rule = { margin_pct: settings.margin_pct ?? 0, min_margin_ht: settings.min_margin_ht ?? 0 };
  return { amount: applyMargin(purchase.amount, rule).sellHt, currency: purchase.currency ?? "EUR", taxBasis: "HT",
    source: "Règle de marge pneus DDA appliquée au prix d'achat Faurie HT", promotion: null };
}
