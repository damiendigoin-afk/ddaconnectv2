import { describe, expect, it } from "vitest";
import { isSplitRefHead, parseDiscountVatLines, parseItemLines, parseItemLinesTolerant, purchaseRules } from "@/lib/doc-rules";
import { normalizePurchaseExtract } from "@/lib/purchase-extract";
import { pickRecheck, readConfirmMessage } from "@/lib/purchase-validate";
import { invoiceLineNetUnit } from "@/lib/supplier-cost-rules";

/** Lignes synthétiques reprenant la mise en page réelle Faurie / Renault (BL 250464, commande 48515313). */
const BL = (ref: string, gross = "1378,79", ttc = "1141,64", pct = "31,00") => [
  "HUB PR BRIVE - GROUPE FAURIE",
  "BON DE LIVRAISON N° 250464 du 08/12/2026",
  "Repère : 51803",
  "Désignation Code Tps/Qté Prix tarif HT Remise Montant HT TVA Montant TTC",
  `POT CATALYTIQUE PRIMAIRE ${ref} 1 ${gross} ${pct} 951,37 20 ${ttc}`,
  "Total HT 951,37",
  "TVA 190,27",
  "Total TTC 1 141,64",
].join("\n");

describe("BL Faurie : colonnes tarif / remise / montant HT / TVA / TTC", () => {
  it("cas réel 208A09670R : référence complète, quantité 1, PA net 951,37", () => {
    const x = normalizePurchaseExtract(purchaseRules(BL("208A09670R")));
    const lines = x.lines ?? [];
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ reference: "208A09670R", label: "POT CATALYTIQUE PRIMAIRE", quantity: 1, unit_price: 951.37, amount: 951.37, gross_unit_price: 1378.79, discount_pct: 31, vat_pct: 20, amount_ttc: 1141.64 });
    expect(x.total_ht).toBe(951.37);
    expect(x.control_alerts).toBeUndefined();
  });
  it("référence imprimée en deux fragments et montants avec espace de milliers", () => {
    const [l] = parseDiscountVatLines(BL("208 A09670R", "1 378,79", "1 141,64", "31,00 %"));
    expect(l).toMatchObject({ reference: "208A09670R", label: "POT CATALYTIQUE PRIMAIRE", quantity: 1, unit_price: 951.37 });
  });
  it("remise sans « % » : le TTC n'est jamais pris pour le montant HT (BL 924405)", () => {
    const [l] = parseItemLines("PLAQUETTE GARNIE FRN AV (A) 410608885R 1 83,02 42,00 48,15 20 57,78");
    expect(l).toMatchObject({ reference: "410608885R", label: "PLAQUETTE GARNIE FRN AV (A)", quantity: 1, unit_price: 48.15, amount: 48.15 });
  });
  it("plusieurs lignes, quantité > 1, références numériques et à zéros initiaux", () => {
    const lines = parseItemLines([
      "FILTRE A HUILE 0986452041 4 12,50 20,00 40,00 20 48,00",
      "JOINT BOUCHON VIDANGE 110265505R 2 3,00 0,00 6,00 20 7,20",
      "DISQUE FREIN AV 7701207829 2 60,00 35,00 78,00 20 93,60",
    ].join("\n"));
    expect(lines.map((l) => [l.reference, l.quantity, l.unit_price, l.amount])).toEqual([
      ["0986452041", 4, 10, 40],
      ["110265505R", 2, 3, 6],
      ["7701207829", 2, 39, 78],
    ]);
  });
  it("une ligne dont l'arithmétique ne tient pas n'est pas retenue par ce lecteur", () => {
    expect(parseDiscountVatLines("PLAQUETTE 410608885R 1 83,02 42,00 57,78 20 57,78")).toEqual([]);
  });
});

describe("Commande Renault en tableau : « 208 A09670R … 1 951,37 € HT 951,37 € HT »", () => {
  const ORDER = [
    "Commande n° 48515313",
    "Repère : 51803",
    "208 A09670R POT CATALYTIQUE PRIMAIRE 1 951,37 € HT 951,37 € HT",
    "Total HT 951,37 €",
    "TVA 190,27 €",
    "Total TTC 1 141,64 €",
  ].join("\n");
  it("le bloc 208 reste dans la référence, quantité 1, PA 951,37", () => {
    const x = normalizePurchaseExtract(purchaseRules(ORDER));
    const lines = x.lines ?? [];
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ reference: "208A09670R", label: "POT CATALYTIQUE PRIMAIRE", quantity: 1, unit_price: 951.37, amount: 951.37 });
    expect(x.control_alerts).toBeUndefined();
  });
  it("même ligne sans colonne quantité ni « HT »", () => {
    const [l] = parseItemLines("208 A09670R POT CATALYTIQUE PRIMAIRE 951,37 951,37");
    expect(l).toMatchObject({ reference: "208A09670R", quantity: 1, unit_price: 951.37, amount: 951.37 });
  });
  it("une vraie quantité de tête reste une quantité", () => {
    const [l] = parseItemLines("208 A09670R RIVET PLASTIQUE 0,50 104,00");
    expect(l).toMatchObject({ reference: "A09670R", quantity: 208, unit_price: 0.5, amount: 104 });
    expect(parseItemLines("2 557119W SUPPORT PARE-CHOCS 500,00 1 000,00")[0]).toMatchObject({ reference: "557119W", quantity: 2, unit_price: 500, amount: 1000 });
  });
  it("un montant en milliers n'est pas découpé quand le total de ligne le confirme", () => {
    const [l] = parseItemLinesTolerant("8200123456 MOTEUR ECHANGE STANDARD 1 951,37 € HT 1 951,37 € HT");
    expect(l).toMatchObject({ reference: "8200123456", unit_price: 1951.37, amount: 1951.37 });
  });
  it("règle de recollage bornée", () => {
    expect(isSplitRefHead("208", "A09670R")).toBe(true);
    expect(isSplitRefHead("20", "A09670R")).toBe(false);
    expect(isSplitRefHead("208", "FILTRES")).toBe(false);
    expect(isSplitRefHead("208", "410608885R")).toBe(false);
  });
});

describe("Garde-fou : ligne manifestement incohérente signalée", () => {
  it("ancienne lecture 208 × 1951,37 pour 951,37 : alerte ciblée et ligne marquée", () => {
    const x = normalizePurchaseExtract({ doc_kind: "commande", supplier: "FAURIE", total_ht: 951.37, lines: [{ reference: "A09670R", label: "POT CATALYTIQUE PRIMAIRE", quantity: 208, unit_price: 1951.37, amount: 951.37 }] });
    expect(x.suspect_lines).toEqual([0]);
    expect(x.control_alerts?.[0]).toContain("quantité 208 × prix lu 1951,37 incompatible avec le montant 951,37");
    const again = normalizePurchaseExtract(x);
    expect(again.suspect_lines).toEqual([0]);
    expect(again.control_alerts).toEqual(x.control_alerts);
  });
  it("tarif brut puis net remisé : pas d'alerte", () => {
    const x = normalizePurchaseExtract({ total_ht: 96.3, lines: [{ reference: "410608885R", label: "PLAQUETTES", quantity: 2, unit_price: 83.02, amount: 96.3 }] });
    expect(x.control_alerts).toBeUndefined();
    expect((x.lines ?? [])[0]?.unit_price).toBe(48.15);
  });
  it("BL sans prix : jamais bloqué ni signalé", () => {
    const x = normalizePurchaseExtract({ doc_kind: "bl", lines: [{ reference: "208A09670R", label: "POT CATALYTIQUE PRIMAIRE", quantity: 1 }, { reference: "0986452041", label: "FILTRE", quantity: 4 }] });
    expect((x.lines ?? []).map((l) => [l.reference, l.quantity, l.unit_price])).toEqual([["208A09670R", 1, null], ["0986452041", 4, null]]);
    expect(x.control_alerts).toBeUndefined();
    expect(x.suspect_lines).toBeUndefined();
  });
});

describe("Autres points d'entrée : même règle", () => {
  it("blocs « Réf : » : référence en deux fragments recollée", () => {
    const [l] = parseItemLines(["Réf : 208 A09670R", "POT CATALYTIQUE PRIMAIRE", "Qté : 1", "Prix net HT : 951,37 €"].join("\n"));
    expect(l).toMatchObject({ reference: "208A09670R", label: "POT CATALYTIQUE PRIMAIRE", quantity: 1, unit_price: 951.37 });
  });
  it("une relecture portant une alerte de ligne n'efface jamais l'alerte initiale", () => {
    const bad = { total_ht: 951.37, lines: [{ reference: "A09670R", label: "POT", quantity: 208, unit_price: 1951.37, amount: 951.37 }] };
    const first = normalizePurchaseExtract(bad);
    const picked = pickRecheck(first, normalizePurchaseExtract({ ...first, ...bad, control_alerts: [] }));
    expect(picked.used).toBe(false);
    expect(picked.value.control_alerts?.length).toBe(1);
    const good = pickRecheck(first, normalizePurchaseExtract({ ...first, total_ht: 951.37, lines: [{ reference: "208A09670R", label: "POT", quantity: 1, unit_price: 951.37, amount: 951.37 }], control_alerts: [] }));
    expect(good.used).toBe(true);
    expect(normalizePurchaseExtract(good.value).control_alerts).toBeUndefined();
  });
  it("confirmation demandée seulement si une ligne est signalée", () => {
    expect(readConfirmMessage({})).toBeNull();
    expect(readConfirmMessage({ control_alerts: ["Total HT non lu alors que TVA / TTC sont présents"] })).toBeNull();
    expect(readConfirmMessage({ control_alerts: ["Ligne 1 (A09670R) : x"], suspect_lines: [0] })).toContain("Ligne 1 (A09670R)");
  });
  it("coût facture : la remise n'est jamais appliquée deux fois sur un PA déjà net", () => {
    expect(invoiceLineNetUnit({ quantity: 1, unit_price: 951.37, amount: 951.37, discount_pct: 31, gross_unit_price: 1378.79 })).toBeCloseTo(951.37, 2);
    expect(invoiceLineNetUnit({ quantity: 2, unit_price: 48.15, amount: 96.3, discount_pct: 42 })).toBeCloseTo(48.15, 2);
    expect(invoiceLineNetUnit({ quantity: 1, unit_price: 951.37, discount_pct: 31, gross_unit_price: 1378.79 })).toBeCloseTo(951.37, 2);
    expect(invoiceLineNetUnit({ quantity: 1, unit_price: 100, discount_pct: 10 })).toBeCloseTo(90, 2);
    expect(invoiceLineNetUnit({ quantity: 3 })).toBeNull();
  });
});
