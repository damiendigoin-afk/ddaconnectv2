/**
 * Maquette PDF devis pneus : on vérifie uniquement la PRÉSENTATION
 * (1 page A4, logo du projet embarqué, aucune donnée interne imprimée).
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { PDFDocument } from "pdf-lib";

import ddaRenaultLogo from "@/assets/dda-renault-logo.jpeg.asset.json";
import { buildTireQuotePdf, type TireQuotePdfHeader } from "@/lib/tire-quote-pdf";
import type { SevenOffer } from "@/lib/tires";

const header: TireQuotePdfHeader = {
  site: null,
  siteLabel: "D.D.A. Saint-Cyprien",
  createdAt: "2026-09-11T09:00:00.000Z",
  userName: "Damien",
  size: "205/55R16",
  quantity: 2,
  requestedBrand: null,
  customerName: "Client Test",
  plate: "AA-123-BB",
  vehicleLabel: "Renault Clio",
  loadIndex: "91",
  speedIndex: "V",
};

function offer(slot: string, over: Partial<SevenOffer> = {}): SevenOffer {
  const [tier, ...rest] = slot.split("_");
  return {
    slot,
    kind: "gamme",
    title: slot,
    tier: tier as SevenOffer["tier"],
    season: rest.join("_") as SevenOffer["season"],
    available: true,
    unavailableReason: "",
    brand: "Michelin",
    model: "Primacy 4+",
    size: "205/55R16",
    loadIndex: "91",
    speedIndex: "V",
    quantity: 2,
    unitSourceHt: 99.99,
    marginHt: 33.33,
    unitSellHt: 133.32,
    tiresHt: 266.64,
    tiresTtc: 319.97,
    mountLabel: "Montage",
    mountTtc: 40.8,
    totalHt: 300.64,
    totalVat: 60.13,
    totalTtc: 360.77,
    availability: null,
    compatibility: "compatible",
    compatibilityMessage: "Compatible",
    supplier: null,
    supplierRef: null,
    consultedAt: null,
    offerId: null,
    ...over,
  };
}

const six: SevenOffer[] = [
  // Entrée strictement moins chère que le milieu : visible au devis client.
  offer("entree_ete", { unitSellHt: 100, tiresHt: 200, tiresTtc: 240, totalHt: 234, totalVat: 46.8, totalTtc: 280.8 }),
  offer("entree_quatre_saisons", { available: false, unavailableReason: "Offre indisponible" }),
  offer("milieu_ete"),
  offer("milieu_quatre_saisons"),
  offer("haut_ete"),
  offer("haut_quatre_saisons"),
];

const seventh: SevenOffer = offer("identique", {
  kind: "identique",
  tier: null,
  season: null,
  title: "Marque demandée",
});

function mockLogoFetch() {
  const spy = vi.fn(async () => new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => vi.unstubAllGlobals());

async function pdfText(bytes: ArrayBuffer): Promise<string> {
  const realFetch = globalThis.fetch;
  vi.unstubAllGlobals();
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
  const page = await doc.getPage(1);
  const content = await page.getTextContent();
  vi.stubGlobal("fetch", realFetch);
  return content.items.map((i) => ("str" in i ? i.str : "")).join(" ");
}

describe("maquette PDF devis pneus", () => {
  it("génère un PDF A4 d'une seule page avec 6 offres", async () => {
    mockLogoFetch();
    const blob = await buildTireQuotePdf(header, six);
    expect(blob.type).toBe("application/pdf");
    const doc = await PDFDocument.load(await blob.arrayBuffer());
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPage(0).getSize();
    expect(Math.round(width)).toBe(595);
    expect(Math.round(height)).toBe(842);
  });

  it("reste sur une seule page A4 avec la 7e offre marque demandée", async () => {
    mockLogoFetch();
    const blob = await buildTireQuotePdf(
      { ...header, requestedBrand: "Michelin" },
      [seventh, ...six],
    );
    const doc = await PDFDocument.load(await blob.arrayBuffer());
    expect(doc.getPageCount()).toBe(1);
  });

  it("utilise le logo existant du projet", async () => {
    const spy = mockLogoFetch();
    await buildTireQuotePdf(header, six);
    expect(spy).toHaveBeenCalledWith(ddaRenaultLogo.url);
  });

  it("n'imprime ni prix d'achat ni marge, et affiche les gammes et le prix TTC", async () => {
    mockLogoFetch();
    const blob = await buildTireQuotePdf(header, six);
    const text = await pdfText(await blob.arrayBuffer());
    expect(text).not.toContain("99,99");
    expect(text).not.toContain("33,33");
    expect(text.toLowerCase()).not.toContain("marge");
    expect(text).toContain("DEVIS");
    expect(text).toContain("ENTR");
    expect(text).toContain("HAUT DE GAMME");
    expect(text).toContain("360,77");
  });

  it("affiche Indisponible pour une offre milieu/haut absente", async () => {
    mockLogoFetch();
    const withMissingHigh = six.map((o) => (o.slot === "haut_quatre_saisons" ? { ...o, available: false, unavailableReason: "Offre indisponible" } : o));
    const blob = await buildTireQuotePdf(header, withMissingHigh);
    const text = await pdfText(await blob.arrayBuffer());
    expect(text).toContain("Indisponible");
  });

  it("Faurie 205/55 R16 91V : entrées indisponibles => aucune bande ni carte entrée", async () => {
    mockLogoFetch();
    const noEntry = six.map((o) => (o.tier === "entree" ? { ...o, available: false, unavailableReason: "Offre indisponible" } : o));
    const text = await pdfText(await (await buildTireQuotePdf(header, noEntry)).arrayBuffer());
    expect(text).not.toContain("ENTR");
    expect(text).toContain("MILIEU DE GAMME");
    expect(text).toContain("HAUT DE GAMME");
  });

  it("entrée au même prix que le milieu : masquée ; entrée moins chère : visible", async () => {
    mockLogoFetch();
    const equal = six.map((o) => (o.slot === "entree_ete" ? offer("entree_ete") : o));
    const t1 = await pdfText(await (await buildTireQuotePdf(header, equal)).arrayBuffer());
    expect(t1).not.toContain("ENTR");
    mockLogoFetch();
    const t2 = await pdfText(await (await buildTireQuotePdf(header, six)).arrayBuffer());
    expect(t2).toContain("ENTR");
    expect(t2).toContain("280,80");
  });
});

describe("PDF client : aucune donnée fournisseur interne", () => {
  it("n'imprime ni fournisseur, ni lien fiche produit, ni prix d'achat", async () => {
    mockLogoFetch();
    const withLinks = six.map((o) => ({
      ...o,
      supplier: "centralepneus",
      supplierRef: "tyre1154310",
      productUrl: "https://www.centralepneus.fr/pneu-auto/hankook/kinergy/245-45-r20-103v-1154310",
    }));
    const blob = await buildTireQuotePdf(header, withLinks);
    const text = (await pdfText(await blob.arrayBuffer())).toLowerCase();
    expect(text).not.toContain("centralepneus");
    expect(text).not.toContain("fournisseur");
    expect(text).not.toContain("http");
    expect(text).not.toContain("99,99");
    // Pas de lien cliquable non plus.
    const raw = new TextDecoder("latin1").decode(await blob.arrayBuffer());
    expect(raw).not.toContain("/URI");
  });
});

describe("prix de vente unitaire HT par pneu", () => {
  it("imprime le PU vente HT, le montage et le total, jamais l'achat", async () => {
    mockLogoFetch();
    const text = await pdfText(await (await buildTireQuotePdf(header, six)).arrayBuffer());
    expect(text).toContain("Prix de vente unitaire HT / pneu : 133,32");
    expect(text).toContain("40,80");
    expect(text).toContain("360,77");
    expect(text).not.toContain("99,99");
    expect(text).not.toContain("33,33");
  });
});
