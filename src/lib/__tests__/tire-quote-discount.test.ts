/** Remise client des devis pneus : tarif de référence lu avec l'offre, conservé jusqu'au document, jamais inventé. */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { districashRowsToOffers, parseDistricashSearch } from "@/lib/districash";
import { faurieTyreOffers, type FaurieTyreRes } from "@/lib/faurie-tyres";
import { discountNote, offerDiscount, unitSellTtc } from "@/lib/tire-quote-display";
import { buildTireQuotePdf, type TireQuotePdfHeader } from "@/lib/tire-quote-pdf";
import { runTopPrice } from "@/lib/tire-top-price-core";
import { adjustOfferMargin, type BrandTierRow, type SevenOffer, type TireOffer } from "@/lib/tires";

const brands = [
  { brand: "BFGOODRICH", tier: "milieu", active: true, is_default: true, sort_order: 1 },
  { brand: "KLEBER", tier: "milieu", active: true, is_default: false, sort_order: 2 },
] as unknown as BrandTierRow[];
const tierOf = (b: string) => (brands.find((x) => x.brand === b)?.tier as string) ?? null;
// Règle de marge existante : MAX(achat × 15 %, 10 €) => +10 € sur ces deux achats.
const settings = { margin_pct: 15, min_margin_ht: 10, tire_mount_price_ht: 0 } as never;

const row = (attrs: string) => `<tr class="ARTICLE ARTICLE_CONTENT" ${attrs} data-dispo-type="ag"><td>a</td><td>b</td></tr>`;
const html = [
  row('data-filtremarques="BFGOODRICH" data-filtrelibelle="BFGOODRICH ADVANTAGE 205/55 R16 91V" data-filtrecodearticle="B1" data-filtresous-familles-lib="TOURISME ETE" data-filtreprixvente="100.00" data-filtreprixclient="120.00" data-filtreprixachat="59.30"'),
  row('data-filtremarques="KLEBER" data-filtrelibelle="KLEBER QUADRAXER 3 205/55 R16 91V" data-filtrecodearticle="K1" data-filtresous-familles-lib="TOURISME 4 SAISONS" data-filtreprixvente="102.00" data-filtreprixclient="122.40" data-filtreprixachat="65.28"'),
].join("");
const districash = () => districashRowsToOffers(parseDistricashSearch(html), tierOf, "2026-12-07T10:00:00Z") as unknown as TireOffer[];

async function topPrice(offers: TireOffer[]) {
  return runTopPrice(
    { size: "205/55R16", load: "91", speed: "V", requestedBrand: null, quantity: 2, engine: { settings, catalog: [], packages: [], brands } } as never,
    {
      centraleAllBrands: async () => ({ ok: true, items: [], error: "", truncated: false, pagesRead: 1 }),
      centraleLegacy: async () => ({ ok: true, items: [], error: "" }),
      districash: null,
      faurie: async () => ({ ok: true, offers, warning: "" }),
    } as never,
  );
}

describe("tarif de référence lu chez le fournisseur", () => {
  it("Districash : data-filtreprixvente (HT) de la même ligne, pas le TTC client ni le taux fournisseur", () => {
    const offers = districash() as unknown as { supplier_ref: string; purchase_price_ht: number; reference_price_ht: number; reference_source: string }[];
    expect(offers.map((o) => [o.supplier_ref, o.purchase_price_ht, o.reference_price_ht])).toEqual([["B1", 59.3, 100], ["K1", 65.28, 102]]);
    expect(offers[0]?.reference_source).toBe("tarif de vente public Districash");
  });

  it("Faurie : catalogue HT de la même référence ; rien si le catalogue manque", () => {
    const art = (reference: string, catalogue: number | null) => ({
      reference, designation: "195/65 R15 95V CROSSCLIMATE 2 XL",
      purchase: { amount: 76.38, currency: "EUR", taxBasis: "HT", source: "Faurie AutoConnect", promotion: null },
      catalogue: catalogue === null ? null : { amount: catalogue, currency: "EUR", taxBasis: "HT", source: "Faurie AutoConnect", promotion: null },
      ddaSale: null, availability: { quantity: 194, status: null, leadTime: null, scope: null },
      tyre: { brand: "MICHELIN", model: null, dimension: "195/65 R15", indices: "95V", season: null },
    });
    const res = { ok: true, error: "", consultedAt: "2026-12-07T10:00:00Z", results: [{ articles: [art("7711647762", 114), art("7711000000", null)] }] } as unknown as FaurieTyreRes;
    const offers = faurieTyreOffers(res, 4, () => "haut").offers as unknown as { supplier_ref: string; reference_price_ht: number | null }[];
    expect(offers.map((o) => [o.supplier_ref, o.reference_price_ht])).toEqual([["7711647762", 114], ["7711000000", null]]);
  });
});

describe("remise affichée", () => {
  it("Top prix : la référence suit l'offre retenue ; BFGoodrich 30,7 %, Kleber 26,2 %, prix inchangés", async () => {
    const r = await topPrice(districash());
    const bf = r.grid.find((g) => g.slot === "milieu_ete")!;
    const kl = r.grid.find((g) => g.slot === "milieu_quatre_saisons")!;
    expect([bf.supplierRef, bf.unitSourceHt, bf.unitSellHt, bf.referenceUnitHt]).toEqual(["B1", 59.3, 69.3, 100]);
    expect([kl.supplierRef, kl.unitSourceHt, kl.unitSellHt, kl.referenceUnitHt]).toEqual(["K1", 65.28, 75.28, 102]);
    expect(offerDiscount(bf)).toEqual({ pct: 30.7, label: "Remise de 30,7 %", referenceTtc: 120, source: "tarif de vente public Districash" });
    expect(offerDiscount(kl)).toMatchObject({ pct: 26.2, label: "Remise de 26,2 %", referenceTtc: 122.4 });
    expect(unitSellTtc(bf)).toBe(83.16);
    expect(discountNote([bf, kl])).toBe("Remise calculée sur le pneu seul, hors montage. Tarif de référence : tarif de vente public Districash.");
  });

  it("levier de marge : référence conservée, remise recalculée sur le nouveau prix de vente, sans tarif du jour", async () => {
    const bf = (await topPrice(districash())).grid.find((g) => g.slot === "milieu_ete")!;
    const adjusted = adjustOfferMargin(bf, 50);
    expect(adjusted.referenceUnitHt).toBe(100);
    expect(adjusted.unitSellHt).toBeGreaterThan(69.3);
    expect(offerDiscount(adjusted)?.pct).toBe(Math.round((100 - adjusted.unitSellHt!) * 10) / 10);
  });

  it("aucun badge sans référence, sans source, sans écart positif ou pour une offre indisponible", async () => {
    const bf = (await topPrice(districash())).grid.find((g) => g.slot === "milieu_ete")!;
    const { referenceUnitHt: _r, referenceSource: _s, ...old } = bf; // ancien devis sauvegardé sans référence
    expect(offerDiscount(old as SevenOffer)).toBeNull();
    expect(offerDiscount({ ...bf, referenceSource: null })).toBeNull();
    expect(offerDiscount({ ...bf, referenceUnitHt: 69.3 })).toBeNull();
    expect(offerDiscount({ ...bf, referenceUnitHt: 60 })).toBeNull();
    expect(offerDiscount({ ...bf, available: false })).toBeNull();
    expect(discountNote([old as SevenOffer])).toBeNull();
  });

  it("CentralePneus (prix public = base de vente) et catalogue local : jamais de remise", async () => {
    const local = { id: "cat-1", tier: "milieu", season: "ete", brand: "KLEBER", model: "LOCAL", size: "205/55R16", purchase_price_ht: 60, price_kind: "purchase_ht", load_index: "91", speed_index: "V", availability: "Disponible", supplier_key: null, supplier_ref: "L1", active: true } as unknown as TireOffer;
    const pub = { ...local, id: "centralepneus:C1", season: "quatre_saisons", purchase_price_ht: 120, price_kind: "public_ttc", supplier_key: "centralepneus", supplier_ref: "C1" } as unknown as TireOffer;
    const r = await topPrice([local, pub]);
    const l = r.grid.find((g) => g.slot === "milieu_ete")!;
    const c = r.grid.find((g) => g.slot === "milieu_quatre_saisons")!;
    expect(l.referenceUnitHt).toBeNull();
    expect(c.referenceUnitHt).toBeNull(); // prix public = prix d'achat, jamais un tarif de référence
    expect(offerDiscount(l)).toBeNull();
    expect(offerDiscount(c)).toBeNull();
  });
});

describe("PDF client", () => {
  const header: TireQuotePdfHeader = {
    site: null, siteLabel: "D.D.A. Castels", createdAt: "2026-12-07T10:00:00.000Z", userName: "Damien", size: "205/55R16", quantity: 2,
    requestedBrand: null, customerName: "Client Test", plate: "AA-123-BB", vehicleLabel: "Renault Clio", loadIndex: "91", speedIndex: "V",
  };
  afterEach(() => vi.unstubAllGlobals());
  async function text(offers: SevenOffer[]) {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    const bytes = await (await buildTireQuotePdf(header, offers)).arrayBuffer();
    vi.unstubAllGlobals();
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
    const out: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) out.push((await (await doc.getPage(n)).getTextContent()).items.map((i) => ("str" in i ? i.str : "")).join(" "));
    const pages = doc.numPages;
    await doc.destroy();
    return { text: out.join(" ").replace(/\s+/g, " "), pages };
  }

  it("imprime badge, tarif de référence TTC, prix unitaires HT et TTC, total et mention de source", async () => {
    const grid = (await topPrice(districash())).grid;
    const { text: t, pages } = await text(grid);
    expect(pages).toBe(1);
    expect(t).toContain("Remise de 30,7 %");
    expect(t).toContain("Tarif de référence 120,00 € TTC / pneu");
    expect(t).toContain("Remise de 26,2 %");
    expect(t).toContain("Tarif de référence 122,40 € TTC / pneu");
    expect(t).toContain("Prix unitaire TTC / pneu : 83,16 €");
    expect(t).toContain("Prix de vente unitaire HT / pneu : 69,30 €");
    expect(t).toContain("166,32 €"); // total TTC 2 pneus, inchangé
    expect(t).toContain("Remise calculée sur le pneu seul, hors montage. Tarif de référence : tarif de vente public Districash.");
    expect(t).not.toContain("59,30");
    expect(t).not.toContain("65,28");
  });

  it("ancien devis sans référence : ni badge ni tarif inventé, seulement la mention « non calculable »", async () => {
    const grid = (await topPrice(districash())).grid.map(({ referenceUnitHt: _r, referenceSource: _s, ...o }) => o as SevenOffer);
    const { text: t } = await text(grid);
    expect(t).not.toContain("Remise de");
    expect(t).not.toContain("Tarif de référence");
    expect(t).toContain("Remise non calculable : tarif de référence indisponible");
    expect(t).toContain("Prix unitaire TTC / pneu : 83,16 €");
  });
});
