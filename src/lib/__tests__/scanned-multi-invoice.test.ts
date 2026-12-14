/**
 * Cas réel (14/12/2026) : PDF Canon de 3 pages, couche OCR dégradée, deux factures magasin VERROUIL (Hyundai) adressées
 * à Lalinde, lu « RENAULT BERGERAC - GROUPE FAURIE / BL 4202 » avec des lignes 24100, 24100BERCERAC…
 * Jeux d'essai : couche texte réelle du PDF (verrouil-4202-ocr-layer.txt) et lecture visuelle réelle du même PDF
 * avec les consignes corrigées (verrouil-4202-vision.json).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { detectMedia, isScanTagged, PDF_SCAN_TAG, runDocPipeline, stripScanTag, type PipelineDeps } from "../doc-pipeline";
import { detectSupplier, dropPendingSections, purchaseRules } from "../doc-rules";
import { isFullPageImageOps } from "../pdf-text";
import { normalizePurchaseExtract } from "../purchase-extract";
import { PURCHASE_DOC_PROMPT } from "../purchase-prompt";
import { multiDocReason, readConfirmMessage, reviewReasons, validatePurchase } from "../purchase-validate";
import { recipientSiteConflict, recipientSiteId } from "../recipient-site";

const fx = (n: string) => readFileSync(join(__dirname, "fixtures", n), "utf8");
const OCR_LAYER = fx("verrouil-4202-ocr-layer.txt");
const VISION = JSON.parse(fx("verrouil-4202-vision.json")) as Record<string, unknown>;

/** Profils réellement mémorisés en base pour l'agence Faurie de Bergerac (mots du destinataire compris). */
const FAURIE_HINTS = [
  { name: "RENAULT BERGERAC - GROUPE FAURIE", aliases: ["FAURIE AUTO BERGERAC"], header_tokens: ["commande", "date", "repere", "plaque", "immatriculation", "references", "stock", "entrepot", "central", "piece", "prix", "client", "livraison", "votre", "adresse", "cours", "faurie", "auto", "bergerac", "avenue", "marceau", "feyry", "atelier", "siret"] },
  { name: "FAURIE AUTO BERGERAC", header_tokens: ["faurie", "auto", "bergerac", "avenue", "marceau", "feyry", "atelier", "magasin", "siret", "magasinier", "mail", "livraison", "page1", "echeance", "commande", "adresse", "facturation", "damien", "digoin", "automobile", "eugene", "lalinde"] },
];
const SITES = [
  { id: "castillon", code: "castillon", name: "Castillon", legal_name: "Garage Castillon Veyssière", city: "St Cyprien", contact_email: "contact@garagecastillon.fr", email_from_name: "Damien Digoin Automobile" },
  { id: "dda", code: "dda", name: "Damien Digoin Automobile", legal_name: null, city: null, contact_email: "contact@dda-lalinde.fr", email_from_name: "Damien Digoin Automobile" },
];
const OPS = { save: 10, restore: 11, transform: 12, paintImageXObject: 85 };

describe("PDF scanné avec couche OCR : lecture visuelle d'abord", () => {
  it("page = image pleine page => scan ; logo ou image partielle => PDF natif", () => {
    const page = { width: 595, height: 842 };
    expect(isFullPageImageOps([10, 12, 85, 11], [null, [595, 0, 0, 842, 0, 0], ["img"], null], OPS, page)).toBe(true);
    expect(isFullPageImageOps([10, 12, 85, 11], [null, [120, 0, 0, 60, 30, 760], ["logo"], null], OPS, page)).toBe(false);
    // Transformations imbriquées (échelle puis image unitaire) et page pivotée.
    expect(isFullPageImageOps([12, 10, 12, 85, 11], [[0.36, 0, 0, 0.36, 0, 0], null, [1653, 0, 0, 2338, 0, 0], ["img"], null], OPS, page)).toBe(true);
    expect(isFullPageImageOps([12, 85], [[0, 842, -595, 0, 595, 0], ["img"]], OPS, page)).toBe(true);
    expect(isFullPageImageOps([], [], OPS, page)).toBe(false);
  });

  it("texte marqué « scan » => pdf_scan même avec beaucoup de texte ; sans marque => pdf_text", () => {
    const pdf = "data:application/pdf;base64,AAAA";
    expect(detectMedia(pdf, OCR_LAYER)).toBe("pdf_text");
    expect(detectMedia(pdf, `${PDF_SCAN_TAG}\n${OCR_LAYER}`)).toBe("pdf_scan");
    expect(isScanTagged(`${PDF_SCAN_TAG}\nabc`)).toBe(true);
    expect(stripScanTag(`${PDF_SCAN_TAG}\nabc`)).toBe("abc");
    expect(stripScanTag("abc")).toBe("abc");
  });

  it("scan : une seule passe vision, prioritaire ; le fournisseur ne vient jamais de la couche OCR", async () => {
    const d: PipelineDeps = { fallbackEnabled: vi.fn(async () => false), aiText: vi.fn(async () => null), aiVision: vi.fn(async () => VISION), logLocal: vi.fn(async () => {}) };
    const r = await runDocPipeline({ kind: "purchase", text: OCR_LAYER, hasImage: true, media: "pdf_scan", visionFirst: true, ctx: { suppliers: FAURIE_HINTS } }, d);
    expect(d.aiVision).toHaveBeenCalledTimes(1);
    expect(d.aiText).not.toHaveBeenCalled();
    expect(r.route).toBe("ai_vision_fallback");
    const x = normalizePurchaseExtract(r.fields);
    expect(x.supplier).toBe("VERROUIL");
    expect(x.lines).toHaveLength(15);
  });

  it("vision en échec sur le scan : lecture à vérifier, jamais présentée comme fiable", async () => {
    const d: PipelineDeps = { fallbackEnabled: vi.fn(async () => false), aiText: vi.fn(async () => null), aiVision: vi.fn(async () => null), logLocal: vi.fn(async () => {}) };
    const r = await runDocPipeline({ kind: "purchase", text: OCR_LAYER, hasImage: true, media: "pdf_scan", visionFirst: true, ctx: { suppliers: FAURIE_HINTS } }, d);
    expect(r.visionFailed).toBe(true);
    expect(r.fields["supplier"]).toBeUndefined();
    expect(reviewReasons(normalizePurchaseExtract(r.fields), { visionFailed: true }).length).toBeGreaterThan(0);
  });
});

describe("fournisseur : un profil appris ne se déclenche pas sur la ville ou le destinataire", () => {
  it("couche OCR VERROUIL (Bergerac, adressée à Lalinde) : jamais Faurie Bergerac", () => {
    expect(detectSupplier(OCR_LAYER, FAURIE_HINTS)).toBeNull();
    expect(String(purchaseRules(OCR_LAYER, { suppliers: FAURIE_HINTS })["supplier"] ?? "")).not.toMatch(/FAURIE/i);
  });
  it("vrai en-tête Faurie Bergerac : toujours reconnu, par son nom ou par sa structure", () => {
    const head = "FAURIE AUTO BERGERAC\n12 avenue Marceau Feyry\n24100 BERGERAC\nAtelier Magasin\nFACTURE N° 123456 du 02/12/2026";
    expect(detectSupplier(head, FAURIE_HINTS)).toBe("RENAULT BERGERAC - GROUPE FAURIE");
    expect(detectSupplier(head.replace("FAURIE AUTO BERGERAC", "FAURIE AUT0 8ERGERAC"), [FAURIE_HINTS[1]!])).toBe("FAURIE AUTO BERGERAC");
  });
});

describe("deux factures dans un même fichier (lecture visuelle réelle)", () => {
  const x = normalizePurchaseExtract(VISION);
  const lines = x.lines ?? [];
  const of = (n: string) => lines.filter((l) => l.source_document === n);

  it("émetteur, destinataire, repère client complet ; aucun OR inventé", () => {
    expect(x.supplier).toBe("VERROUIL");
    expect(x.supplier_info?.siret).toBe("39366535100028");
    expect(x.customer_or_site).toMatch(/24150 LALINDE/);
    expect(x.customer_reference).toBe("KMHB15126TW05");
    expect(x.or_number).toBeNull();
    expect(x.doc_kind).toBe("facture");
  });

  it("documents séparés par numéro et date ; pages 2 et 3 regroupées", () => {
    expect(x.documents).toEqual([
      { number: "4202136", date: "2026-11-10", doc_kind: "facture", line_count: 1, total_ht: 4.48, total_ttc: 5.38, ok: true },
      { number: "4202168", date: "2026-11-13", doc_kind: "facture", line_count: 14, total_ht: 3054.33, total_ttc: 3665.2, ok: true },
    ]);
    expect(x.document_number).toBe("4202136 + 4202168");
    // Jamais un seul n° de facture / BL pour deux documents.
    expect(x.invoice_number).toBeNull();
    expect(x.delivery_note_number).toBeNull();
  });

  it("facture 4202136 : seule ligne facturée, quantité 8, PU brut 0,66, remise 15 %, net 4,48, PA net 0,56", () => {
    expect(of("4202136")).toHaveLength(1);
    expect(of("4202136")[0]).toMatchObject({ reference: "1420608250B", quantity: 8, gross_unit_price: 0.66, discount_pct: 15, amount: 4.48, unit_price: 0.56 });
  });

  it("les 17 références en attente ne sont jamais des lignes de la facture 4202136", () => {
    expect(of("4202136").map((l) => l.reference)).toEqual(["1420608250B"]);
    expect(lines.some((l) => ["62405GX000", "863CCGX000", "86511GX000"].includes(l.reference ?? ""))).toBe(false);
  });

  it("facture 4202168 : 14 lignes, quantité 1, montants exacts, total 3 054,33 € HT", () => {
    const got = of("4202168");
    expect(got.map((l) => [l.reference, l.amount])).toEqual([
      ["29110GX000", 58.02], ["64160GX000", 188.75], ["86350GX000", 700.26], ["863CAGX000", 6.75], ["863CBGX000", 38.14], ["86512GX000CA", 52.85], ["86521GX000", 32.46],
      ["86531GX000CA", 45.02], ["86552GX000", 25.2], ["86577GX000", 359.31], ["86591GX000CA", 20.12], ["86990GX000", 301.76], ["92102GX000", 511.38], ["92209GX000", 714.31],
    ]);
    expect(got.every((l) => l.quantity === 1 && l.unit_price === l.amount)).toBe(true);
    expect(Math.round(got.reduce((s, l) => s + (l.amount ?? 0), 0) * 100) / 100).toBe(3054.33);
    expect(got.find((l) => l.reference === "64160GX000")?.label).toBe("ELEMENT-SUPPORT RADIATEUR-INFE");
  });

  it("toujours en revue, sans alerte chiffrée ; second passage identique", () => {
    expect(x.requires_review).toBe(true);
    expect(x.review_reasons?.[0]).toMatch(/2 documents distincts : facture 4202136 du 10\/11\/2026 \(1 ligne, 4,48 € HT\) ; facture 4202168 du 13\/11\/2026 \(14 lignes, 3054,33 € HT\)/);
    expect(x.control_alerts).toBeUndefined();
    expect(x.suspect_lines).toBeUndefined();
    expect(reviewReasons(x, { visionFailed: false })).toEqual(x.review_reasons);
    // Avant toute réception ou commande : question ciblée, même sans écart chiffré.
    expect(readConfirmMessage(x)).toMatch(/2 documents distincts/);
    expect(readConfirmMessage({ review_reasons: ["Garage à vérifier : le destinataire imprimé…"] })).toMatch(/Garage à vérifier/);
    expect(readConfirmMessage({ review_reasons: ["Date du document non lue"] })).toBeNull();
    expect(JSON.stringify(normalizePurchaseExtract(x))).toBe(JSON.stringify(x));
  });

  it("un document dont les lignes ne font pas son total est signalé séparément", () => {
    const bad = structuredClone(VISION) as { documents: { total_ht: number }[] };
    bad.documents[1]!.total_ht = 3154.33;
    const y = normalizePurchaseExtract(bad);
    expect(y.documents?.map((d) => d.ok)).toEqual([true, false]);
    expect(y.control_alerts?.join(" ")).toMatch(/Facture 4202168 — Somme des lignes 3054,33 € ≠ total HT 3154,33 €/);
    expect(y.suspect_lines).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(readConfirmMessage(y)).toMatch(/Lecture du document à vérifier/);
  });

  it("pages d'un même numéro = un seul document, sans mise en revue", () => {
    const one = { supplier: "AD BERGERAC", doc_kind: "bl", documents: [
      { doc_kind: "bl", document_number: "BL778", document_date: "2026-12-01", pages: [1], lines: [{ reference: "A1", label: "FILTRE", quantity: 1, amount: 10 }] },
      { doc_kind: "bl", document_number: "BL 778", pages: [2], lines: [{ reference: "B2", label: "DISQUE", quantity: 2, amount: 40 }], total_ht: 50 },
    ] };
    const y = normalizePurchaseExtract(one);
    expect(y.documents).toBeUndefined();
    expect(y.requires_review).toBeUndefined();
    expect(y.delivery_note_number).toBe("BL778");
    expect(y.lines).toHaveLength(2);
    expect(y.total_ht).toBe(50);
    expect(multiDocReason([])).toBeNull();
  });
});

describe("colonnes : code TVA, remise, articles en attente, repère", () => {
  it("code TVA 3 lu comme quantité : la ligne est signalée, jamais validée", () => {
    const c = validatePurchase({ lines: [{ reference: "29110GX000", quantity: 3, gross_unit_price: 82.89, discount_pct: 30, amount: 58.02, unit_price: 19.34 }], total_ht: 58.02 });
    expect(c.ok).toBe(false);
    expect(c.suspectLines).toEqual([0]);
  });
  it("remise lue comme prix d'achat : incohérence signalée", () => {
    const y = normalizePurchaseExtract({ supplier: "X", lines: [{ reference: "86521GX000", label: "AMORTISSEUR", quantity: 1, unit_price: 30, amount: 32.46 }], total_ht: 32.46 });
    expect(y.control_alerts?.length).toBeGreaterThan(0);
    expect(y.suspect_lines).toEqual([0]);
  });
  it("article marqué « en attente » ou listé en attente sans prix : retiré ; le même code facturé reste", () => {
    const y = normalizePurchaseExtract({ supplier: "X", pending_refs: ["62405GX000", "29110GX000"], lines: [
      { reference: "1420608250B", label: "CLIP", quantity: 8, amount: 4.48 },
      { reference: "62405GX000", label: "TRAVERSE COMPLETE" },
      { reference: "86511GX000", label: "ENSEMBLE SORTIE", line_kind: "pending" },
      { reference: "29110GX000", label: "PANNEAU", quantity: 1, amount: 58.02 },
    ], total_ht: 62.5 });
    expect(y.lines?.map((l) => l.reference)).toEqual(["1420608250B", "29110GX000"]);
    expect(y.pending_refs).toEqual(["62405GX000", "29110GX000"]);
  });
  it("texte natif : section « Références en attente » retirée jusqu'aux totaux", () => {
    const t = "Référence Libellé Qté\nHYU 1420608250B CLIP 8 0,66 4,48\nRéférences en Attente\n29110GX000 PANNEAU\n62405GX000 TRAVERSE\nTotal H.T 4,48";
    expect(dropPendingSections(t)).toBe("Référence Libellé Qté\nHYU 1420608250B CLIP 8 0,66 4,48\nTotal H.T 4,48");
    const untouched = "Réf Désignation Qté Reliquat PU\nA1 FILTRE 2 0 10,00\nTotal HT 20,00";
    expect(dropPendingSections(untouched)).toBe(untouched);
  });
  it("repère alphanumérique gardé entier ; repère numérique = toujours le dossier", () => {
    expect(normalizePurchaseExtract({ supplier: "X", customer_reference: "KMHB15126TW05" })).toMatchObject({ customer_reference: "KMHB15126TW05", or_number: null });
    expect(normalizePurchaseExtract({ supplier: "X", customer_reference: "51803" })).toMatchObject({ customer_reference: "51803", or_number: "51803" });
    expect(normalizePurchaseExtract({ supplier: "X", or_number: "OR 51803" }).or_number).toBe("51803");
  });
  it("les consignes de lecture portent les règles de colonnes et de documents multiples", () => {
    for (const k of ["Références en attente", "CODE TVA", "documents", "customer_reference", "pending_refs"]) expect(PURCHASE_DOC_PROMPT).toContain(k);
  });
});

describe("garage destinataire imprimé", () => {
  const printed = "S.A.S. DAMIEN DIGOIN AUTOMOBILES\nFR50\n27 AV Eugene Leroy\n24150 LALINDE";
  it("adresse de Lalinde sur un document classé à Castillon : signalé, jamais réaffecté", () => {
    expect(recipientSiteId(printed, SITES)).toBe("dda");
    expect(recipientSiteConflict(printed, "castillon", SITES)).toMatch(/Garage à vérifier .*« Damien Digoin Automobile ».*« Castillon »/);
    expect(recipientSiteConflict(printed, "dda", SITES)).toBeNull();
  });
  it("nom du gérant seul, destinataire inconnu ou ambigu : aucun signalement", () => {
    expect(recipientSiteId("DAMIEN DIGOIN AUTOMOBILE", SITES)).toBeNull();
    expect(recipientSiteConflict("DAMIEN DIGOIN AUTOMOBILE 24220 ST CYPRIEN", "castillon", SITES)).toBeNull();
    expect(recipientSiteConflict("GARAGE CASTILLON VEYSSIERE - LALINDE", "dda", SITES)).toBeNull();
    expect(recipientSiteConflict(null, "castillon", SITES)).toBeNull();
    expect(recipientSiteConflict(printed, null, SITES)).toBeNull();
  });
});

describe("autres formats : lecture inchangée", () => {
  it("BL Faurie à remise (document unique) : ni revue ni document multiple", () => {
    const y = normalizePurchaseExtract({ doc_kind: "bl", supplier: "FAURIE AUTO SARLAT", delivery_note_number: "250464", document_date: "2026-12-08", or_number: "51803", order_reference: "48515323",
      lines: [{ reference: "208A09670R", label: "POT CATALYTIQUE PRIMAIRE", quantity: 1, gross_unit_price: 1378.79, discount_pct: 31, amount: 951.37, vat_pct: 20, amount_ttc: 1141.64 }], total_ht: 951.37, vat_amount: 190.27, total_ttc: 1141.64 });
    expect(y).toMatchObject({ delivery_note_number: "250464", or_number: "51803", order_reference: "48515323", total_ht: 951.37 });
    expect(y.lines?.[0]).toMatchObject({ reference: "208A09670R", quantity: 1, unit_price: 951.37 });
    expect(y.requires_review).toBeUndefined();
    expect(y.documents).toBeUndefined();
    expect(y.control_alerts).toBeUndefined();
  });
  it("facture AD (PU net × quantité) et commande Autodoc (sans total) : inchangées", () => {
    const ad = normalizePurchaseExtract({ doc_kind: "facture", supplier: "AD BERGERAC", invoice_number: "FA2026-1187", document_date: "2026-12-03", plate: "HG-732-GH", plate_printed: true,
      lines: [{ reference: "DF4381", label: "DISQUE DE FREIN", quantity: 2, unit_price: 31.5, amount: 63 }, { reference: "GDB1330", label: "PLAQUETTES", quantity: 1, unit_price: 28.4, amount: 28.4 }], total_ht: 91.4, vat_amount: 18.28, total_ttc: 109.68 });
    expect(ad.lines?.map((l) => [l.reference, l.quantity, l.unit_price])).toEqual([["DF4381", 2, 31.5], ["GDB1330", 1, 28.4]]);
    expect(ad).toMatchObject({ invoice_number: "FA2026-1187", plate: "HG-732-GH", total_ht: 91.4 });
    expect(ad.control_alerts).toBeUndefined();
    const autodoc = normalizePurchaseExtract({ doc_kind: "commande", supplier: "AUTODOC", document_number: "DE123456789", lines: [{ reference: "0 986 494 104", label: "BOSCH Jeu de plaquettes", quantity: 1, unit_price: 24.99 }] });
    expect(autodoc.order_reference).toBe("DE123456789");
    expect(autodoc.lines).toHaveLength(1);
    expect(autodoc.requires_review).toBeUndefined();
  });
});
