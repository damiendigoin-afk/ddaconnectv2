/**
 * Maquette PDF devis pneus : on vérifie uniquement la PRÉSENTATION
 * (1 page A4, logo du projet embarqué, aucune donnée interne imprimée).
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { PDFDocument } from "pdf-lib";

import ddaRenaultLogo from "@/assets/dda-renault-logo.jpeg.asset.json";
import { buildTireQuotePdf, type TireQuotePdfHeader } from "@/lib/tire-quote-pdf";
import type { SevenOffer } from "@/lib/tires";
import { mkdirSync, writeFileSync } from "node:fs";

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
  const texts: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    texts.push(content.items.map((i) => ("str" in i ? i.str : "")).join(" "));
  }
  await doc.destroy();
  vi.stubGlobal("fetch", realFetch);
  return texts.join(" ");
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

  it("pagine avec la 7e offre marque demandée et conserve son texte", async () => {
    mockLogoFetch();
    const blob = await buildTireQuotePdf(
      { ...header, requestedBrand: "Michelin" },
      [seventh, ...six],
    );
    const doc = await PDFDocument.load(await blob.arrayBuffer());
    expect(doc.getPageCount()).toBe(2);
    expect(await pdfText(await blob.arrayBuffer())).toContain("MARQUE DEMAND");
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

  it("ordre client : Haut, Milieu puis Entrée de gamme, sans remise inventée", async () => {
    mockLogoFetch();
    const text = await pdfText(await (await buildTireQuotePdf(header, six)).arrayBuffer());
    const haut = text.indexOf("HAUT DE GAMME");
    const milieu = text.indexOf("MILIEU DE GAMME");
    const entree = text.indexOf("ENTR");
    expect(haut).toBeGreaterThanOrEqual(0);
    expect(haut).toBeLessThan(milieu);
    expect(milieu).toBeLessThan(entree);
    // Aucun tarif de référence dans ce devis : aucune remise ni tarif imprimé, seulement la mention honnête.
    expect(text.toLowerCase()).not.toContain("remise de");
    expect(text.toLowerCase()).not.toMatch(/tarif de référence\s+\d/);
    expect(text.toLowerCase()).toContain("remise non calculable : tarif de référence indisponible");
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

describe("désignation complète et référence Faurie sur les snapshots client", () => {
  const model = "225/45 R19 96W C A A 69 EAGLE F1 ASYMMETRIC 6 XL";
  const faurie = offer("haut_ete", { brand: "Goodyear", model, supplier: "faurie", supplierRef: "7711700302" });

  it("conserve le témoin complet et sa référence exacte, y compris un snapshot Top Prix archivé", async () => {
    mockLogoFetch();
    const saved: SevenOffer[] = JSON.parse(JSON.stringify([...six.filter((o) => o.slot !== "haut_ete"), faurie]));
    const blob = await buildTireQuotePdf(header, saved);
    const text = await pdfText(await blob.arrayBuffer());
    expect(text.replace(/\s+/g, " ")).toContain(model);
    expect(text).toContain("Réf. Renault : 7711700302");
    expect(text).not.toContain("Ouvrir Faurie");
    if (process.env["TIRE_QUOTE_CAPTURE"] === "1") {
      mkdirSync("/tmp/browser/tire-labels", { recursive: true });
      writeFileSync("/tmp/browser/tire-labels/witness.pdf", new Uint8Array(await blob.arrayBuffer()));
      writeFileSync("/tmp/browser/tire-labels/fixture.json", JSON.stringify({ header, offers: saved }));
    }
  });

  it("après rotation la référence suit l'offre courante, pas la précédente", async () => {
    mockLogoFetch();
    const text = await pdfText(await (await buildTireQuotePdf(header, [{ ...faurie, model: "VECTOR 4SEASONS GEN-2 XL", supplierRef: "7711644402" }])).arrayBuffer());
    expect(text).toContain("7711644402");
    expect(text).not.toContain("7711700302");
  });

  it("ne publie pas de référence pour un autre fournisseur ou une ancienne offre sans référence", async () => {
    mockLogoFetch();
    const text = await pdfText(await (await buildTireQuotePdf(header, [
      { ...faurie, supplier: "centralepneus", supplierRef: "OTHER-REF" },
      { ...faurie, slot: "haut_quatre_saisons", season: "quatre_saisons", supplierRef: null },
    ])).arrayBuffer());
    expect(text).not.toContain("Réf. Renault");
    expect(text).not.toContain("OTHER-REF");
  });

  it("pagine une désignation très longue sans perdre la fin ni la référence, y compris l'offre marque demandée", async () => {
    mockLogoFetch();
    const longModel = `${"EAGLE F1 ASYMMETRIC 6 XL ".repeat(180)}FIN-MODELE-XL`;
    const blob = await buildTireQuotePdf(header, [
      { ...faurie, model: longModel },
      { ...seventh, supplier: "faurie", supplierRef: "00012345", model: longModel },
    ]);
    expect((await PDFDocument.load(await blob.arrayBuffer())).getPageCount()).toBeGreaterThan(2);
    const text = (await pdfText(await blob.arrayBuffer())).replace(/\s+/g, " ");
    expect(text.match(/ASYMMETRIC/g)?.length).toBe(360);
    expect(text.match(/\bXL\b/g)?.length).toBe(362); // 360 suffixes + the two FIN-MODELE-XL sentinels
    expect(text.match(/FIN-MODELE-XL/g)?.length).toBe(2);
    expect(text).toContain("Réf. Renault : 00012345");
    if (process.env["TIRE_QUOTE_CAPTURE"] === "1") {
      writeFileSync("/tmp/browser/tire-labels/pagination.pdf", new Uint8Array(await blob.arrayBuffer()));
    }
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
