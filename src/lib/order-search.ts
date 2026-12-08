/** Pièces & achats — recherche libre pure dans les commandes en attente de réception (aucune requête). */

const fold = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const compact = (v: string) => v.replace(/[^a-z0-9]/g, "");
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(rec) : v ? [rec(v)] : []);

export type SearchableOrder = {
  requested_or_number?: string | null;
  supplier_order_ref?: string | null;
  comment?: string | null;
  plate?: string | null;
  repair_orders?: unknown;
  inbox_documents?: unknown;
  part_order_lines?: unknown;
};

/** Champs interrogeables d'une commande : repères, n° commande, commentaire, immat, repères du document source, lignes. */
export function orderSearchFields(o: SearchableOrder): string[] {
  const out: unknown[] = [o.requested_or_number, o.supplier_order_ref, o.comment, o.plate];
  for (const r of list(o.repair_orders)) out.push(r["or_number"]);
  for (const d of list(o.inbox_documents)) {
    const x = rec(d["extracted"]);
    out.push(x["customer_reference"], x["free_reference"], x["order_reference"], x["or_number"]);
  }
  for (const l of list(o.part_order_lines)) out.push(l["physical_reference"], l["designation"], l["requested_or_number"]);
  return out.filter((v): v is string | number => typeof v === "string" || typeof v === "number").map(fold).filter(Boolean);
}

/**
 * Filtre par recherche libre : casse, accents et séparateurs de référence ignorés (« 147191485 R » = « 147191485R ») ;
 * plusieurs mots = tous présents dans la commande. Requête vide = liste inchangée (ordre conservé).
 */
export function filterOrdersByQuery<T extends SearchableOrder>(orders: T[], query: string): T[] {
  const tokens = fold(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return orders;
  const whole = compact(fold(query));
  return orders.filter((o) => {
    const text = orderSearchFields(o);
    const comp = text.map(compact).filter(Boolean);
    if (whole && comp.some((c) => c.includes(whole))) return true;
    return tokens.every((t) => {
      const tc = compact(t);
      return text.some((f) => f.includes(t)) || (!!tc && comp.some((c) => c.includes(tc)));
    });
  });
}
