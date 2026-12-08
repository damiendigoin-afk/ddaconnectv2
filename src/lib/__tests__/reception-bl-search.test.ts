import { describe, expect, it } from "vitest";
import { workshopDayBounds, formatWorkshopTime } from "@/lib/datetime";
import { filterOrdersByQuery } from "@/lib/order-search";
import { filterBySupplier } from "@/lib/shipment-rules";
import { isDeliveryNoteMail, isDocumentMail, isReceptionDocKind, operationalMails, supplierMailPrefilter } from "@/lib/supplier-mail-filter";
import { buildReceptionFeed, docMarker, docOrderLines, filterFeed, UNREAD_MAIL_SUPPLIER } from "@/lib/reception-feed";
import { supplierFilterOptions } from "@/lib/shipment-rules";

const sites = [{ id: "CAS", code: "castillon" }, { id: "LAL", code: "dda" }];
const bl = (over: Record<string, unknown> = {}) => ({
  sent_at: "2026-12-08T08:12:00Z", from_address: "bl@garagecastillon.fr", to_addresses: ["bl@garagecastillon.fr"], cc_addresses: [] as string[],
  subject: "Votre original Bon de Livraison", triage_status: "a_qualifier", site_id: null, category: "renault", files: ["APV_20261208_924213.pdf"], ...over,
});

describe("BL reçus par e-mail", () => {
  it("accepte un BL avec PJ classé « renault » (la catégorie n'est pas un critère)", () => {
    expect(isDocumentMail(bl())).toBe(true);
    expect(isDeliveryNoteMail(bl())).toBe(true);
    const pre = supplierMailPrefilter();
    expect(pre).toContain('to_addresses.cs.{"bl@garagecastillon.fr"}');
    expect(pre).toContain("subject.ilike.*livraison*");
  });
  it("ne mélange pas Castillon et Lalinde", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    const lal = bl({ from_address: "x@fournisseur.fr", to_addresses: ["magasin@dda-lalinde.fr"] });
    expect(operationalMails([bl(), lal], sites, "CAS", now).map((m) => m.effective_site_id)).toEqual(["CAS"]);
    expect(operationalMails([bl(), lal], sites, "LAL", now).map((m) => m.effective_site_id)).toEqual(["LAL"]);
  });
  it("facture ou avoir sans indice BL : document accepté, mais pas listé comme BL", () => {
    const facture = bl({ from_address: "vos.documents@groupecazes.fr", subject: "Votre original de Facture" });
    expect(isDocumentMail(facture)).toBe(true);
    expect(isDeliveryNoteMail(facture)).toBe(false);
    expect(isDeliveryNoteMail(bl({ subject: "Avoir n° 4411" }))).toBe(false);
    expect(isDeliveryNoteMail(bl({ subject: "Facture 123", files: ["BL_778.pdf"] }))).toBe(true);
    expect(isDeliveryNoteMail(bl({ files: ["image001.png"] }))).toBe(false);
  });
});

describe("jour atelier Europe/Paris", () => {
  it("hiver (UTC+1)", () => {
    expect(workshopDayBounds(new Date("2026-12-08T13:59:00Z"))).toEqual({ day: "2026-12-08", start: "2026-12-07T23:00:00.000Z", end: "2026-12-08T23:00:00.000Z" });
    expect(formatWorkshopTime("2026-12-08T08:12:00Z")).toBe("09:12");
  });
  it("été (UTC+2)", () => {
    expect(workshopDayBounds(new Date("2026-07-15T10:00:00Z"))).toEqual({ day: "2026-07-15", start: "2026-07-14T22:00:00.000Z", end: "2026-07-15T22:00:00.000Z" });
  });
  it("autour de minuit : 23:30 UTC en hiver est déjà le lendemain à Paris", () => {
    expect(workshopDayBounds(new Date("2026-12-08T23:30:00Z")).day).toBe("2026-12-09");
    expect(workshopDayBounds(new Date("2026-12-08T22:59:59Z")).day).toBe("2026-12-08");
    expect(workshopDayBounds(new Date("2026-07-15T22:00:00Z")).day).toBe("2026-07-16");
  });
  it("jours de changement d'heure : 23 h et 25 h", () => {
    const h = (d: string) => { const b = workshopDayBounds(new Date(d)); return (Date.parse(b.end) - Date.parse(b.start)) / 3600000; };
    expect(h("2026-03-29T12:00:00Z")).toBe(23);
    expect(h("2026-10-25T12:00:00Z")).toBe(25);
  });
});

describe("recherche dans les commandes en attente", () => {
  const orders = [
    { id: "a", supplier_id: "faurie", requested_or_number: "51803", supplier_order_ref: "48515423", comment: null, plate: "GM-634-SG", repair_orders: null, part_order_lines: [{ physical_reference: "147191485 R", designation: "Étrier de frein AVG" }] },
    { id: "b", supplier_id: "cazes", requested_or_number: null, supplier_order_ref: "C-7781", comment: "Repère DUPONT pare-brise", plate: null, repair_orders: { or_number: "50912" }, part_order_lines: [{ physical_reference: "8201-733.412", designation: "Filtre à huile" }, { physical_reference: "77 01 479 147", designation: "Étrier arrière" }] },
    { id: "c", supplier_id: "faurie", requested_or_number: null, supplier_order_ref: null, comment: null, plate: null, repair_orders: null, inbox_documents: { extracted: { customer_reference: "MARTIN 51900" } }, part_order_lines: [] },
  ];
  const ids = (q: string, sup = "") => filterOrdersByQuery(filterBySupplier(orders, sup), q).map((o) => o.id);
  it("requête vide : liste et ordre inchangés", () => {
    expect(filterOrdersByQuery(orders, "  ")).toBe(orders);
  });
  it("référence : espaces, séparateurs, casse et fragment", () => {
    expect(ids("147191485R")).toEqual(["a"]);
    expect(ids("147191485 r")).toEqual(["a"]);
    expect(ids("1914")).toEqual(["a"]);
    expect(ids("8201733412")).toEqual(["b"]);
    expect(ids("7701479")).toEqual(["b"]);
  });
  it("repère, OR, n° commande, immat, commentaire et repère du document", () => {
    expect(ids("51803")).toEqual(["a"]);
    expect(ids("50912")).toEqual(["b"]);
    expect(ids("48515423")).toEqual(["a"]);
    expect(ids("gm634sg")).toEqual(["a"]);
    expect(ids("dupont")).toEqual(["b"]);
    expect(ids("martin")).toEqual(["c"]);
  });
  it("désignation sans accent ; plusieurs mots = tous présents", () => {
    expect(ids("etrier")).toEqual(["a", "b"]);
    expect(ids("etrier arriere")).toEqual(["b"]);
    expect(ids("etrier 51803")).toEqual(["a"]);
    expect(ids("etrier introuvable")).toEqual([]);
  });
  it("se combine au filtre fournisseur (intersection)", () => {
    expect(ids("etrier", "faurie")).toEqual(["a"]);
    expect(ids("etrier", "cazes")).toEqual(["b"]);
    expect(ids("50912", "faurie")).toEqual([]);
  });
});

describe("file unique de réception : commandes + BL", () => {
  const orders = [
    { id: "old", created_at: "2026-11-20T09:00:00Z", supplier_id: "hub", suppliers: { name: "HUB PR BRIVE - GROUPE FAURIE" }, requested_or_number: "51000", supplier_order_ref: "47000001", comment: null, plate: null, part_order_lines: [{ physical_reference: "8200123456", designation: "Rotule" }] },
    { id: "o7", created_at: "2026-12-07T09:56:27Z", supplier_id: "hub", suppliers: { name: "HUB PR BRIVE - GROUPE FAURIE" }, requested_or_number: "51803", supplier_order_ref: "48515423", comment: null, plate: null, part_order_lines: [] },
  ];
  // Données réelles assainies du BL APV_20261208_924405 (lu « facture » alors que le mail est un BL).
  const bl = { id: "d1", file_name: "APV_20261208_924405.pdf", site_id: "CAS", received_at: "2026-12-08T13:47:03Z", from_mail: true,
    extracted: { doc_kind: "facture", supplier: "FAURIE AUTO BRIVE HUB", document_number: "924405", order_reference: "48567017", or_number: "51607", lines: [{ reference: "410608885R", label: "PLAQUETTE GARNIE FRN AV (A)", quantity: 1, unit_price: 57.78, discount_pct: null, amount: 57.78 }] } };
  const unknown = { id: "d2", file_name: "scan.pdf", site_id: "CAS", received_at: "2026-12-01T08:00:00Z", from_mail: false, extracted: { doc_kind: "bl", supplier: "Garage Dupont", lines: [] } };
  const mail = { attachmentId: "a9", filename: "APV_20261208_924500.pdf", sent_at: "2026-12-08T14:00:00Z", from: "jc.lareynie via Bon de Livraison Castillon", subject: "Votre original Bon de Livraison", site_id: "CAS", state: "queued" as const };
  const resolve = (d: { id: string }) => (d.id === "d1" ? { id: "hub", name: "HUB PR BRIVE - GROUPE FAURIE" } : null);
  const feed = buildReceptionFeed(orders, [bl, unknown], [mail], resolve);

  it("une seule liste, du plus récent au plus ancien, sans masquer les commandes anciennes", () => {
    expect(feed.map((i) => i.key)).toEqual(["m:a9", "d:d1", "o:o7", "d:d2", "o:old"]);
  });
  it("un seul menu fournisseur : le BL rejoint la fiche de ses commandes", () => {
    expect(supplierFilterOptions(feed)).toEqual([
      { id: UNREAD_MAIL_SUPPLIER.id, name: UNREAD_MAIL_SUPPLIER.name, count: 1 },
      { id: "doc:garage dupont", name: "Garage Dupont", count: 1 },
      { id: "hub", name: "HUB PR BRIVE - GROUPE FAURIE", count: 3 },
    ]);
    expect(filterBySupplier(feed, "hub").map((i) => i.key)).toEqual(["d:d1", "o:o7", "o:old"]);
  });
  it("la recherche retrouve le BL par ses vraies références, désignations et repères", () => {
    const keys = (q: string, sup = "") => filterFeed(filterBySupplier(feed, sup), q).map((i) => i.key);
    expect(keys("410608885 R")).toEqual(["d:d1"]);
    expect(keys("plaquette garnie")).toEqual(["d:d1"]);
    expect(keys("51607")).toEqual(["d:d1"]);
    expect(keys("924405")).toEqual(["d:d1"]);
    expect(keys("48567017", "hub")).toEqual(["d:d1"]);
    expect(keys("rotule", "hub")).toEqual(["o:old"]);
    expect(keys("410608885R", "doc:garage dupont")).toEqual([]);
    expect(keys("")).toHaveLength(5);
  });
  it("carte BL : repères et lignes du document, sans quantité reçue", () => {
    expect(docMarker(bl.extracted)).toBe("OR 51607 · BL 924405 · commande 48567017");
    expect(docOrderLines(bl.extracted)).toEqual([{ line_kind: "part", physical_reference: "410608885R", designation: "PLAQUETTE GARNIE FRN AV (A)", qty_ordered: 1, expected_unit_cost_ht: 57.78 }]);
  });
  it("document de la file : BL, type non lu, ou arrivé par un mail de BL ; pas une facture seule", () => {
    expect(isReceptionDocKind("bl")).toBe(true);
    expect(isReceptionDocKind(null)).toBe(true);
    expect(isReceptionDocKind("facture", "Votre original Bon de Livraison")).toBe(true);
    expect(isReceptionDocKind("facture", "Votre original de Facture")).toBe(false);
    expect(isReceptionDocKind("avoir")).toBe(false);
    expect(isReceptionDocKind("commande")).toBe(false);
  });
});
