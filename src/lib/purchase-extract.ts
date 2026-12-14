/**
 * Post-traitement générique d'un document d'achat lu par OCR (commande, BL, facture).
 * Aucune règle propre à un fournisseur : alias de libellés courants + cohérence des prix avec le total HT.
 */
import { findFrenchPlate } from "@/lib/plate";
import type { InvoiceExtract, InvoiceLine, SupplierInfo } from "@/lib/supplier-docs";
import { classifyLineKind, isDateLikeNumber, multiDocReason, validatePurchase, type DocSummary } from "@/lib/purchase-validate";
import { isRenaultContext, restoreRenaultSuffix } from "@/lib/doc-rules";

type Raw = Record<string, unknown> & Partial<Record<"doc_kind"|"document_number"|"document_date"|"delivery_note_number"|"invoice_number"|"invoice_date"|"plate"|"plate_printed"|"customer_or_site"|"total_ht"|"vat_amount"|"total_ttc"|"handwritten_notes"|"lines"|"quantity"|"qty"|"qte"|"qty_ordered"|"amount"|"net_amount"|"line_total_ht"|"montant_net"|"net_unit_price"|"unit_net_price"|"client_price"|"public_price"|"list_price"|"unit_price"|"price"|"expected_unit_cost_ht"|"discount_pct", unknown>>;

const str = (v: unknown): string | null => {
  if (v == null) return null;
  const s = String(v).trim();
  return s && s.toLowerCase() !== "null" ? s : null;
};

export const num = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = str(v);
  if (!s) return null;
  const n = Number(s.replace(/[€\s\u00a0]/g, "").replace(/HT|TTC/gi, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

const pick = (o: Raw, keys: string[]) => {
  for (const k of keys) {
    const v = str(o[k]);
    if (v) return v;
  }
  return null;
};

const rows = (o: Raw): Raw[] => {
  for (const key of ["lines", "items", "documentLines", "document_lines"]) {
    const value = o[key];
    if (Array.isArray(value) && value.length) return value.filter((line): line is Raw => !!line && typeof line === "object");
  }
  return [];
};

const digits = (v: string | null) => {
  const d = (v ?? "").replace(/\D/g, "");
  return d.length >= 3 ? d : null;
};

const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.02, Math.abs(b) * 0.005);

/**
 * PA unitaire attendu : le montant net de ligne (÷ quantité) prime sur un « prix client / public ».
 * Si la somme des montants nets est cohérente avec le total HT, elle fait foi.
 */
type NormLine = InvoiceLine & { source_document?: string | null; client_price?: number | null; isolated_number?: string | null; _info?: boolean; _alert?: string };
const fr = (n: number) => n.toFixed(2).replace(".", ",");

/**
 * Dossier atelier imprimé seul sous la désignation (BL Renault/Faurie…) : retenu seulement
 * si exactement 5 chiffres, une valeur unique sur tout le document, et distinct des
 * n° de document/BL/commande/facture et des références article.
 */
export function isolatedOrNumber(lines: NormLine[], exclude: (string | null | undefined)[]): string | null {
  const vals = new Set<string>();
  for (const l of lines) {
    const raw = (l.isolated_number ?? "").trim();
    if (!raw) continue;
    if (!/^\d{5}$/.test(raw.replace(/\s/g, ""))) return null;
    vals.add(raw.replace(/\s/g, ""));
  }
  if (vals.size !== 1) return null;
  const v = [...vals][0]!;
  const blocked = [...exclude, ...lines.map((l) => l.reference)].map((x) => (x ?? "").replace(/\D/g, ""));
  if (blocked.some((b) => b && (b === v || b.includes(v)))) return null;
  return v;
}

function normLine(l: Raw): NormLine {
  // Le pipeline peut déjà avoir converti une ligne au contrat du formulaire.
  // Accepter les deux contrats rend la normalisation idempotente et empêche une
  // seconde normalisation navigateur de remplacer trois lignes par trois lignes vides.
  const quantity = num(l.quantity ?? l.qty ?? l.qte ?? l["quantite"] ?? l.qty_ordered) ?? null;
  const amount = num(l.amount ?? l.net_amount ?? l.line_total_ht ?? l.montant_net ?? l.total_ht);
  const amountTtc = num(l["amount_ttc"] ?? l["line_total_ttc"]);
  const unitNet = num(l.net_unit_price ?? l.unit_net_price ?? l["net_unit_ht"]);
  const gross = num(l["gross_unit_price"] ?? l["gross_unit_ht"] ?? l["tarif_ht"]);
  const vatPct = num(l["vat_pct"]);
  const clientPrice = num(l.client_price ?? l.public_price ?? l.list_price);
  let unit = num(l.unit_price ?? l.price ?? l["prix_unitaire"] ?? l["pu"] ?? l.expected_unit_cost_ht);
  const q = quantity && quantity > 0 ? quantity : 1;
  // Prix lu × quantité sans rapport possible avec le montant de ligne (remise > 90 % ou montant supérieur
  // au prix lu) : le PA recalculé ci-dessous n'est pas fiable ; la ligne est signalée, jamais validée en silence.
  const implausible = unitNet == null && unit != null && unit > 0 && amount != null && amount > 0 && !close(unit * q, amount)
    && (amount < unit * q * 0.1 || amount > unit * q * 1.005);
  if (unitNet != null) unit = unitNet;
  else if (amount != null && (unit == null || !close(unit * q, amount))) unit = Math.round((amount / q) * 100) / 100;
  if (unit != null && clientPrice != null && close(unit, clientPrice) && amount != null && !close(clientPrice * q, amount)) {
    unit = Math.round((amount / q) * 100) / 100;
  }
  const variant = str(l["variant_code"] ?? l["variant"] ?? l["complement"]);
  const base = {
    reference: pick(l, ["reference", "physical_reference", "ref", "part_number", "reference_article", "code_article", "cod_article", "article_code", "code", "sku"]),
    label: pick(l, ["label", "designation", "description", "libelle", "name"]),
    quantity,
    unit_price: unit,
    discount_pct: num(l.discount_pct),
    amount,
    ...(gross != null ? { gross_unit_price: gross } : {}),
    ...(vatPct != null ? { vat_pct: vatPct } : {}),
    ...(amountTtc != null ? { amount_ttc: amountTtc } : {}),
    delay: pick(l, ["delay", "delivery", "delivery_info", "availability"]),
    isolated_number: str(l["isolated_number"]),
    client_price: clientPrice,
    ...(str(l["source_document"]) ? { source_document: str(l["source_document"]) } : {}),
    ...(implausible ? { _alert: `quantité ${q} × prix lu ${fr(num(l.unit_price ?? l.price ?? l["prix_unitaire"] ?? l["pu"] ?? l.expected_unit_cost_ht) ?? 0)} incompatible avec le montant ${fr(amount ?? 0)} : quantité, référence et prix à vérifier` } : {}),
  };
  const kind = classifyLineKind({ ...base, line_kind: str(l["line_kind"]) });
  return { ...base, line_kind: kind === "fee" ? "fee" : "part", ...(kind === "info" ? { _info: true } : {}), ...(variant ? { variant_code: variant } : {}) };
}

function supplierInfo(v: unknown): SupplierInfo | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Raw;
  const out: SupplierInfo = {};
  for (const k of ["address", "postal_code", "city", "phone", "email", "website", "siret", "vat_number"] as const) {
    const x = str(o[k]);
    if (x) out[k] = x;
  }
  return Object.keys(out).length ? out : null;
}


const refKey = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
/** Article d'une section « en attente / reliquat » : ni livré ni facturé, jamais une ligne du document. */
const PENDING_KIND = /^(pending|attente|en_attente|reliquat|backorder|non_livre)$/i;
function dropPending(lines: Raw[], pendingRefs: unknown): Raw[] {
  const pend = new Set((Array.isArray(pendingRefs) ? pendingRefs : []).map(refKey).filter(Boolean));
  return lines.filter((l) => {
    if (PENDING_KIND.test(str(l["line_kind"]) ?? "") || l["pending"] === true) return false;
    // Référence listée « en attente » et lue sans montant ni prix : c'est l'article en attente, pas une ligne facturée.
    const priced = num(l.amount ?? l.net_amount ?? l.line_total_ht ?? l.montant_net) != null || num(l.unit_price ?? l.price ?? l.net_unit_price) != null;
    return !(pend.size && !priced && pend.has(refKey(l["reference"] ?? l["ref"])));
  });
}
const keepLine = (l: NormLine) => (l.reference || l.label) && !(l as { _info?: boolean })._info;
const sumOrNull = (vals: (number | null)[]) => (vals.length && vals.every((v) => v != null) ? Math.round((vals as number[]).reduce((a, b) => a + b, 0) * 100) / 100 : null);
const KIND_LABEL: Record<string, string> = { facture: "Facture", bl: "BL", commande: "Commande" };

/**
 * Fichier contenant plusieurs documents (lecture `documents:[{…, lines}]`) : les pages portant le même numéro sont
 * regroupées, chaque document est contrôlé séparément (lignes ↔ son propre total HT), puis les lignes sont remises
 * au premier niveau avec leur document d'origine. Jamais de somme silencieuse de deux factures en une seule.
 * Idempotent : au second passage `documents` ne porte plus de lignes et est conservé tel quel.
 */
function flattenDocuments(o: Raw): { o: Raw; docs: DocSummary[]; alerts: string[]; suspect: number[] } {
  const arr = (Array.isArray(o["documents"]) ? o["documents"] : []).filter((d): d is Raw => !!d && typeof d === "object");
  if (!arr.some((d) => Array.isArray(d["lines"]))) {
    const docs = arr.map((d) => ({ number: str(d["number"]), date: str(d["date"]), doc_kind: str(d["doc_kind"]), line_count: num(d["line_count"]) ?? 0, total_ht: num(d["total_ht"]), total_ttc: num(d["total_ttc"]), ok: d["ok"] === true }));
    return { o: { ...o, lines: dropPending(rows(o), o["pending_refs"]) }, docs: docs.length > 1 ? docs : [], alerts: [], suspect: [] };
  }
  type G = { number: string | null; date: string | null; kind: string | null; lines: Raw[]; ht: number | null; vat: number | null; ttc: number | null };
  const groups: G[] = [];
  for (const d of arr) {
    const number = pick(d, ["document_number", "invoice_number", "delivery_note_number"]);
    const key = refKey(number);
    // Page sans numéro lisible : suite du document précédent.
    const g = (key ? groups.find((x) => refKey(x.number) === key) : groups[groups.length - 1]) ?? (groups[groups.push({ number, date: null, kind: null, lines: [], ht: null, vat: null, ttc: null }) - 1]!);
    g.date ??= pick(d, ["document_date", "invoice_date"]);
    g.kind ??= str(d.doc_kind);
    g.lines.push(...dropPending(rows(d), d["pending_refs"]));
    g.ht = num(d.total_ht) ?? g.ht;
    g.vat = num(d.vat_amount) ?? g.vat;
    g.ttc = num(d.total_ttc) ?? g.ttc;
  }
  // Champs d'en-tête portés par les documents (émetteur, destinataire, repère) : remontés s'ils manquent au premier niveau.
  const lifted: Raw = {};
  for (const k of ["supplier", "supplier_info", "customer_or_site", "customer_reference", "handwritten_notes", "order_reference", "or_number", "plate", "plate_printed"]) {
    if (o[k] == null || o[k] === "" || o[k] === false) { const v = arr.map((d) => d[k]).find((x) => x != null && x !== "" && x !== false); if (v !== undefined) lifted[k] = v; }
  }
  const { documents: _d, ...rest } = o;
  const top = rows(o);
  if (groups.length <= 1) {
    const g = groups[0];
    if (!g) return { o: rest, docs: [], alerts: [], suspect: [] };
    const k = g.kind ?? str(o.doc_kind);
    return { o: { ...rest, ...lifted, doc_kind: k, lines: top.length ? top : g.lines, document_number: str(o.document_number) ?? g.number, document_date: str(o.document_date) ?? g.date,
      ...(k === "facture" ? { invoice_number: str(o.invoice_number) ?? g.number } : {}), ...(k === "bl" ? { delivery_note_number: str(o.delivery_note_number) ?? g.number } : {}),
      total_ht: num(o.total_ht) ?? g.ht, vat_amount: num(o.vat_amount) ?? g.vat, total_ttc: num(o.total_ttc) ?? g.ttc }, docs: [], alerts: [], suspect: [] };
  }
  const docs: DocSummary[] = [];
  const alerts: string[] = [];
  const suspect: number[] = [];
  const lines: Raw[] = [];
  let offset = 0;
  groups.forEach((g, gi) => {
    const tag = g.number ?? `n° ${gi + 1}`;
    const kept = g.lines.map((l) => ({ raw: l, n: normLine(l) })).filter((x) => keepLine(x.n));
    const check = validatePurchase({ lines: kept.map((x) => x.n), total_ht: g.ht, vat_amount: g.vat, total_ttc: g.ttc });
    const name = `${KIND_LABEL[g.kind ?? ""] ?? "Document"} ${tag}`;
    alerts.push(...check.alerts.map((a) => `${name} — ${a}`));
    if (g.ht == null && kept.length) alerts.push(`${name} — total HT non lu`);
    suspect.push(...check.suspectLines.map((i) => i + offset));
    docs.push({ number: g.number, date: g.date, doc_kind: g.kind, line_count: kept.length, total_ht: g.ht, total_ttc: g.ttc, ok: check.ok && g.ht != null });
    lines.push(...kept.map((x) => ({ ...x.raw, source_document: tag })));
    offset += kept.length;
  });
  const kinds = [...new Set(groups.map((g) => g.kind).filter(Boolean))];
  return {
    o: { ...rest, ...lifted, doc_kind: kinds.length === 1 ? kinds[0] : str(o.doc_kind), lines, document_number: groups.map((g) => g.number).filter(Boolean).join(" + ") || null, document_date: groups.map((g) => g.date).find(Boolean) ?? null,
      invoice_number: null, invoice_date: null, delivery_note_number: null, total_ht: sumOrNull(groups.map((g) => g.ht)), vat_amount: sumOrNull(groups.map((g) => g.vat)), total_ttc: sumOrNull(groups.map((g) => g.ttc)) },
    docs, alerts, suspect,
  };
}

/** Code alphanumérique d'un seul tenant (« KMHB15126TW05 ») : repère client à garder entier, jamais réduit à ses chiffres. */
const isMixedCode = (v: string) => !/\s/.test(v.trim()) && /\d[A-Za-z]+\d/.test(v);

export function normalizePurchaseExtract(input: unknown): InvoiceExtract {
  const multi = flattenDocuments((input && typeof input === "object" ? input : {}) as Raw);
  const o = multi.o;
  const rawLines = rows(o);
  // Lignes d'information (« ** BL … DU … ** ») : jamais des articles.
  // Filière Renault/Faurie : « R » final de la référence déplacé en tête de désignation (lecture IA comprise).
  const renaultCtx = isRenaultContext([o["supplier"], o["distributor"], o["distributeur"], o["vendor"], o["seller"], o["template"]].map((v) => str(v) ?? "").join(" "));
  let lines = rawLines.map(normLine).map((l) => restoreRenaultSuffix(l, renaultCtx)).filter(keepLine);
  const totalHt = num(o.total_ht);

  // Cohérence globale : si les montants nets somment au total HT, ils fixent le PA unitaire.
  const sumNet = lines.reduce((s, l) => s + (l.amount ?? 0), 0);
  if (totalHt != null && lines.length && lines.every((l) => l.amount != null) && close(sumNet, totalHt)) {
    lines = lines.map((l) => ({ ...l, unit_price: Math.round(((l.amount ?? 0) / (l.quantity && l.quantity > 0 ? l.quantity : 1)) * 100) / 100 }));
  }
  // Une seule ligne sans montant mais total HT présent : PA = total / qté si le prix lu est incohérent.
  if (totalHt != null && lines.length === 1 && lines[0]!.amount == null) {
    const l = lines[0]!;
    const q = l.quantity && l.quantity > 0 ? l.quantity : 1;
    if (l.unit_price == null || !close(l.unit_price * q, totalHt)) lines = [{ ...l, unit_price: Math.round((totalHt / q) * 100) / 100 }];
  }

  // Plaque : seulement si réellement imprimée sur le document.
  const platePrinted = o.plate_printed === true || o.plate_printed === "true";
  // Le premier passage retire volontairement plate_printed du contrat public.
  // Au second passage navigateur, son absence signifie donc « déjà normalisé » ;
  // un false explicite venant de la reconnaissance continue d'interdire la plaque.
  const plateAllowed = o.plate_printed == null || platePrinted;
  const kind = str(o.doc_kind);
  // « Repère / Mes références / Réf. client / Véhicule » peut être une immatriculation : jamais un OR.
  const refFields = ["or_number", "customer_reference", "order_mark", "repere_commande", "vehicle", "mes_references"];
  let orRaw: string | null = null;
  let refPlate: string | null = null;
  for (const k of refFields) {
    const v = str(o[k]);
    if (!v) continue;
    const p = findFrenchPlate(v);
    if (p) { refPlate ??= p; continue; }
    if (isMixedCode(v)) continue;
    orRaw ??= v;
  }
  let orNumber = digits(orRaw);
  // Un n° en forme de date (« 10/2026 ») n'est jamais un n° de document.
  const docNum = (v: unknown) => { const x = str(v); return x && !isDateLikeNumber(x) ? x : null; };
  const docNumber = docNum(o.document_number);
  if (!orNumber) {
    orNumber = isolatedOrNumber(lines, [docNumber, str(o.delivery_note_number), str(o.invoice_number), str(o["order_reference"]), str(o["order_number"])]);
  }
  // Ne jamais confondre Repère commande / OR avec « Commande n° ».
  let orderRef = pick(o, ["order_reference", "order_number", "supplier_order_number"]);
  const sameAsOr = (v: string | null) => !!v && !!orNumber && digits(v) === orNumber;
  if (sameAsOr(orderRef)) orderRef = null;
  // Repère court 5/6 chiffres (« Commande *****50320 ») = dossier/OR atelier par défaut, pas un n° fournisseur.
  if (!orNumber && orderRef) {
    const compact = orderRef.replace(/[\s*#.:°\-]/g, "").replace(/^(n|no|num)/i, "");
    const docNums = [docNumber, str(o.delivery_note_number), str(o.invoice_number)].map((v) => (v ?? "").replace(/\D/g, ""));
    if (/^\d{5,6}$/.test(compact) && !docNums.includes(compact)) {
      orNumber = compact;
      orderRef = null;
    }
  }
  if (!orderRef && kind === "commande" && docNumber && !sameAsOr(docNumber)) orderRef = docNumber;
  // Repères OR multiples (commande multi-OR) : 5-6 chiffres, jamais le n° de commande/document.
  const secondaryRefs = Array.isArray(o["secondary_refs"]) ? [...new Set((o["secondary_refs"] as unknown[]).map((v) => digits(str(v)) ?? str(v)).filter((v): v is string => !!v))].slice(0, 6) : [];
  const notOr = new Set([orderRef, docNumber, str(o.delivery_note_number), str(o.invoice_number), ...secondaryRefs].map((v) => (v ?? "").replace(/\D/g, "")).filter(Boolean));
  // Suites de chiffres plus longues (références pièces, n° commande/document/client) : un repère extrait de
  // leur préfixe ou de leur milieu n'est jamais un OR (idempotent au second passage).
  const longNums = [orderRef, docNumber, str(o.delivery_note_number), str(o.invoice_number), ...lines.map((l) => l.reference), ...(Array.isArray(o["ref_candidates"]) ? (o["ref_candidates"] as unknown[]).map((v) => str(v)) : [])]
    .flatMap((v) => (v ?? "").match(/\d{7,}/g) ?? []);
  const embedded = (v: string) => longNums.some((n) => n !== v && n.includes(v));
  const orNumbers = [...new Set([orNumber, ...(Array.isArray(o["or_numbers"]) ? (o["or_numbers"] as unknown[]).map((v) => digits(str(v))) : [])]
    .filter((v): v is string => !!v && /^\d{5,6}$/.test(v) && !notOr.has(v) && (v === orNumber || !embedded(v))))].slice(0, 8);
  if (!orNumber && orNumbers.length) orNumber = orNumbers[0]!;
  const lineAlerts = lines.flatMap((l, i) => (l._alert ? [{ i, text: `Ligne ${i + 1}${l.reference ? ` (${l.reference})` : ""} : ${l._alert}` }] : []));
  const outLines = lines.map(({ client_price: _c, isolated_number: _i, _info: _f, _alert: _a, ...l }) => l);
  // Plusieurs documents : chaque total est déjà contrôlé avec ses propres lignes ; le cumul ne désigne aucune ligne fautive.
  const isMulti = multi.docs.length > 1;
  const check = validatePurchase({ lines: outLines, total_ht: isMulti ? null : totalHt, vat_amount: isMulti ? null : num(o.vat_amount), total_ttc: isMulti ? null : num(o.total_ttc), shipping_ht: num(o["shipping_ht"]) });
  const prevAlerts = Array.isArray(o["control_alerts"]) ? (o["control_alerts"] as unknown[]).map((v) => String(v)) : [];
  const alerts = [...new Set([...prevAlerts, ...multi.alerts, ...lineAlerts.map((a) => a.text), ...check.alerts])];
  // Lignes déjà signalées lors d'un passage précédent : le repère reste tant que le document compte autant de lignes.
  const prevSuspect = prevAlerts.length && Array.isArray(o["suspect_lines"]) ? (o["suspect_lines"] as unknown[]).filter((v): v is number => typeof v === "number" && v >= 0 && v < outLines.length) : [];
  const suspectLines = [...new Set([...prevSuspect, ...multi.suspect.filter((i) => i < outLines.length), ...lineAlerts.map((a) => a.i), ...check.suspectLines])].sort((a, b) => a - b);
  const multiReason = multiDocReason(multi.docs);
  const prevReasons = o["requires_review"] === true && Array.isArray(o["review_reasons"]) ? (o["review_reasons"] as unknown[]).map(String) : [];
  const reasons = [...new Set([...prevReasons, ...(multiReason ? [multiReason] : [])])];
  const customerRef = str(o["customer_reference"]);
  const pendingRefs = Array.isArray(o["pending_refs"]) ? [...new Set((o["pending_refs"] as unknown[]).map((v) => str(v)).filter((v): v is string => !!v))].slice(0, 60) : [];
  const prov = o["read_provenance"] && typeof o["read_provenance"] === "object" ? (o["read_provenance"] as InvoiceExtract["read_provenance"]) : null;
  return {
    doc_kind: kind,
    supplier: pick(o, ["supplier", "distributor", "distributeur", "vendor", "seller"]),
    supplier_id: str(o["supplier_id"]),
    supplier_info: supplierInfo(o["supplier_info"]),
    document_number: docNumber,
    document_date: str(o.document_date),
    order_date: str(o["order_date"]),
    order_reference: orderRef,
    ref_candidates: Array.isArray(o["ref_candidates"]) ? [...new Set((o["ref_candidates"] as unknown[]).map((v) => str(v)).filter((v): v is string => !!v))].slice(0, 12) : [],
    delivery_note_number: docNum(o.delivery_note_number),
    invoice_number: docNum(o.invoice_number),
    invoice_date: str(o.invoice_date),
    or_number: orNumber,
    or_numbers: orNumbers,
    plate: (plateAllowed && str(o.plate) ? findFrenchPlate(str(o.plate)) ?? str(o.plate) : null)
      ?? refPlate
      ?? findFrenchPlate([str(o.handwritten_notes), ...lines.map((l) => l.label)].filter(Boolean).join(" | ")),
    customer_or_site: str(o.customer_or_site),
    lines: outLines,
    total_ht: totalHt,
    vat_amount: num(o.vat_amount),
    shipping_ht: num(o["shipping_ht"]),
    shipping_label: str(o["shipping_label"]),
    total_ttc: num(o.total_ttc),
    handwritten_notes: str(o.handwritten_notes),
    ...(o["requires_review"] === true || multiReason ? { requires_review: true, review_reasons: reasons } : {}),
    ...(customerRef ? { customer_reference: customerRef } : {}),
    ...(multi.docs.length > 1 ? { documents: multi.docs } : {}),
    ...(pendingRefs.length ? { pending_refs: pendingRefs } : {}),
    ...(str(o["expected_delivery_date"]) ? { expected_delivery_date: str(o["expected_delivery_date"]) } : {}),
    ...(str(o["vehicle_label"]) ? { vehicle_label: str(o["vehicle_label"]) } : {}),
    ...(str(o["template"]) ? { template: str(o["template"]) } : {}),
    ...(alerts.length ? { control_alerts: alerts } : {}),
    ...(suspectLines.length ? { suspect_lines: suspectLines } : {}),
    ...(secondaryRefs.length ? { secondary_refs: secondaryRefs } : {}),
    ...(prov ? { read_provenance: prov } : {}),
  };
}

/** Second passage ciblé (identifiants atelier) : {plate, or_number, order_reference, evidence}. Une immat n'est jamais un OR. */
export function parseIdentifierPass(input: unknown): { plate: string | null; or_number: string | null; order_reference: string | null; evidence: string | null } {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === "string" || typeof o[k] === "number" ? String(o[k]).trim() || null : null);
  let plate = s("plate") ? findFrenchPlate(s("plate")) : null;
  let or: string | null = null;
  const orRaw = s("or_number");
  if (orRaw) {
    const p = findFrenchPlate(orRaw);
    if (p) plate ??= p;
    else if (/^\D*\d{4,8}\D*$/.test(orRaw)) or = orRaw.replace(/\D/g, "");
  }
  return { plate, or_number: or, order_reference: s("order_reference"), evidence: s("evidence") };
}

/** Fusionne le second passage dans le premier : ne remplit que les champs manquants, n'écrase jamais une valeur existante. */
export function mergeIdentifierPass<T extends { plate?: string | null; or_number?: string | null; order_reference?: string | null }>(first: T, second: ReturnType<typeof parseIdentifierPass>): T {
  const out = { ...first };
  if (!out.plate && second.plate) out.plate = second.plate;
  const excluded = [first.order_reference ?? null, (first as Record<string, unknown>)["delivery_note_number"], (first as Record<string, unknown>)["document_number"], (first as Record<string, unknown>)["invoice_number"]].map((v) => (typeof v === "string" ? v.replace(/\D/g, "") : ""));
  if (!out.or_number && second.or_number && !excluded.includes(second.or_number)) out.or_number = second.or_number;
  if (!out.order_reference && second.order_reference && second.order_reference.replace(/\D/g, "") !== (out.or_number ?? "")) out.order_reference = second.order_reference;
  return out;
}

/** Faut-il relancer un second passage ciblé ? Oui si ni immat ni OR n'ont été lus. */
export function needsIdentifierPass(x: { plate?: string | null; or_number?: string | null }): boolean {
  return !x.plate && !x.or_number;
}
