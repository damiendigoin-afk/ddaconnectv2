import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { askVision, parseJsonBlock } from "./ocr.server";
import { OR_SCAN_MODEL } from "./or-scan-model";
import { OR_SCAN_PROMPT } from "./or-scan-prompt";
import { learnSupplierProfile, readDocument } from "./doc-pipeline.server";
import { needsLinesRecheck, pickRecheck, reviewReasons, validatePurchase } from "./purchase-validate";
import { LINES_RECHECK_PROMPT, PURCHASE_DOC_PROMPT, PURCHASE_VISION_RULES } from "./purchase-prompt";
import { isScanTagged } from "./doc-pipeline";
import { isRenaultContext, plausibleMileage, repairOrderRules, restoreRenaultSuffix, sanitizeRepairOrder, type DocKind } from "./doc-rules";
import { findFrenchPlate } from "./plate";
import { ctProvenance, isPhotoDataUrl } from "./ct-ocr";
import { mergeIdentifierPass, needsIdentifierPass, normalizePurchaseExtract, parseIdentifierPass } from "./purchase-extract";

const fileInput = z.object({
  dataUrl: z.string().min(10),
  filename: z.string().optional(),
  /** Texte OCR local / natif PDF (première passe sans IA, calculée dans le navigateur). */
  text: z.string().max(40000).optional(),
});

/**
 * Pipeline commun : OCR/règles d'abord, IA texte puis vision en ultime recours.
 * Renvoie le même contrat que l'ancien askVision (contenu JSON) pour ne pas toucher aux écrans.
 */
async function viaPipeline(
  kind: DocKind,
  prompt: string,
  data: z.infer<typeof fileInput>,
  feature: string,
  visionExtra?: Record<string, unknown>,
  model?: string,
  forceVisionFirst?: boolean,
) {
  const r = await readDocument({ feature, kind, prompt, text: data.text, dataUrl: data.dataUrl, filename: data.filename, visionExtra, model, ...(forceVisionFirst !== undefined ? { forceVisionFirst } : {}) });
  const any = Object.values(r.fields).some((v) => v != null && v !== "" && !(Array.isArray(v) && !v.length) && !(typeof v === "object" && !Array.isArray(v) && !Object.keys(v as object).length));
  // Photo dont la vision a échoué : on continue quand même (relecture ciblée puis « Lecture à vérifier »).
  if (!any && !r.visionFailed) {
    return { ok: false as const, error: "Lecture automatique sans résultat : complétez les informations manuellement.", route: r.route, content: "", missing: r.missing };
  }
  return { ok: true as const, content: JSON.stringify(r.fields), route: r.route, error: "", missing: r.missing, aiCalls: r.aiCalls, visionFirst: !!r.visionFirst, visionFailed: !!r.visionFailed };
}

export const ocrRepairOrder = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => fileInput.parse(data))
  .handler(async ({ data }) => {
    const prompt = OR_SCAN_PROMPT;
    // Photo d'OR : la vision lit la mise en page réelle (zones client/véhicule/OR/travaux) en premier ;
    // un PDF à couche texte garde les règles WinMotor d'abord.
    const result = await viaPipeline("repair_order", prompt, data, "ocr_or", undefined, OR_SCAN_MODEL, isPhotoDataUrl(data.dataUrl));
    // Trace du parcours (journal privé OR) : texte local, règles seules, voie finale, appels IA. Aucun texte brut renvoyé.
    const localText = data.text ?? "";
    const rules = localText.trim() ? sanitizeRepairOrder(repairOrderRules(localText)).fields : {};
    delete (rules as Record<string, unknown>)["_suspect"];
    const trace = { local_text_len: localText.length, local_plate: findFrenchPlate(localText), rules_json: JSON.stringify(rules), route: result.route, missing: result.missing ?? [], ai_calls: result.ok ? result.aiCalls : null, vision_first: result.ok ? result.visionFirst : false };
    if (!result.ok) return { ok: false as const, error: result.error, json: "", trace };
    const parsed = parseJsonBlock(result.content);
    if (!parsed) return { ok: false as const, error: "Document illisible.", json: "", trace };
    return { ok: true as const, error: "", json: JSON.stringify(parsed), trace };
  });

export const ocrPlate = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => fileInput.parse(data))
  .handler(async ({ data }) => {
    const prompt = `Lis la plaque d'immatriculation visible sur cette photo.
Réponds STRICTEMENT en JSON : {"plate":"AB-123-CD","confidence":0.0}
Si aucune plaque lisible : {"plate":null,"confidence":0}`;
    const result = await viaPipeline("plate", prompt, data, "ocr_plaque");
    if (!result.ok) return { ok: false as const, error: result.error, plate: "" };
    const parsed = parseJsonBlock(result.content);
    const plate = typeof parsed?.["plate"] === "string" ? (parsed["plate"] as string) : "";
    if (!plate) return { ok: false as const, error: "Plaque non détectée.", plate: "" };
    return { ok: true as const, error: "", plate };
  });

export const ocrOdometer = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => fileInput.parse(data))
  .handler(async ({ data }) => {
    const prompt = `Lis le kilométrage total affiché sur ce compteur de véhicule (pas le trip / journalier).
Réponds STRICTEMENT en JSON : {"mileage":78452,"unit":"km"}
Si illisible : {"mileage":null,"unit":null}`;
    const result = await viaPipeline("odometer", prompt, data, "ocr_compteur");
    if (!result.ok) return { ok: false as const, error: result.error, mileage: 0 };
    const parsed = parseJsonBlock(result.content);
    const mileage = plausibleMileage(parsed?.["mileage"]) ?? 0;
    if (!mileage) return { ok: false as const, error: "Kilométrage non détecté.", mileage: 0 };
    return { ok: true as const, error: "", mileage };
  });

export const ocrTechnicalControl = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => fileInput.parse(data))
  .handler(async ({ data }) => {
    const prompt = `Lis la vignette ou le procès-verbal de contrôle technique français visible.
Réponds STRICTEMENT en JSON :
{"ct_due_date":null,"pollution_due_date":null,"vehicle_kind":"vp","confidence":0.0}
ct_due_date = prochaine échéance du contrôle technique au format YYYY-MM-DD.
pollution_due_date = prochaine échéance du contrôle complémentaire pollution, uniquement si elle est réellement indiquée.
vehicle_kind = "vu" pour un véhicule utilitaire soumis au contrôle complémentaire pollution, sinon "vp".
Ne confonds pas date du contrôle réalisé et date limite du prochain contrôle. Mets null si illisible. N'invente rien.`;
    // Photo : la vision lit l'image originale en premier ; le PDF à texte réel reste règles d'abord.
    const result = await viaPipeline("technical_control", prompt, data, "ocr_ct", undefined, undefined, isPhotoDataUrl(data.dataUrl));
    const parsed = result.ok ? parseJsonBlock(result.content) : null;
    const provenance = ctProvenance({ ok: result.ok, route: result.route, visionFirst: result.ok ? result.visionFirst : false, visionFailed: result.ok ? result.visionFailed : false, aiCalls: result.ok ? result.aiCalls : 0, parsed });
    // Journal technique sans donnée personnelle : voie, appels, présence d'une date.
    console.info("ocr_ct", provenance);
    if (!result.ok) return { ok: false as const, error: result.error, json: "", provenance };
    if (!parsed) return { ok: false as const, error: "Dates du contrôle technique illisibles.", json: "", provenance };
    return { ok: true as const, error: "", json: JSON.stringify(parsed), provenance };
  });
/** Lecture d'une carte grise française (certificat d'immatriculation). */
export const ocrRegistrationCard = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => fileInput.parse(data))
  .handler(async ({ data }) => {
    const prompt = `Tu lis un certificat d'immatriculation français (carte grise).
Réponds STRICTEMENT en JSON :
{"plate":null,"vin":null,"brand":null,"model":null,"version":null,"energy":null,
"first_registration":null,"owner_name":null,"color":null}
plate = champ A (format AB-123-CD), vin = champ E, brand = champ D.1, model = champ D.2 ou D.3,
first_registration = champ B au format ISO YYYY-MM-DD, energy = champ P.3, owner_name = champs C.1/C.4.1.
Mets null pour tout champ non lisible. N'invente rien.`;
    const result = await viaPipeline("registration", prompt, data, "ocr_carte_grise");
    if (!result.ok) return { ok: false as const, error: result.error, json: "" };
    const parsed = parseJsonBlock(result.content);
    if (!parsed) return { ok: false as const, error: "Carte grise illisible.", json: "" };
    return { ok: true as const, error: "", json: JSON.stringify(parsed) };
  });

/**
 * Lecture générique d'un document métier (plaque, carte grise, OR, avis de sinistre,
 * rapport d'expertise, constat, facture…) pour identifier un véhicule / client / dossier.
 */
export const ocrAnyDocument = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => fileInput.parse(data))
  .handler(async ({ data }) => {
    const prompt = `Tu analyses un document d'atelier automobile français (photo de plaque, carte grise,
ordre de réparation, avis de sinistre, rapport d'expertise, constat, devis, facture, BL, courrier…).
Extrais uniquement ce que tu lis réellement. Réponds STRICTEMENT en JSON :
{"doc_kind":null,"plate":null,"vin":null,"or_number":null,"claim_number":null,"mission_number":null,
"customer_name":null,"customer_phone":null,"customer_email":null,"brand":null,"model":null,
"first_registration":null,"mileage":null,"insurer":null,"expert":null,"amount_ht":null,"document_date":null,
"summary":null}
doc_kind parmi : plaque, carte_grise, or, avis_sinistre, rapport_expertise, constat, devis, facture, bl, courrier, autre.
plate au format AB-123-CD. Dates ISO YYYY-MM-DD. mileage entier. Mets null si absent. N'invente rien.`;
    const result = await viaPipeline("any_document", prompt, data, "ocr_document");
    if (!result.ok) return { ok: false as const, error: result.error, json: "" };
    const parsed = parseJsonBlock(result.content);
    if (!parsed) return { ok: false as const, error: "Document illisible.", json: "" };
    return { ok: true as const, error: "", json: JSON.stringify(parsed) };
  });

/**
 * Lecture d'un rapport Winmotor « Ratios de productivité et de rentabilité ».
 * La période est lue DANS le document (titre), jamais déduite du nom de fichier.
 */
export const ocrProductivityReport = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => fileInput.parse(data))
  .handler(async ({ data }) => {
    const prompt = `Tu analyses un rapport Winmotor français intitulé
"Ratios de productivité et de rentabilité entre le JJ/MM/AAAA au JJ/MM/AAAA".
Réponds STRICTEMENT en JSON :
{"site":null,"period_start":null,"period_end":null,
"rows":[{"name":"CORDONNIER JULIEN","hours_purchased":112,"hours_spent":112.50,"hours_billed":131.24,"productivity":1.17,"profitability":1.17}],
"totals":{"hours_purchased":null,"hours_spent":null,"hours_billed":null,"productivity":null,"profitability":null}}
Règles impératives :
- period_start et period_end au format ISO YYYY-MM-DD, lus dans le TITRE du document (source de vérité).
- site = raison sociale de l'établissement figurant sur le rapport.
- rows = une ligne par productif (salarié), dans l'ordre du document, en excluant la ligne de total.
- Les nombres utilisent la virgule décimale dans le document : convertis en point (112,50 -> 112.50).
- Une valeur absente, vide ou "-" doit valoir null, JAMAIS 0.
- N'invente aucun productif et ne recalcule aucun ratio : recopie les valeurs du rapport.`;
    const result = await viaPipeline("none", prompt, data, "ocr_productivite");
    if (!result.ok) return { ok: false as const, error: result.error, json: "" };
    const parsed = parseJsonBlock(result.content);
    if (!parsed) return { ok: false as const, error: "Rapport Winmotor illisible.", json: "" };
    return { ok: true as const, error: "", json: JSON.stringify(parsed) };
  });

/**
 * Lecture d'un ticket de testeur de batterie (Midtronics, Bosch, GYS…).
 * Aucune valeur n'est déduite : ce qui n'est pas lisible reste null.
 */
export const ocrBatteryTest = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => fileInput.parse(data))
  .handler(async ({ data }) => {
    const prompt = `Tu lis le ticket ou l'écran d'un testeur de batterie automobile.
Réponds STRICTEMENT en JSON :
{"verdict":"bonne|a_surveiller|a_remplacer|null","voltage":null,"cca_measured":null,"cca_rated":null,"soh_pct":null,"soc_pct":null}
verdict : "bonne" (GOOD / BON), "a_surveiller" (GOOD-RECHARGE / RECHARGE / MARGINAL), "a_remplacer" (REPLACE / BAD / REMPLACER).
Nombres uniquement, sans unité. Mets null pour toute valeur non lisible. N'invente rien.`;
    const result = await viaPipeline("battery", prompt, data, "ocr_batterie");
    if (!result.ok) return { ok: false as const, error: result.error, json: "" };
    const parsed = parseJsonBlock(result.content);
    if (!parsed) return { ok: false as const, error: "Ticket batterie illisible.", json: "" };
    return { ok: true as const, error: "", json: JSON.stringify(parsed) };
  });

/**
 * Lecture d'un bon de livraison ou d'une facture fournisseur (photo, scan ou PDF).
 * OCR tolérant : ce qui n'est pas lisible reste null, y compris les lignes.
 * Les annotations manuscrites sont capturées telles quelles, sans interprétation.
 */
export const ocrSupplierInvoice = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => fileInput.parse(data))
  .handler(async ({ data }) => {
    const prompt = `Tu lis un bon de livraison ou une facture d'un fournisseur de pièces automobiles (France).
Le document peut être une photo imparfaite, froissée, annotée à la main.
Réponds STRICTEMENT en JSON :
{"doc_kind":"bl|facture|null","supplier":null,"supplier_info":null,"invoice_number":null,"invoice_date":null,"delivery_note_number":null,
"customer_or_site":null,"order_reference":null,"plate":null,"currency":"EUR",
"lines":[{"reference":null,"label":null,"quantity":null,"unit_price":null,"discount_pct":null,"amount":null}],
"total_ht":null,"vat_amount":null,"total_ttc":null,"handwritten_notes":null}
Dates ISO YYYY-MM-DD. Nombres décimaux avec un point, sans symbole ni unité.
- supplier_info : coordonnées de l'ÉMETTEUR uniquement, telles qu'imprimées (en-tête/pied de page) : {"address","postal_code","city","phone","email","website","siret","vat_number"} ; champ absent = omis ; null si rien.
handwritten_notes : recopie littérale UNIQUEMENT du texte manuscrit réellement lisible (ex : "Pas BL retour / Frs à remb", "retour"). Jamais la description d'un symbole, d'une coche, d'un trait, d'une couleur, d'un cercle, d'un tampon ou d'une signature (ex interdit : "cochée au stylo noir") ; sinon null.
Mets null pour tout ce qui n'est pas lisible. N'invente aucune ligne, aucun montant.
${PURCHASE_VISION_RULES}`;
    const result = await viaPipeline("purchase", prompt, data, "supplier_invoice");
    if (result.ok && !isScanTagged(data.text)) void learnSupplierProfile((parseJsonBlock(result.content)?.["supplier"] as string) ?? null, data.text, result.route);
    if (!result.ok) return { ok: false as const, error: result.error, json: "" };
    const parsed = parseJsonBlock(result.content);
    if (!parsed) return { ok: false as const, error: "Document fournisseur illisible : saisissez les informations manuellement.", json: "" };
    // Fichier lu comme plusieurs documents : lignes regroupées par document et contrôlées séparément (contrat normalisé).
    if (Array.isArray(parsed["documents"])) return { ok: true as const, error: "", json: JSON.stringify(normalizePurchaseExtract(parsed)) };
    // Filière Renault/Faurie : « R » final de la référence déplacé en tête de désignation (même règle que les commandes et BL).
    if (Array.isArray(parsed["lines"]) && isRenaultContext(typeof parsed["supplier"] === "string" ? parsed["supplier"] : "")) {
      parsed["lines"] = (parsed["lines"] as unknown[]).map((l) => {
        if (!l || typeof l !== "object") return l;
        const o = l as Record<string, unknown>;
        if (typeof o["reference"] !== "string") return l;
        return { ...o, ...restoreRenaultSuffix({ reference: o["reference"], label: typeof o["label"] === "string" ? o["label"] : null }, true) };
      });
    }
    return { ok: true as const, error: "", json: JSON.stringify(parsed) };
  });

/**
 * Lecture générique d'un document d'achat pièces (bon de commande, confirmation, BL, facture,
 * capture d'écran de site fournisseur…). Aucun modèle par fournisseur : ce qui n'est pas lu reste null.
 */
/** Achat : `fallbackOcr` = secours OCR local après vision indisponible (aucune nouvelle vision, image non renvoyée). */
const purchaseInput = z
  .object({ dataUrl: z.string().min(10).optional(), filename: z.string().optional(), text: z.string().max(40000).optional(), fallbackOcr: z.boolean().optional() })
  .refine((d) => d.fallbackOcr || !!d.dataUrl, { message: "dataUrl requis" });

export const ocrPurchaseDocument = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => purchaseInput.parse(data))
  .handler(async ({ data: input }) => {
    // Secours OCR local : règles (et repli texte si autorisé) sur le texte seul, puis « Lecture à vérifier » obligatoire.
    if (input.fallbackOcr) {
      const r = await readDocument({ feature: "supplier_invoice_ocr_fallback", kind: "purchase", prompt: "Document d'achat : réponds en JSON (supplier, document_date, delivery_note_number, invoice_number, lines, total_ht, vat_amount, total_ttc).", text: input.text ?? "", dataUrl: null, filename: input.filename });
      const base = normalizePurchaseExtract(r.fields);
      const reasons = reviewReasons(base, { visionFailed: true });
      const norm = normalizePurchaseExtract({ ...base, requires_review: true, review_reasons: reasons, supplier_id: null, read_provenance: { source: "ocr_rules", vision_initial: "failed", recheck_used: false, fallback_rules_fields: Object.keys(r.fields), requires_review: true } });
      return { ok: true as const, error: "", json: JSON.stringify(norm) };
    }
    const data = { ...input, dataUrl: input.dataUrl! };
    const prompt = PURCHASE_DOC_PROMPT;
    // Lecture rapide : raisonnement minimal (la sortie était gonflée de 2 à 3,5k jetons de réflexion pour ~500 caractères utiles).
    const result = await viaPipeline("purchase", prompt, data, "supplier_invoice", {
      reasoning_effort: "low",
      max_tokens: 6000,
    });
    if (!result.ok) return { ok: false as const, error: result.error, json: "" };
    const parsed = parseJsonBlock(result.content);
    if (!parsed) return { ok: false as const, error: "Document illisible : complétez à la main.", json: "" };
    let norm = normalizePurchaseExtract(parsed);
    // Couche OCR d'un scan : jamais apprise comme en-tête de fournisseur (texte dégradé, destinataire compris).
    if (!isScanTagged(data.text)) void learnSupplierProfile(norm.supplier ?? null, data.text, result.route);
    // Passe ciblée vision uniquement si la voie vision a déjà été nécessaire (jamais « par confort »).
    // Vision d'abord : OR/immat déjà demandés dans la passe unique, pas de seconde vision systématique.
    if (result.route === "ai_vision_fallback" && !result.visionFirst && needsIdentifierPass(norm)) {
      // Second passage court et ciblé : uniquement les repères atelier souvent manqués (« Mes références »…).
      const second = await askVision(IDENT_PROMPT, data.dataUrl, data.filename, "supplier_invoice_ids", { reasoning_effort: "low", max_tokens: 400 });
      const p2 = second.ok ? parseJsonBlock(second.content) : null;
      if (p2) norm = mergeIdentifierPass(norm, parseIdentifierPass(p2));
    }
    // Relecture ciblée unique (lignes + totaux) : vision nulle, contrôles en échec, total HT absent ou lignes insuffisantes.
    let recheckUsed = false;
    // Plusieurs documents dans le fichier : chacun est déjà contrôlé séparément, une relecture « à plat » les mélangerait.
    const multi = (norm.documents?.length ?? 0) > 1;
    // PDF à couche texte lu par les règles : relecture visuelle ciblée seulement si la somme des lignes contredit le total HT
    // (lignes perdues ou colonnes décalées). Retenue uniquement si elle passe les contrôles ; soumise au réglage / budget IA.
    const rulesTotalMismatch = !result.visionFirst && result.route !== "ai_vision_fallback" && !multi && validatePurchase(norm).suspectFields.includes("total_ht");
    if (!multi && data.dataUrl && (rulesTotalMismatch || (result.visionFirst && needsLinesRecheck(norm, !!result.visionFailed)))) {
      const re = await askVision(LINES_RECHECK_PROMPT, data.dataUrl, data.filename, "supplier_invoice_recheck", { reasoning_effort: "low", max_tokens: 2500 });
      const p3 = re.ok ? parseJsonBlock(re.content) : null;
      const picked = pickRecheck(norm, p3 ? normalizePurchaseExtract({ ...norm, ...p3, control_alerts: [] }) : null);
      if (picked.used) {
        recheckUsed = true;
        norm = normalizePurchaseExtract(rulesTotalMismatch ? { ...picked.value, read_provenance: { source: "ocr_rules", recheck_used: true } } : picked.value);
      }
    }
    // Fail-closed sur photo : vision en échec ou contrôles toujours en échec => « Lecture à vérifier », sans rattachement auto.
    if (result.visionFirst) {
      const reasons = reviewReasons(norm, { visionFailed: !!result.visionFailed });
      const prov = norm.read_provenance ?? { source: result.visionFailed ? "ocr_rules" : "vision" };
      norm = normalizePurchaseExtract({
        ...norm,
        ...(reasons.length ? { requires_review: true, review_reasons: reasons, supplier_id: null } : {}),
        read_provenance: { ...prov, vision_initial: result.visionFailed ? "failed" : "ok", recheck_used: recheckUsed, fallback_rules_fields: prov.fallback_rules_fields ?? prov.completed ?? [], requires_review: reasons.length > 0 },
      });
      if (reasons.length) return { ok: true as const, error: "", json: JSON.stringify(norm) };
    }
    // Champs manquants appréciés sur la lecture normalisée (un document unique rendu dans « documents » y est remis à plat).
    const blankField = (k: string) => { const v = (norm as Record<string, unknown>)[k]; return v == null || v === "" || (Array.isArray(v) && !v.length); };
    const missing = result.missing.filter((k) => k.includes(".") || blankField(k));
    if (missing.length) {
      return { ok: false as const, error: `Lecture incomplète (${missing.join(", ")}).`, json: JSON.stringify(norm) };
    }
    return { ok: true as const, error: "", json: JSON.stringify(norm) };
  });

const IDENT_PROMPT = `Document d'achat de pièces automobiles (France). Lis UNIQUEMENT les identifiants atelier dans les zones
« Mes références », « Repère », « Repère commande », « Votre référence », « Réf client », « Véhicule », et les petites lignes
isolées proches des désignations d'articles. Réponds STRICTEMENT en JSON compact :
{"plate":null,"or_number":null,"order_reference":null,"evidence":null}
- plate : immatriculation française (ex. HG 732 GH, HG-732-GH, HG732GH) telle que lue ; jamais une dimension de pneu.
- or_number : numéro de dossier/OR atelier (chiffres) ; si le repère est une immatriculation, le mettre dans plate et or_number=null.
- order_reference : n° de commande fournisseur (« Commande n° »).
- evidence : le libellé et le texte lus, très court.
N'invente rien, null si absent.`;

/** Scan atelier : photo d'une plaque OU d'un OR papier — renvoie {or_number, plate}. */
export const ocrOrOrPlate = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => fileInput.parse(data))
  .handler(async ({ data }) => {
    const prompt = `Photo d'une plaque d'immatriculation OU d'un ordre de réparation (OR) papier d'un garage français.
Réponds STRICTEMENT en JSON compact : {"or_number":null,"plate":null}
- or_number : numéro d'OR / dossier imprimé (« OR n° », « Ordre de réparation », « Dossier »), chiffres uniquement ; null si c'est une simple plaque.
- plate : immatriculation lue (ex. AB-123-CD). N'invente rien, null si absent.`;
    const result = await viaPipeline("or_or_plate", prompt, data, "ocr_or_plaque");
    if (!result.ok) return { ok: false as const, error: result.error, or_number: null, plate: null };
    const p = parseIdentifierPass(parseJsonBlock(result.content));
    if (!p.or_number && !p.plate) return { ok: false as const, error: "Ni OR ni plaque détectés.", or_number: null, plate: null };
    return { ok: true as const, error: "", or_number: p.or_number, plate: p.plate };
  });
