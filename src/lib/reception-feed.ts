/** Pièces & achats — file unique de réception : commandes en attente + BL reçus (documents) + BL e-mail en cours de lecture. Pur. */
import { filterOrdersByQuery, type SearchableOrder } from "@/lib/order-search";
import type { PendingOrderLine } from "@/lib/receipt-lines";
import type { InvoiceExtract } from "@/lib/supplier-docs";

type Sup = { supplier_id: string | null; suppliers: { name: string } | null };
type Base = Sup & { key: string; at: string; search: SearchableOrder };
export type FeedDoc = { id: string; file_name: string; site_id: string | null; received_at: string; from_mail: boolean; extracted: InvoiceExtract };
export type FeedMail = { attachmentId: string; filename: string; sent_at: string; from: string | null; subject: string | null; site_id: string | null; state: "queued" | "reading" | "failed"; message?: string | undefined };
export type FeedItem<O, D extends FeedDoc = FeedDoc, M extends FeedMail = FeedMail> =
  | (Base & { kind: "order"; order: O })
  | (Base & { kind: "doc"; doc: D })
  | (Base & { kind: "mail"; mail: M });

/** Entrée du menu fournisseur pour les BL e-mail pas encore lus. */
export const UNREAD_MAIL_SUPPLIER = { id: "mail:unread", name: "BL e-mail en cours de lecture" };

const fold = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Lignes d'un BL au format des cartes commande (quantité du document, aucune réception). */
export function docOrderLines(x: InvoiceExtract): PendingOrderLine[] {
  return (x.lines ?? [])
    .filter((l) => (l.line_kind ?? "part") === "part")
    .map((l) => ({ line_kind: "part", physical_reference: l.reference, designation: l.label, qty_ordered: l.quantity, expected_unit_cost_ht: l.unit_price }));
}

/** Repères d'un BL, dans l'esprit de orderMarker : OR, immat, n° BL, n° commande. */
export function docMarker(x: InvoiceExtract): string {
  const parts: string[] = [];
  if (x.or_number?.trim()) parts.push(`OR ${x.or_number.trim()}`);
  if (x.plate?.trim()) parts.push(x.plate.trim());
  if (!parts.length) parts.push("sans repère");
  const bl = (x.delivery_note_number ?? x.document_number)?.trim();
  if (bl) parts.push(`BL ${bl}`);
  if (x.order_reference?.trim()) parts.push(`commande ${x.order_reference.trim()}`);
  return parts.join(" · ");
}

/** Champs réels du BL interrogés par la recherche commune (références, désignations, repères, numéros, fournisseur). */
export function docSearchable(d: FeedDoc, supplierName: string | null): SearchableOrder {
  const x = d.extracted;
  return {
    requested_or_number: [x.or_number, ...(x.or_numbers ?? [])].filter(Boolean).join(" ") || null,
    supplier_order_ref: [x.order_reference, x.document_number, x.delivery_note_number, x.invoice_number, ...(x.ref_candidates ?? [])].filter(Boolean).join(" ") || null,
    comment: [supplierName, x.supplier, d.file_name].filter(Boolean).join(" "),
    plate: x.plate ?? null,
    part_order_lines: (x.lines ?? []).map((l) => ({ physical_reference: l.reference, designation: l.label })),
  };
}

/** Fournisseur d'un BL pour le menu commun : fiche reconnue, sinon nom lu (clé propre au nom), sinon « à préciser ». */
export function docSupplier(x: InvoiceExtract, resolved: { id: string; name: string } | null): Sup {
  if (resolved) return { supplier_id: resolved.id, suppliers: { name: resolved.name } };
  const name = x.supplier?.trim();
  return name ? { supplier_id: `doc:${fold(name)}`, suppliers: { name } } : { supplier_id: null, suppliers: null };
}

type OrderIn = SearchableOrder & { id: string; created_at: string; supplier_id?: string | null; suppliers?: unknown };

/** Une seule liste, du plus récent au plus ancien, tous types confondus. */
export function buildReceptionFeed<O extends OrderIn, D extends FeedDoc, M extends FeedMail>(
  orders: O[],
  docs: D[],
  mails: M[],
  resolveSupplier: (d: D) => { id: string; name: string } | null,
): FeedItem<O, D, M>[] {
  const supName = (o: O) => (o.suppliers && typeof o.suppliers === "object" && !Array.isArray(o.suppliers) ? ((o.suppliers as { name?: string }).name ?? null) : null);
  const items: FeedItem<O, D, M>[] = [
    ...orders.map((o): FeedItem<O, D, M> => {
      const name = supName(o);
      return { kind: "order", key: `o:${o.id}`, at: o.created_at, order: o, supplier_id: o.supplier_id ?? null, suppliers: name ? { name } : null, search: o };
    }),
    ...docs.map((d): FeedItem<O, D, M> => {
      const sup = docSupplier(d.extracted, resolveSupplier(d));
      return { kind: "doc", key: `d:${d.id}`, at: d.received_at, doc: d, ...sup, search: docSearchable(d, sup.suppliers?.name ?? null) };
    }),
    ...mails.map((m): FeedItem<O, D, M> => ({
      kind: "mail", key: `m:${m.attachmentId}`, at: m.sent_at, mail: m, supplier_id: UNREAD_MAIL_SUPPLIER.id, suppliers: { name: UNREAD_MAIL_SUPPLIER.name },
      search: { comment: [m.from, m.subject, m.filename].filter(Boolean).join(" ") },
    })),
  ];
  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** Recherche libre commune (mêmes règles que les commandes), ordre conservé. */
export function filterFeed<T extends { key: string; search: SearchableOrder }>(items: T[], query: string): T[] {
  if (!query.trim()) return items;
  const keep = new Set(filterOrdersByQuery(items.map((i) => ({ ...i.search, feedKey: i.key })), query).map((s) => s.feedKey));
  return items.filter((i) => keep.has(i.key));
}
