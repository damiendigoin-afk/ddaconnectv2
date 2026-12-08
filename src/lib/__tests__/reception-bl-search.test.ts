import { describe, expect, it } from "vitest";
import { workshopDayBounds, formatWorkshopTime } from "@/lib/datetime";
import { filterOrdersByQuery } from "@/lib/order-search";
import { filterBySupplier } from "@/lib/shipment-rules";
import { isDeliveryNoteMail, isDocumentMail, operationalMails, supplierMailPrefilter } from "@/lib/supplier-mail-filter";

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
