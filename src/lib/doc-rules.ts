/**
 * Règles déterministes de lecture de documents (aucune IA) — logique pure, testable.
 * Entrée : texte OCR local / texte natif PDF. Sortie : champs au format des prompts historiques.
 * Règle DDA : OCR/extraction non générative -> règles -> IA seulement en ultime recours.
 */
import { brandModelConflict, checkPlate, isPollutedModel } from "./or-scan-validate";
import { findFrenchPlate, formatPlate, strictPlate } from "./plate";
import { normSupplierName } from "./supplier-identify";
import { normalizeVin } from "./vin";
import { cutGarageTail, dedupeFirstNameInLastName, isGarageAddress, isGarageEmail, isGarageName, isGaragePhone } from "./garage-identity";
import { EXPENSE_ORDINARY_VAT_RATES, expenseVatRates, hasMultipleExpenseVatRates, sanitizeExpenseFields } from "./expense-validate";

export type Fields = Record<string, unknown>;
export type DocKind =
  | "purchase"
  | "expense"
  | "or_or_plate"
  | "plate"
  | "odometer"
  | "battery"
  | "technical_control"
  | "registration"
  | "any_document"
  | "repair_order"
  | "none";

export type SupplierHint = { name: string; header_tokens?: string[] | null; aliases?: string[] | null };
export type RuleContext = { suppliers?: SupplierHint[] };

/* ------------------------------ Normalisation ------------------------------ */

export function cleanText(t: string | null | undefined): string {
  return (t ?? "")
    .replace(/\r/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[ \t\u00a0]+/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");
}

/** « 1 234,56 » / « 1234.56 » -> 1234.56 */
export function money(s: string | null | undefined): number | null {
  if (!s) return null;
  const v = s.replace(/[\s\u00a0€]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** 28/09/2026, 28-09-26, 28.09.2026 -> 2026-09-28 */
export function isoDate(s: string | null | undefined): string | null {
  const m = /(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/.exec(s ?? "");
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  let y = Number(m[3]);
  if (y < 100) y += 2000;
  if (d < 1 || d > 31 || mo < 1 || mo > 12 || y < 2000 || y > 2100) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const MONEY = String.raw`(\d{1,3}(?:[ .]\d{3})*[.,]\d{2}|\d+[.,]\d{2})`;

function firstMatch(text: string, res: RegExp[]): string | null {
  for (const re of res) {
    const m = re.exec(text);
    if (m?.[1]) return m[1].trim();
  }
  return null;
}

function lastMoneyOnLines(text: string, label: RegExp): number | null {
  let found: number | null = null;
  for (const raw of text.split("\n")) {
    if (!label.test(raw)) continue;
    // Un nombre collé à « % » est un taux, jamais un montant.
    const line = raw.replace(/\d+(?:[.,]\d+)?\s*%/g, " ");
    const all = [...line.matchAll(new RegExp(MONEY, "g"))];
    const last = all.at(-1)?.[1];
    if (last) found = money(last);
  }
  return found;
}

/** Jeton de 17 caractères (O OCR toléré puis corrigé en 0, cf. src/lib/vin.ts). */
function findVin(t: string): string | null {
  for (const m of t.toUpperCase().matchAll(/\b([A-Z0-9]{17})\b/g)) {
    const v = normalizeVin(m[1]).vin;
    if (v && /\d/.test(v) && /[A-Z]/.test(v)) return v;
  }
  return null;
}

const OR_LABEL = /(?:\bO\.?R\.?\b|ordre de r[ée]paration|dossier|rep[eè]re(?: commande)?|votre r[ée]f(?:[ée]rence)?|r[ée]f\.? client|mes r[ée]f[ée]rences)\s*(?:n[°o]\.?|num[ée]ro)?\s*[:#.]?\s*\**\s*(\d{4,7})\b/i;

/* ------------------------------ Fournisseurs ------------------------------- */

export function headerTokens(text: string): string[] {
  const head = cleanText(text).split("\n").slice(0, 15).join(" ");
  const words = normSupplierName(head).split(" ").filter((w) => w.length >= 4 && !/^\d+$/.test(w));
  return [...new Set(words)].slice(0, 20);
}

/** Fournisseur explicitement imprimé (« Distributeur / Fournisseur / Vendeur » sur la ligne ou la suivante). */
export function explicitSupplier(text: string): string | null {
  const rows = cleanText(text).split("\n");
  for (let i = 0; i < rows.length; i += 1) {
    const row = (rows[i] ?? "").trim();
    const same = /^(?:distributeur|fournisseur|vendeur)\s*:\s*(.+)$/i.exec(row)?.[1]?.trim()
      ?? /^(?:distributeur|vendeur)\s+([A-Z][A-Z0-9 '&.\-]{3,})$/.exec(row.replace(/^(\S+)/, (w) => w.toLowerCase()))?.[1]?.trim();
    const next = /^(?:distributeur|fournisseur|vendeur)\s*:?[ ]*$/i.test(row) ? rows[i + 1]?.trim() : null;
    const named = same ?? next;
    if (named && named.length >= 4 && named.length <= 100 && /[A-Za-z]{3}/.test(named) && !isGarageName(named)) return named.toUpperCase();
  }
  return null;
}

/** Mots sans valeur pour reconnaître un émetteur : vocabulaire de tout document d'achat et identité du garage destinataire. */
const PROFILE_NOISE = new Set(["siret", "siren", "commande", "date", "livraison", "adresse", "facturation", "facture", "echeance", "page", "page1", "mail", "atelier", "magasin", "magasinier",
  "reference", "references", "prix", "client", "piece", "pieces", "stock", "total", "montant", "capital", "sasu", "sarl", "telephone", "code", "numero", "reglement",
  "damien", "digoin", "automobile", "automobiles", "lalinde", "eugene", "leroy", "castillon", "veyssiere", "cyprien", "garage"]);

/**
 * Le fournisseur explicitement imprimé prime toujours sur les profils appris (hints) :
 * deux agences d'un même groupe (ex. Faurie Sarlat / Bergerac) ne sont jamais confondues.
 */
export function detectSupplier(text: string, hints: SupplierHint[] = []): string | null {
  const explicit = explicitSupplier(text);
  if (explicit) return explicit;
  const norm = ` ${normSupplierName(text)} `;
  const byName = hints.filter((h) => [h.name, ...(h.aliases ?? [])].some((a) => {
    const n = normSupplierName(a);
    return n.length >= 4 && norm.includes(` ${n} `);
  }));
  if (byName.length) return byName.sort((a, b) => b.name.length - a.name.length)[0]!.name;
  const toks = new Set(headerTokens(text));
  // Ville de l'en-tête (« 24200 Sarlat… ») absente du nom du profil, dont un mot distinctif manque au texte :
  // autre établissement du groupe (ex. profil Bergerac sur un BL Sarlat) => profil écarté.
  const head = normSupplierName(cleanText(text).split("\n").slice(0, 15).join("\n").replace(/\b(\d{5})\s+/g, " $1 "));
  const cities = [...head.matchAll(/\b\d{5} ([a-z]{3,})/g)].map((m) => m[1]!);
  const GEN = new Set(["groupe", "group", "auto", "autos", "automobile", "automobiles", "garage", "sas", "sarl", "distribution", "pieces", "piece", "france", "renault"]);
  const otherSite = (h: SupplierHint) => {
    const nw = normSupplierName(h.name).split(" ").filter((w) => w.length >= 3 && !GEN.has(w));
    return cities.some((c) => !nw.includes(c)) && nw.some((w) => !norm.includes(` ${w} `));
  };
  // Un profil appris ne désigne un fournisseur que si un mot distinctif de SON nom est imprimé ; les mots communs à
  // tous les documents et l'identité du garage destinataire ne comptent jamais dans le score de structure.
  const anchored = (h: SupplierHint) => [h.name, ...(h.aliases ?? [])]
    .flatMap((a) => normSupplierName(a).split(" "))
    .some((w) => w.length >= 3 && !GEN.has(w) && norm.includes(` ${w} `));
  const scored = hints
    .filter((h) => !otherSite(h) && anchored(h))
    .map((h) => ({ h, score: (h.header_tokens ?? []).filter((t) => toks.has(t) && !PROFILE_NOISE.has(t)).length }))
    .filter((x) => x.score >= 3)
    .sort((a, b) => b.score - a.score);
  if (scored.length === 1 || (scored.length > 1 && scored[0]!.score > scored[1]!.score)) return scored[0]!.h.name;
  return null;
}

/* ---------------------------- Achats (BL / facture) ------------------------ */

type Line = { reference: string; label: string | null; quantity: number | null; unit_price: number | null; amount: number | null; isolated_number?: string | null; net_price?: number | null; gross_unit_price?: number | null; discount_pct?: number | null; vat_pct?: number | null; amount_ttc?: number | null };

/**
 * Référence constructeur de 10 caractères imprimée en deux fragments (« 208 A09670R ») : le bloc de tête
 * de 3 chiffres appartient à la référence, jamais à la quantité. Recollée seulement pour 3 chiffres suivis
 * d'un bloc de 7 caractères commençant par une lettre et contenant au moins 4 chiffres.
 */
export function isSplitRefHead(head: string | null | undefined, tail: string | null | undefined): boolean {
  return /^\d{3}$/.test(head ?? "") && /^[A-Z][A-Z0-9]{6}$/i.test(tail ?? "") && ((tail ?? "").match(/\d/g)?.length ?? 0) >= 4;
}

/** Document de la filière Renault (portail de commande, distributeur Renault/Dacia/Alpine, groupe Faurie). */
export function isRenaultContext(text: string | null | undefined): boolean {
  return /\b(?:renault|dacia|alpine|faurie)\b/i.test(text ?? "");
}

/**
 * Référence Renault de 10 caractères (9 chiffres + « R ») imprimée avec le « R » détaché (« 165464877 R ») :
 * le « R » isolé est recollé à la référence. Texte de la filière Renault uniquement, exactement 9 chiffres,
 * « R » seul suivi d'un espace ou d'une fin de ligne ; toute autre référence reste intacte.
 */
export function joinRenaultSuffix(text: string): string {
  if (!isRenaultContext(text)) return text;
  return text.replace(/(^|[ \t:])(\d{9})[ \t]+R(?=[ \t]|$)/gm, "$1$2R");
}

/**
 * Même règle sur une ligne déjà lue (lecture IA, second passage) : référence de 9 chiffres exactement
 * et désignation commençant par un « R » isolé → le « R » revient à la référence et quitte la désignation.
 * Sans contexte Renault/Faurie, ou pour toute autre forme, la ligne est rendue telle quelle.
 */
export function restoreRenaultSuffix<T extends { reference: string | null; label: string | null }>(line: T, renaultContext: boolean): T {
  if (!renaultContext || !line.reference) return line;
  const ref = line.reference.trim();
  if (/^\d{9}\s+R$/i.test(ref)) return { ...line, reference: `${ref.slice(0, 9)}R` };
  if (!/^\d{9}$/.test(ref)) return line;
  const m = /^R(?:\s+(.*))?$/.exec((line.label ?? "").trim());
  if (!m) return line;
  const rest = (m[1] ?? "").trim();
  if (rest && !/[A-Za-zÀ-ÿ]{3}/.test(rest)) return line;
  return { ...line, reference: `${ref}R`, label: rest || null };
}

const REF = String.raw`([A-Z0-9][A-Z0-9.\-/]{3,})`;
const NOT_REF = /^(total|sous|tva|port|frais|remise|net|montant|page|date|facture|commande)$/i;

function qtyOf(s: string): number | null {
  const q = money(s.includes(",") || s.includes(".") ? s : `${s},00`);
  return q != null && q > 0 && q <= 999 ? q : null;
}

/** « Réf : 208 A09670R » : recolle le bloc de tête d'une référence imprimée en deux fragments. */
function joinBlockRef(row: string): string {
  const m = /^(r[ée]f\.?\s*:\s*)(\d{3})\s+([A-Z][A-Z0-9]{6})(?![A-Z0-9])/i.exec(row);
  return m && isSplitRefHead(m[2], m[3]) ? `${m[1]}${m[2]}${m[3]}${row.slice(m[0].length)}` : row;
}

const BLOCK_META = /^(?:stock|entrep[oô]t|qt[ée]|quantit[ée]|prix|mode de livraison|livraison|en cours|disponib|informations?|command[ée] par|n[°o]\s*client|distributeur|compte de facturation|total)\b/i;

/**
 * Articles présentés en blocs verticaux par les PDF texte : chaque « Réf : » ouvre
 * une pièce et les champs sémantiques sont cherchés jusqu'à la référence suivante.
 * Un « Prix client … HT » explicite prime toujours sur les montants TTC ou de livraison.
 */
export function parseItemBlocks(text: string): Line[] {
  const rows = cleanText(text).split("\n").map(joinBlockRef);
  const starts: number[] = [];
  for (let i = 0; i < rows.length; i += 1) if (/^r[ée]f\.?\s*:\s*[A-Z0-9]/i.test(rows[i] ?? "")) starts.push(i);
  const out: Line[] = [];
  for (let n = 0; n < starts.length; n += 1) {
    const start = starts[n] ?? 0;
    const end = starts[n + 1] ?? rows.length;
    const first = rows[start] ?? "";
    const reference = /^r[ée]f\.?\s*:\s*([A-Z0-9][A-Z0-9.\-/]{3,})/i.exec(first)?.[1]?.toUpperCase() ?? null;
    if (!reference || !/\d/.test(reference)) continue;
    const block = rows.slice(start + 1, end);
    const qtyRaw = firstMatch(block.join("\n"), [/(?:qt[ée]|quantit[ée])\s*:\s*(\d{1,3}(?:[.,]\d{1,2})?)/i]);
    const joined = block.join("\n");
    const CLIENT_RE = /prix\s+(?:client|public)\s*:?\s*(\d[\d .]*[.,]\d{2})\s*(?:€|EUR)?\s*H\.?T\.?/i;
    const clientPrice = firstMatch(joined, [CLIENT_RE]);
    const purchasePrice = firstMatch(joined, [/(?:prix\s+net|net\s+H\.?T\.?|P\.?A\.?(?:\s+net)?|prix\s+(?:unitaire|d['’]achat)|P\.?U\.?)\s*(?:H\.?T\.?)?\s*:?\s*(\d[\d .]*[.,]\d{2})\s*(?:€|EUR)?/i]);
    // Montant HT non libellé (colonne « net » à droite) : candidat PA net, validé plus tard par le total HT.
    // Jamais un montant TTC, ni le montant rattaché au mode de livraison.
    let netCandidate: number | null = null;
    for (let k = 0; k < block.length; k += 1) {
      const row = block[k] ?? "";
      if (/livraison/i.test(row) || /livraison/i.test(block[k - 1] ?? "")) continue;
      const rest = row.replace(CLIENT_RE, " ").replace(new RegExp(`${MONEY}\\s*(?:€|EUR)?\\s*T\\.?T\\.?C\\.?`, "gi"), " ");
      const m = new RegExp(`${MONEY}\\s*(?:€|EUR)?\\s*H\\.?T\\.?`, "i").exec(rest);
      if (m?.[1] && !/prix\s+(?:client|public)/i.test(rest)) netCandidate = money(m[1]);
    }
    const label = block.find((row) => {
      const v = row.trim();
      return v.length >= 2 && /[A-Za-zÀ-ÿ]/.test(v) && !BLOCK_META.test(v) && !/^\d+[.,]\d{2}\s*€/.test(v) && !/\d[.,]\d{2}\s*(?:€|EUR)?\s*(?:H\.?T|T\.?T\.?C)/i.test(v);
    })?.trim() ?? null;
    const explicitNet = purchasePrice ? money(purchasePrice) : null;
    out.push({ reference, label, quantity: qtyOf(qtyRaw ?? "1"), unit_price: explicitNet ?? money(clientPrice), amount: null, net_price: explicitNet ? null : netCandidate });
  }
  return out;
}

/**
 * Lignes article, mises en page variées : « Réf Désignation Qté PU [remise] [Montant] »
 * ou « Qté Réf Désignation PU [HT] [% TVA] [TVA] [Total] » (factures web, ex. Pièce Auto Discount).
 * Un nombre seul (5 chiffres, éventuellement entre parenthèses) sous une ligne = repère isolé (dossier atelier possible).
 */
export function parseItemLines(text: string): Line[] {
  const vatCols = parseDiscountVatLines(text);
  if (vatCols.length) return vatCols;
  const discounted = parseDiscountLines(text);
  if (discounted.length) return discounted;
  const blocks = parseItemBlocks(text);
  if (blocks.length) return blocks;
  const strict = parseItemLinesStrict(text);
  return strict.length ? strict : parseItemLinesTolerant(text);
}

/**
 * Ligne « Réf Désignation Qté Brut Remise% Net [Montant] » (BL CAZES / distributeurs Mercedes) :
 * référence éventuellement espacée (« A 420 420 62 00 »). Retenue seulement si brut × (1 − remise) = net
 * (±0,02 €) : le PA HT est le NET, jamais la remise ni un montant décalé.
 */
export function parseDiscountLines(text: string): Line[] {
  const out: Line[] = [];
  const num = String.raw`\d{1,6}(?:[ .]\d{3})*[.,]\d{2}`;
  const re = new RegExp(String.raw`^\s*([A-Z]?\s?\d[\dA-Z]*(?:[ .\-]?[\dA-Z]+){0,5}?)\s+([A-Za-zÀ-ÿ][^\n]*?[A-Za-zÀ-ÿ.)])\s+(\d{1,3}(?:[.,]0{1,3})?)\s+(${num})\s+(\d{1,2}(?:[.,]\d{1,2})?)\s*%?\s+(${num})(?:\s+(${num}))?\s*(?:€|EUR)?\s*$`, "i");
  for (const raw of cleanText(text).split("\n")) {
    const m = re.exec(raw.replace(/[|\t]+/g, " ").replace(/\s{2,}/g, " "));
    if (!m) continue;
    const qty = Number(m[3]!.replace(",", ".")), gross = money(m[4]), pct = Number(m[5]!.replace(",", ".")), net = money(m[6]);
    if (!qty || gross == null || net == null || !(pct > 0 && pct < 90)) continue;
    if (Math.abs(gross * (1 - pct / 100) - net) > 0.02) continue;
    const reference = m[1]!.replace(/[\s.\-]/g, "").toUpperCase();
    if (reference.length < 4 || !/\d/.test(reference)) continue;
    const amt = m[7] ? money(m[7]) : null;
    out.push({ reference, label: m[2]!.trim(), quantity: qty, unit_price: net, amount: amt ?? Math.round(net * qty * 100) / 100 });
  }
  return out;
}

/**
 * Ligne « [Désignation] Réf [Désignation] Qté Tarif Remise% Montant TVA% TTC » (BL de distributeurs constructeurs) :
 * lue depuis la FIN (colonnes chiffrées), retenue seulement si tarif × qté × (1 − remise) = montant
 * ET montant × (1 + TVA) = TTC (±0,03 €). Le taux de TVA n'est donc jamais pris pour une quantité,
 * et la remise n'est jamais collée au montant.
 */
export function parseDiscountVatLines(text: string): Line[] {
  const out: Line[] = [];
  // Montants français : « 1378,79 » ou « 1 378,79 » ; le signe « % » de la remise est facultatif (BL Faurie : « 31,00 »).
  // Les deux égalités arithmétiques ci-dessous restent obligatoires : aucune ligne n'est retenue sur la seule forme.
  const plain = String.raw`\d{1,6}[.,]\d{2}`;
  const spaced = String.raw`\d{1,3}(?: \d{3})+[.,]\d{2}|${plain}`;
  const build = (num: string) => new RegExp(String.raw`^(.*?)\s+(\d{1,3})\s+(${num})\s+(\d{1,2}(?:[.,]\d{1,2})?)\s*%?\s+(${num})\s+(\d{1,2}(?:[.,]\d{1,2})?)\s*%?\s+(${num})\s*(?:€|EUR)?\s*$`, "i");
  const res = [build(spaced), build(plain)];
  for (const raw of cleanText(text).split("\n")) {
    const line = raw.replace(/[|\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
    for (const re of res) {
      const m = re.exec(line);
      if (!m) continue;
      const qty = Number(m[2]), gross = money(m[3]), pct = Number(m[4]!.replace(",", ".")), net = money(m[5]), vat = Number(m[6]!.replace(",", ".")), ttc = money(m[7]);
      if (!qty || gross == null || net == null || ttc == null || !(pct >= 0 && pct < 90) || !(vat > 0 && vat <= 25)) continue;
      if (Math.abs(gross * qty * (1 - pct / 100) - net) > 0.03 || Math.abs(net * (1 + vat / 100) - ttc) > 0.03) continue;
      const split = splitRefLabel(m[1]!);
      if (!split) continue;
      out.push({ reference: split.reference, label: split.label, quantity: qty, unit_price: Math.round((net / qty) * 100) / 100, amount: net, gross_unit_price: gross, discount_pct: pct, vat_pct: vat, amount_ttc: ttc });
      break;
    }
  }
  return out;
}

/**
 * Sépare référence et désignation dans une zone « texte + réf » ou « réf + texte », y compris collées
 * (« 284421319RCAMERA ») : chiffres (≥ 6) + au plus une lettre finale si les chiffres sont au nombre de 9 ;
 * la désignation garde toutes ses lettres (jamais de première lettre absorbée).
 */
export function splitRefLabel(zone: string): { reference: string; label: string | null } | null {
  const toks = zone.trim().split(/\s+/);
  for (let i = 0; i < toks.length; i += 1) {
    const t = toks[i]!;
    const glued = /^(\d{6,})([A-Z]{3,}.*)$/i.exec(t);
    let ref: string | null = null, rest: string | null = null;
    if (glued) {
      const d = glued[1]!, tail = glued[2]!;
      if (d.length === 9) { ref = d + tail[0]!.toUpperCase(); rest = tail.slice(1); }
      else { ref = d; rest = tail; }
    } else if (/^[A-Z0-9][A-Z0-9.\-/]{3,}$/i.test(t) && /\d{4,}/.test(t) && !/^\d{1,6}[.,]\d{2}$/.test(t)) ref = t;
    if (!ref) continue;
    const joined = !glued && isSplitRefHead(toks[i - 1], t);
    if (joined) ref = toks[i - 1]! + ref;
    const label = [...toks.slice(0, joined ? i - 1 : i), ...(rest ? [rest] : []), ...toks.slice(i + 1)].join(" ").replace(/^[-:–\s]+/, "").trim();
    if (!/[A-Za-zÀ-ÿ]{3}/.test(label)) continue;
    return { reference: ref.replace(/[.\-/]/g, "").toUpperCase(), label };
  }
  return null;
}

/** Références BL source imprimées dans le tableau (« ** BL 328167 DU 19/10/2026 ** ») : jamais le n° principal. */
export function secondaryBlRefs(text: string): string[] {
  return [...new Set([...cleanText(text).matchAll(/\*{1,3}\s*B\.?L\.?\s*(?:n[°o]\s*)?(\d{4,10})\s+DU\s+\d{2}\/\d{2}\/\d{2,4}\s*\*{0,3}/gi)].map((m) => m[1]!))];
}

/** « (Duplicata de) bon de livraison n° X du JJ/MM/AAAA » : n° et date du document principal. */
export function labelledDeliveryNote(text: string): { number: string; date: string | null } | null {
  const m = /(?:duplicata\s+(?:de\s+|du\s+)?)?bon\s+de\s+livraison\s*(?:n[°o]\.?|num[ée]ro)?\s*[:#]?\s*(\d[\dA-Z\-/]{3,})(?:\s+du\s+(\d{2}[/.\-]\d{2}[/.\-]\d{2,4}))?/i.exec(cleanText(text));
  if (!m) return null;
  return { number: m[1]!, date: m[2] ? isoDate(m[2]) : null };
}

/** « (Duplicata) Facture n° X du JJ/MM/AAAA » : n° et date liés au document (prioritaires sur toute autre date). */
export function labelledInvoice(text: string): { number: string; date: string | null } | null {
  const re = /(?:duplicata\s+(?:de\s+)?)?facture\s*(?:n[°o]\.?|num[ée]ro)?\s*[:#]?\s*([A-Z]{0,3}\d[\dA-Z\-/]{3,})(?:\s*(?:du|le)\s*:?\s*(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}))?/gi;
  for (const m of cleanText(text).matchAll(re)) {
    if (/^\d{1,2}[/.\-]\d{1,4}([/.\-]\d{2,4})?$/.test(m[1]!)) continue;
    return { number: m[1]!, date: m[2] ? isoDate(m[2]) : null };
  }
  return null;
}

/** Première date du document hors lignes de paiement / échéance / règlement / LCR. */
export function documentDate(text: string): string | null {
  for (const line of cleanText(text).split("\n")) {
    if (/paiement|[ée]ch[ée]ance|r[èe]glement|\bl\.?\s?c\.?\s?r\b|payable|exigible/i.test(line)) continue;
    const d = isoDate(line);
    if (d) return d;
  }
  return null;
}

/**
 * Lecture OCR incohérente à faire relire par la vision : référence = chiffres d'un montant
 * (« 7117 » pour 71,17), PU = taux de remise imprimé, ou annotation « Commande … // … » sans OR ni immat.
 */
export function purchaseSuspects(text: string, f: { lines: Line[]; plate: string | null; or_number: string | null }): string[] {
  const out: string[] = [];
  const t = cleanText(text);
  const moneyDigits = new Set([...t.matchAll(/(?<![\d.,])\d{1,6}[.,]\d{2}(?![\d])/g)].map((m) => m[0].replace(/\D/g, "")));
  const pcts = new Set([...t.matchAll(/(\d{1,2})[.,]00\s*%?/g)].map((m) => Number(m[1])));
  const bad = f.lines.some((l) => (l.reference && /^\d{3,6}$/.test(l.reference) && moneyDigits.has(l.reference))
    || (l.unit_price != null && /remise|%/i.test(t) && pcts.has(l.unit_price) && Number.isInteger(l.unit_price)));
  // Ligne brut/remise/net cohérente lisible dans le texte : un PU différent du NET (brut, remise…) est décalé.
  const nets = new Map(parseDiscountLines(text).map((l) => [l.reference, l.unit_price] as const));
  const shifted = f.lines.some((l) => l.reference && nets.has(l.reference) && nets.get(l.reference) !== l.unit_price);
  if (bad || shifted) out.push("lines");
  if (!f.plate && !f.or_number && /commande[^\n]*\/\//i.test(t)) out.push("or_number");
  return out;
}

const TOLERANT_SKIP = /total|t\.?v\.?a|sous-total|frais|\bport\b|transport|livraison|remise|acompte|net\s*[àa]\s*payer|siret|iban|bic|t[ée]l|fax|@|www\.|capital|rcs|page\s*\d|date|adresse|client\s*:|n[°o]\s*client/i;

/**
 * Seconde passe tolérante (colonnes PDF désalignées, séparateurs exotiques) :
 * une ligne = un jeton référence (lettres/chiffres, ≥ 4 car., au moins un chiffre, jamais un montant,
 * une date ou une plaque) + une désignation alphabétique + au moins un montant ou une quantité libellée.
 * Quantité : « Qté 2 », « x2 » ou entier isolé 1-999 juste avant le 1er montant ; défaut 1.
 */
export function parseItemLinesTolerant(text: string): Line[] {
  const out: Line[] = [];
  // Colonne « Équipementier » avant la désignation (catalogues type Renault/ePièces) : marque retirée de la désignation.
  const brandColumn = /[ée]quipementier[^\n]*d[ée]signation/i.test(cleanText(text));
  for (const raw of cleanText(text).split("\n")) {
    const line = raw.replace(/[|;\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
    if (line.length < 8 || TOLERANT_SKIP.test(line)) continue;
    const moneys = [...line.matchAll(/(?<![\w.,])(\d{1,6}(?:[ .]\d{3})*[.,]\d{2})(?![\d])/g)].map((m) => ({ v: money(m[1]), i: m.index ?? 0 }));
    // « 1 951,37 … 951,37 » : quantité 1 puis PU 951,37, jamais « 1 951,37 € » quand seul ce découpage
    // vérifie quantité × PU = montant de ligne.
    const head = /^(\d{1,3}) (\d{3}[.,]\d{2})/.exec(line.slice(moneys[0]?.i ?? line.length));
    if (head && moneys.length > 1) {
      const n = Number(head[1]), unit = money(head[2]), lastV = moneys.at(-1)!.v, joinedV = moneys[0]!.v;
      if (n > 0 && unit != null && lastV != null && joinedV != null && Math.abs(n * unit - lastV) <= 0.02 && joinedV - lastV > 0.02) {
        moneys[0] = { v: unit, i: moneys[0]!.i + head[1]!.length + 1 };
      }
    }
    const labeledQty = /(?:qt[ée]|quantit[ée])\s*:?\s*(\d{1,3})\b|\bx\s?(\d{1,3})\b/i.exec(line);
    if (!moneys.length && !labeledQty) continue;
    const tokens = line.split(/[\s;|\t]+/);
    const refTok = tokens.find((t) => {
      const v = t.replace(/[:,;]+$/, "");
      return v.length >= 4 && v.length <= 24 && /\d/.test(v) && /^[A-Z0-9][A-Z0-9.\-/]+$/i.test(v)
        && !/^\d{1,6}(?:[ .]\d{3})*[.,]\d{2}$/.test(v) && !/^\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}$/.test(v)
        && !findFrenchPlate(v) && !/^\d{1,3}$/.test(v) && !/%$/.test(v);
    });
    if (!refTok) continue;
    let reference = refTok.replace(/[:,;]+$/, "").toUpperCase();
    const refAt = line.indexOf(refTok);
    const refHead = tokens[tokens.indexOf(refTok) - 1] ?? null;
    const splitHead = isSplitRefHead(refHead, reference) && tokens.indexOf(refTok) === 1;
    const firstMoneyAt = moneys[0]?.i ?? line.length;
    const clean = (s: string) => s
      .replace(/(?:qt[ée]|quantit[ée])\s*:?\s*\d{1,3}|\bx\s?\d{1,3}\b/gi, " ")
      .replace(/(?:^|\s)\d{1,3}(?=\s*$)/, " ")
      .replace(/\s{2,}/g, " ").trim();
    // Désignation après la référence (« Réf Désignation PU ») sinon avant (« [Marque] Désignation Réf PU »).
    const after = refAt < firstMoneyAt ? clean(line.slice(refAt + refTok.length, firstMoneyAt)) : "";
    let labelZone = /[A-Za-zÀ-ÿ]{3}/.test(after) ? after : clean(line.slice(0, Math.min(refAt, firstMoneyAt)));
    if (!/[A-Za-zÀ-ÿ]{3}/.test(labelZone)) continue;
    if (brandColumn && labelZone === clean(line.slice(0, refAt))) {
      const words = labelZone.split(" ");
      if (words.length > 1 && /^[A-Z0-9&\-.]+$/.test(words[0]!)) labelZone = words.slice(1).join(" ");
    }
    const before = line.slice(0, firstMoneyAt).trim().split(" ");
    const tailInt = /^\d{1,3}$/.test(before.at(-1) ?? "") ? before.at(-1)! : null;
    const leadInt = /^\d{1,3}$/.test(tokens[0] ?? "") && tokens[0] !== refTok ? tokens[0]! : null;
    // Quantité après le prix (« 13,72 € HT 1 »).
    const afterPrice = /(?:€|EUR)?\s*(?:H\.?T\.?)?\s+(\d{1,3})\s*$/i.exec(line.slice(moneys.at(-1)?.i ?? line.length).replace(/^\d[\d .]*[.,]\d{2}/, ""));
    let quantity = qtyOf(labeledQty?.[1] ?? labeledQty?.[2] ?? tailInt ?? leadInt ?? afterPrice?.[1] ?? "1") ?? 1;
    const unit = moneys[0]?.v ?? null;
    if (splitHead) {
      // Bloc de tête de la référence : recollé si la quantité est lue ailleurs, ou si seul « quantité 1 »
      // vérifie PU = montant de ligne. Sinon l'entier de tête reste la quantité (présentation « Qté Réf … »).
      const qtyElsewhere = !!(labeledQty || tailInt || afterPrice);
      const lastV = moneys.length > 1 ? moneys.at(-1)!.v : null;
      const onlyOneFits = !qtyElsewhere && unit != null && lastV != null && Math.abs(unit - lastV) <= 0.02 && Math.abs(unit * quantity - lastV) > 0.02;
      if (qtyElsewhere || onlyOneFits) { reference = `${refHead}${reference}`; if (onlyOneFits) quantity = 1; }
    }
    const amount = moneys.length > 1 ? moneys.at(-1)!.v : unit != null ? Math.round(unit * quantity * 100) / 100 : null;
    out.push({ reference, label: labelZone.replace(/^[-:–\s]+/, "") || null, quantity, unit_price: unit, amount });
  }
  return out;
}

function parseItemLinesStrict(text: string): Line[] {

  const out: Line[] = [];
  const refFirst = new RegExp(
    String.raw`^${REF}\s+(.+?)\s+(\d{1,3}(?:[.,]\d{1,2})?)\s+${MONEY}\s*(?:€|EUR)?(?:\s+[\d.,%\s]*?)?(?:\s+${MONEY})?\s*(?:€|EUR)?$`,
    "i",
  );
  const qtyFirst = new RegExp(String.raw`^(\d{1,3}(?:[.,]\d{1,2})?)\s+${REF}\s+(.+?)\s+${MONEY}((?:\s*(?:€|EUR)?\s+\d[\d .]*[.,]\d{2}\s*%?)*)\s*(?:€|EUR)?$`, "i");
  let last: Line | null = null;
  let pending: Line | null = null;
  let pendingLabel: Line | null = null;
  let pendingNotes = 0;
  for (const rawLine of text.split("\n")) {
    // Intitulés de section collés à la 1re ligne article (« Recherche libre ECD-FR-016 … ») : ignorés.
    const line = rawLine.replace(/^\s*(?:recherche libre|articles?|pi[eè]ces?)\s*[:\-]?\s+(?=[A-Z0-9])/i, "");
    if (pending) {
      const pr = new RegExp(String.raw`^(?:\(?(\d{5,6})\)?\s+)?${MONEY}\s*(?:€|EUR)?(?:\s+${MONEY}\s*(?:€|EUR)?)?$`, "i").exec(line.trim());
      const p = pending;
      // Ligne d'annotation sous la désignation (« immat: … - or: … », repère) : le bloc reste ouvert.
      const isNote = !pr && pendingNotes < 2 && line.trim() && !/^\d{1,3}\s+[A-Z0-9][A-Z0-9.\-/]{3,}\s/i.test(line.trim()) && !/total|tva|frais|port\b/i.test(line);
      if (isNote) { pendingNotes += 1; continue; }
      pending = null;
      pendingNotes = 0;
      if (pr) {
        const unit = money(pr[2]);
        last = { ...p, unit_price: unit, amount: money(pr[3]) ?? (unit != null && p.quantity != null ? Math.round(unit * p.quantity * 100) / 100 : null), isolated_number: pr[1] ?? null };
        out.push(last);
        continue;
      }
    }
    if (pendingLabel) {
      const label = line.trim();
      const isLabel = label.length >= 3 && /[A-Za-zÀ-ÿ]{3}/.test(label) && !/^(?:immat|o\.?r\.?|total|tva|frais|port|sous-total)\b/i.test(label);
      if (isLabel) {
        last = { ...pendingLabel, label };
        out.push(last);
        pendingLabel = null;
        continue;
      }
      pendingLabel = null;
    }
    // Certains PDF natifs extraient la première désignation sur la ligne suivante :
    // « 1 557119W 24,51 24,51 » puis « Support pare-chocs avant droit ».
    const qtyRefPrices = new RegExp(String.raw`^(\d{1,3}(?:[.,]\d{1,2})?)\s+(${REF})\s+(${MONEY})\s*(?:€|EUR)?(?:\s+(${MONEY})\s*(?:€|EUR)?)?$`, "i").exec(line.trim());
    if (qtyRefPrices && /\d/.test(qtyRefPrices[2]!)) {
      const qty = qtyOf(qtyRefPrices[1]!);
      if (qty != null) {
        pendingLabel = {
          reference: qtyRefPrices[2]!.toUpperCase(),
          label: null,
          quantity: qty,
          unit_price: money(qtyRefPrices[3]),
          amount: money(qtyRefPrices[4]) ?? null,
        };
        continue;
      }
    }
    const bare = /^(\d{1,3})\s+([A-Z0-9][A-Z0-9.\-/]{3,})\s+([^\d€]*[A-Za-zÀ-ÿ]{3}[^€]*?)$/i.exec(line.trim());
    if (bare && /\d/.test(bare[2]!) && !new RegExp(MONEY).test(bare[3]!)) {
      const qty = qtyOf(bare[1]!);
      if (qty != null) { pendingNotes = 0; pending = { reference: bare[2]!.toUpperCase(), label: bare[3]!.trim(), quantity: qty, unit_price: null, amount: null }; continue; }
    }
    const iso = /^\(?\s*(\d{5})\s*\)?$/.exec(line.trim());
    if (iso && last && !last.isolated_number) { last.isolated_number = iso[1]!; continue; }
    // Colonnes techniques en tête (position, n° de colis… « 55 1 ECD-FR-016 … ») : ignorées si le reste est une ligne article.
    const lead = /^\s*(?:\d{1,3}\s+){1,2}(?=\S)/.exec(line);
    const stripped = lead ? line.slice(lead[0].length) : null;
    const m0 = refFirst.exec(line);
    const ms = stripped ? refFirst.exec(stripped) : null;
    // Une ligne « Qté Réf … » reste lue par la présentation quantité d'abord (jamais dépouillée de sa quantité).
    const m = m0 ?? (ms && !qtyFirst.test(line) ? ms : null);
    if (m && /\d/.test(m[1]!) && !NOT_REF.test(m[1]!)) {
      const qty = qtyOf(m[3]!);
      if (qty != null) {
        last = { reference: m[1]!.toUpperCase(), label: m[2]!.trim() || null, quantity: qty, unit_price: money(m[4]), amount: money(m[5]) ?? null };
        out.push(last);
        continue;
      }
    }
    const q = qtyFirst.exec(line);
    if (q && /\d/.test(q[2]!) && /[A-Za-zÀ-ÿ]{3}/.test(q[3]!)) {
      const qty = qtyOf(q[1]!);
      if (qty != null) {
        const nums = [money(q[4]), ...[...(q[5] ?? "").matchAll(new RegExp(MONEY, "g"))].map((x) => money(x[1]))].filter((n): n is number => n != null);
        const unit = nums[0] ?? null;
        // Montant HT de ligne = PU × qté quand il figure parmi les colonnes ; sinon dernier montant.
        const ht = nums.find((n, i) => i > 0 && unit != null && Math.abs(n - unit * qty) < 0.02) ?? (nums.length > 1 ? nums.at(-1)! : unit != null ? Math.round(unit * qty * 100) / 100 : null);
        // « 208 A09670R … 951,37 951,37 » : l'entier de tête est le début de la référence quand seul « quantité 1 » vérifie PU = montant.
        const headIsRef = isSplitRefHead(q[1], q[2]) && unit != null && nums.length > 1 && Math.abs(nums.at(-1)! - unit) <= 0.02 && !nums.some((n, i) => i > 0 && Math.abs(n - unit * qty) < 0.02);
        last = headIsRef
          ? { reference: `${q[1]}${q[2]}`.toUpperCase(), label: q[3]!.trim() || null, quantity: 1, unit_price: unit, amount: nums.at(-1)! }
          : { reference: q[2]!.toUpperCase(), label: q[3]!.trim() || null, quantity: qty, unit_price: unit, amount: ht };
        out.push(last);
        continue;
      }
    }
    if (line.trim()) last = iso ? last : null;
  }
  return out;
}

const LEGAL = /\b(S\.?L\.?U?|S\.?A\.?S?U?|S\.?A\.?R\.?L|EURL|SNC|GMBH|S\.?P\.?A|S\.?R\.?L|B\.?V|LTD|LIMITED|INC|SE|AG|KG)\.?$/i;

/** Émetteur lu dans l'en-tête quand aucune fiche connue ne correspond (raison sociale avec forme juridique). */
export function headerSupplierName(text: string): string | null {
  const head = cleanText(text).split("\n").slice(0, 8);
  for (const l of head) {
    const v = l.replace(/\s{2,}/g, " ").trim();
    if (v.length < 4 || v.length > 60 || /\d{3,}|@|facture|commande|devis|livraison/i.test(v)) continue;
    if (LEGAL.test(v) && !isGarageName(v)) return v.toUpperCase();
  }
  return footerSupplierName(text);
}

/**
 * Raison sociale ailleurs dans le document (pied de page « OSKARBI AUTO SL · adresse · CP ville ») :
 * segments séparés par « · • | – », forme juridique en fin de segment, jamais le garage.
 */
export function footerSupplierName(text: string): string | null {
  const lines = cleanText(text).split("\n");
  for (const l of [...lines].reverse()) {
    for (const seg of l.split(/\s*[·•|–—]\s*/)) {
      const v = seg.replace(/\s{2,}/g, " ").trim();
      if (v.length < 4 || v.length > 60 || /\d{3,}|@|facture|commande|devis|livraison|adresse|total|t\.?v\.?a/i.test(v)) continue;
      if (v.split(" ").length < 2 || !LEGAL.test(v) || isGarageName(v)) continue;
      return v.toUpperCase();
    }
  }
  return null;
}

/**
 * Date de commande : libellé explicite (« Date de commande », « Commandé le ») d'abord ; sinon la colonne
 * « Date » d'un tableau d'en-tête (1re date de la ligne suivante) ; sinon 1re date hors « Payée le / échéance / livraison ».
 */
export function orderDate(raw: string): string | null {
  const text = cleanText(raw);
  const lab = /(?:date\s*(?:de\s*(?:la\s*)?)?commande|command[ée]e?\s+le)\s*[:.]?\s*(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4})/i.exec(text);
  if (lab) return isoDate(lab[1]);
  const lines = text.split("\n");
  for (let i = 0; i < lines.length - 1; i++) {
    if (!/^date\b/i.test(lines[i]!)) continue;
    const first = /^(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4})/.exec(lines[i + 1]!);
    if (first) return isoDate(first[1]);
  }
  const masked = text.replace(/(?:pay[ée]e?\s+le|r[ée]gl[ée]e?\s+le|[ée]ch[ée]ance|livr[ée]e?\s+le|livraison(?:\s+pr[ée]vue)?)\s*[:.]?\s*\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}/gi, "");
  return isoDate(masked);
}

/** Coordonnées de l'émetteur (en-tête, avant les adresses client) : TVA, SIRET, téléphone, e-mail, site. */
export function headerSupplierInfo(text: string): Record<string, string> | null {
  const lines = cleanText(text).split("\n");
  const stop = lines.findIndex((l) => /adresse|livr[ée]|factur[ée] [àa]|client|exp[ée]dition/i.test(l));
  const head = lines.slice(0, stop > 0 ? stop : 10).join("\n");
  const out: Record<string, string> = {};
  const vat = /\b(FR\s?[0-9A-Z]{2}\s?\d{9}|(?:ES|DE|IT|BE|PT|NL|LU)\s?[A-Z0-9]{8,12})\b/.exec(head);
  if (vat) out["vat_number"] = vat[1]!.replace(/\s/g, "");
  const siret = /\b(\d{3}\s?\d{3}\s?\d{3}(?:\s?\d{5})?)\b/.exec(head.replace(/t[ée]l[^\n]*/gi, "").replace(/[^\n]*(?:commande|facture|livraison|colisage|r[ée]f[ée]rence|date)[^\n]*/gi, ""));
  if (siret && !out["vat_number"]) out["siret"] = siret[1]!.replace(/\s/g, "");
  const tel = /t[ée]l[a-z.]*\s*:?\s*([+0-9][0-9 .]{8,18}\d)/i.exec(head);
  if (tel && !isGaragePhone(tel[1]!)) out["phone"] = tel[1]!.trim();
  const mail = /[\w.+-]+@[\w-]+\.[\w.]+/.exec(head);
  if (mail && !isGarageEmail(mail[0])) out["email"] = mail[0].toLowerCase();
  const web = /\b(?:www\.)[\w-]+\.[a-z.]{2,}/i.exec(head);
  if (web) out["website"] = web[0].toLowerCase();
  return Object.keys(out).length ? out : null;
}

/**
 * Tous les identifiants étiquetés du document (Transaction, Commande, Cde, BL, Facture, Réf. commande, Votre réf…).
 * Aucun n'est présumé être LE n° de commande : le rapprochement les compare tous à la commande.
 */
export function refCandidates(raw: string): string[] {
  const text = cleanText(raw);
  const re = /(?:transaction|commande(?:\s+(?:web|internet|en ligne|client|fournisseur))?|cde|bon de livraison|\bb\.?l\.?|facture|r[ée]f(?:[ée]rence)?\.?\s*(?:commande|client)?|votre\s+r[ée]f[a-z.]*|n[°o]\s*(?:de\s*)?(?:pi[eè]ce|document))\s*(?:n[°o]\.?|num[ée]ro)?\s*[:#]?\s*\**\s*([A-Z]{0,3}\d[A-Z0-9\-/]{4,})/gi;
  const out = new Set<string>();
  for (const m of text.matchAll(re)) {
    const v = m[1]!.toUpperCase().replace(/[-/]+$/, "");
    if (/\d{4,}/.test(v) && !findFrenchPlate(v)) out.add(v);
  }
  return [...out].slice(0, 12);
}

/**
 * Repères OR multiples d'un champ « Référence / Repère / Mes références / Dossier / OR » :
 * « Référence : 16952 17072 » => ["16952", "17072"]. Une commande fournisseur peut servir plusieurs OR.
 * N'accepte que des nombres de 5-6 chiffres, jamais le n° de commande/document ni une plaque.
 */
export function orNumbersFromText(raw: string, exclude: (string | null | undefined)[] = []): string[] {
  const text = cleanText(raw);
  const ex = new Set(exclude.map((v) => (v ?? "").replace(/\D/g, "")).filter(Boolean));
  // Chaque repère est borné (jamais le préfixe d'une référence longue) ; plusieurs repères exigent un séparateur réel.
  const re = /(?:^|[^a-z])(?:r[ée]f[ée]rences?|r[ée]f\.?|rep[eè]res?(?:\s+commande)?|mes\s+r[ée]f[ée]rences|votre\s+r[ée]f[a-z.]*|dossiers?|\bO\.?R\.?s?\b)\s*(?:client)?\s*(?:n[°o]s?\.?)?\s*[:#.]?\s*(?<![\d])(\d{5,6}(?:(?:\s*(?:[,;/+&]|et|-)\s*|\s+)\d{5,6})*)(?![\d.,])/gi;
  const out: string[] = [];
  for (const m of text.matchAll(re)) {
    for (const n of m[1]!.match(/\d{5,6}/g) ?? []) if (!ex.has(n) && !out.includes(n)) out.push(n);
  }
  // Annotation « Commande *immat // modèle // 50912 » (CAZES) : segment purement numérique 5-6 chiffres
  // séparé par « // » après « Commande ». Jamais le n° BL (« BL 432112 ») ni le n° client.
  for (const m of text.matchAll(/commande\s*[:#*]*\s*([^\n]*\/\/[^\n]*)/gi)) {
    for (const seg of m[1]!.split(/\/\//)) {
      const n = seg.replace(/[*\s]/g, "");
      if (/^\d{5,6}$/.test(n) && !ex.has(n) && !out.includes(n)) out.push(n);
    }
  }
  return out.slice(0, 8);
}

/**
 * PA net vs prix client : les montants HT non libellés (colonne net) deviennent le PA
 * seulement si, pour toutes les lignes, leur somme retombe sur le total HT du document.
 */
export function resolveNetPrices(lines: Line[], totalHt: number | null): Line[] {
  const useNet = totalHt != null && lines.length > 0 && lines.every((l) => l.net_price != null)
    && Math.abs(lines.reduce((s, l) => s + (l.net_price ?? 0) * (l.quantity ?? 1), 0) - totalHt) <= 0.02;
  return lines.map(({ net_price, ...l }) => (useNet ? { ...l, unit_price: net_price ?? l.unit_price } : l));
}

/* ------------------- Template Renault « Détail de commande » ------------------- */

export function isRenaultOrderDetail(raw: string): boolean {
  const t = cleanText(raw);
  return /d[ée]tail\s+de\s+(?:la\s+)?commande/i.test(t) && /distributeur/i.test(t) && /^r[ée]f\.?\s*:/im.test(t);
}

/** Labels Renault : PDF.js peut concaténer les colonnes ; on remet chaque libellé connu en début de ligne. */
const RENAULT_LABELS = /\s+(?=(?:r[ée]f\s*:|stock\s*:|qt[ée]\s*:|prix\s+client|mode\s+de\s+livraison|en\s+cours\s+de\s+validation|informations\b|command[ée]\s+par|n[°o]\s*client|distributeur\b|compte\s+de\s+facturation|contact\b|t[ée]l[ée]phone\b|e-?mail\b|adresse\s+de\s+facturation|adresse\b|code\s+postal|ville\b|pays\b|total\b|t\.?v\.?a\s*:|plaque\s+d|rep[èe]re\s+commande|statut\s*:|client\s*:(?!\s*\d)|date\s*:))/gi;
export function splitRenaultColumns(text: string): string {
  return text.split("\n").map((l) => l.replace(RENAULT_LABELS, "\n")).join("\n");
}
const RENAULT_STOP = /\b(?:compte\s+de\s+facturation|contact|t[ée]l[ée]phone|e-?mail|adresse|code\s+postal|ville|pays|total|n[°o]\s*client|command[ée]\s+par)\b.*$/i;
/** Valeur du champ « Distributeur » (même ligne ou suivante), coupée au libellé suivant ; jamais la ville / adresse. */
export function renaultDistributor(rows: string[]): string | null {
  for (let i = 0; i < rows.length; i += 1) {
    const m = /distributeur\s*:?\s*(.*)$/i.exec(rows[i]!);
    if (!m) continue;
    for (const cand of [m[1] ?? "", rows[i + 1] ?? ""]) {
      if (/^\s*(?:compte|contact|adresse|ville|code postal|pays|t[ée]l)/i.test(cand)) continue;
      const v = cand.replace(RENAULT_STOP, "").replace(/\s+/g, " ").trim();
      if (v.length >= 3 && /[A-Za-z]{3}/.test(v) && !isGarageName(v)) return v.toUpperCase();
    }
  }
  return null;
}

const HT_AMOUNT = /(\d{1,5}(?:[ .]\d{3})*[.,]\d{2})\s*(?:€|EUR)?\s*H\.?\s?T\.?/gi;

/**
 * Parser dur du bon de commande Renault (portail « Détail de commande ») :
 * fournisseur = champ Distributeur (jamais la ville de facturation du garage) ;
 * chaque bloc « Réf : » -> réf, désignation, qté, PA HT = montant HT de droite (jamais le Prix client) ;
 * somme des PA contrôlée contre le Total HT ; ligne incomplète = anomalie, jamais de ligne vide.
 * Retourne null si le template n'est pas reconnu ou ne donne aucune ligne (repli générique / IA).
 */
export function renaultOrderDetailRules(raw: string): Fields | null {
  if (!isRenaultOrderDetail(raw)) return null;
  const text = joinRenaultSuffix(splitRenaultColumns(cleanText(raw)));
  const rows = text.split("\n").map((r) => r.trim()).filter(Boolean);
  const valueOf = (label: RegExp): string | null => {
    for (let i = 0; i < rows.length; i += 1) {
      const m = new RegExp(`^${label.source}\\s*:?\\s*(.*)$`, "i").exec(rows[i]!);
      if (m) return (m[1]?.trim() || rows[i + 1]?.trim() || null);
    }
    return null;
  };
  const supplier = renaultDistributor(rows);
  const orderNo = /commande\s*n[°o]?\.?\s*:?\s*(\d{6,10})/i.exec(text)?.[1] ?? null;
  const repere = valueOf(/rep[èe]re\s+(?:de\s+)?commande/);
  const or_number = repere && /^\d{4,7}$/.test(repere.replace(/\s/g, "")) ? repere.replace(/\s/g, "") : null;
  const plateRaw = valueOf(/(?:plaque|immatriculation)/);
  const plate = plateRaw ? findFrenchPlate(plateRaw) : null;
  const plateRow = rows.findIndex((r) => /plaque|immatriculation/i.test(r));
  const vehicle_label = valueOf(/v[ée]hicule/) ?? (plateRow >= 0 && /^(RENAULT|DACIA|ALPINE|NISSAN)\b/.test(rows[plateRow + 1] ?? "") ? rows[plateRow + 1]! : null);
  const dateRaw = valueOf(/date(?:\s+de\s+commande)?/);
  const document_date = isoDate(dateRaw ?? "") ?? isoDate(text);
  const deliveryRaw = valueOf(/(?:date\s+de\s+)?livraison\s+pr[ée]vue/);
  const expected_delivery_date = deliveryRaw ? isoDate(deliveryRaw) : null;
  const status = valueOf(/statut/);
  const account = valueOf(/compte\s+de\s+facturation/);
  const starts = rows.map((r, i) => (/^r[ée]f\.?\s*:/i.test(r) ? i : -1)).filter((i) => i >= 0);
  const endAll = rows.findIndex((r, i) => i > (starts[starts.length - 1] ?? 0) && /^(total|distributeur|compte de facturation|adresse de facturation)\b/i.test(r));
  const lines: Line[] = [];
  const anomalies: string[] = [];
  starts.forEach((start, n) => {
    const end = starts[n + 1] ?? (endAll > start ? endAll : rows.length);
    const head = joinBlockRef(rows[start]!);
    const reference = /^r[ée]f\.?\s*:\s*([A-Z0-9][A-Z0-9.\-/]{3,})/i.exec(head)?.[1]?.toUpperCase() ?? null;
    const block = rows.slice(start + 1, end);
    const joined = [head.replace(/^r[ée]f\.?\s*:\s*[A-Z0-9.\-/]+/i, ""), ...block].join("\n");
    const metaAt = block.findIndex((v) => /^(stock|qt[ée]|quantit|prix|mode\s*de\s*livraison|en\s*cours|statut|disponib)/i.test(v));
    // Désignation : uniquement avant le premier libellé de colonne (Stock, Qté, Prix client, Mode de livraison…).
    const label = [head.replace(/^r[ée]f\.?\s*:\s*[A-Z0-9.\-/]+\s*/i, ""), ...(metaAt >= 0 ? block.slice(0, metaAt) : block)]
      .map((v) => v.replace(/\d{1,5}(?:[ .]\d{3})*[.,]\d{2}\s*(?:€|EUR)?\s*(?:H\.?\s?T\.?|T\.?T\.?C\.?)?/gi, " ").replace(/\s{2,}/g, " ").replace(/[\s:]+$/, "").trim())
      .find((v) => v.length >= 2 && /[A-Za-zÀ-ÿ]{2}/.test(v) && !BLOCK_META.test(v) && !/^(prix|qt|quantit|statut|stock|disponib)/i.test(v)) ?? null;
    const qtyRaw = /(?:qt[ée]|quantit[ée])\s*:?\s*(\d{1,3}(?:[.,]\d{1,2})?)/i.exec(joined)?.[1] ?? null;
    const quantity = qtyRaw ? qtyOf(qtyRaw) : null;
    // Montants HT du bloc ; celui qui suit « Prix client » est le prix de vente, jamais le PA.
    const clientIdx = joined.search(/prix\s+(?:client|public)/i);
    const hts = [...joined.matchAll(HT_AMOUNT)].map((m) => ({ v: money(m[1]!), at: m.index ?? 0 }));
    const clientHt = clientIdx >= 0 ? hts.find((h) => h.at > clientIdx) ?? null : null;
    const pa = [...hts].reverse().find((h) => h !== clientHt && h.v != null)?.v ?? null;
    if (!reference && !label) return;
    const ref = reference ?? "";
    const missing = [!reference ? "référence" : "", !label ? "désignation" : "", quantity == null ? "quantité" : "", pa == null ? "PA HT" : ""].filter(Boolean);
    if (missing.length) anomalies.push(`Ligne ${n + 1}${ref ? ` (${ref})` : ""} incomplète : ${missing.join(", ")} à corriger`);
    lines.push({ reference: ref, label, quantity, unit_price: pa, amount: pa != null && quantity != null ? Math.round(pa * quantity * 100) / 100 : null });
  });
  if (!lines.length) return null;
  const totalHt = lastMoneyOnLines(text, /total\s*h\.?\s?t/i);
  const sum = Math.round(lines.reduce((t, l) => t + (l.amount ?? 0), 0) * 100) / 100;
  const control_alerts = [...anomalies];
  if (totalHt != null && Math.abs(sum - totalHt) > 0.02) control_alerts.push(`Écart de contrôle : somme des PA ${sum.toFixed(2).replace(".", ",")} € ≠ Total HT ${totalHt.toFixed(2).replace(".", ",")} €`);
  if (!supplier) control_alerts.push("Distributeur illisible : fournisseur à choisir");
  return {
    template: "renault_detail_commande",
    doc_kind: "commande",
    supplier,
    supplier_info: supplier ? { name: supplier } : null,
    order_reference: orderNo,
    document_number: orderNo,
    document_date,
    order_date: document_date,
    expected_delivery_date,
    order_status: status,
    billing_account: account,
    or_number,
    or_numbers: or_number ? [or_number] : [],
    plate,
    plate_printed: !!plate,
    vehicle_label,
    lines,
    line_quality: control_alerts.length ? null : "complete",
    control_alerts,
    total_ht: totalHt ?? sum,
    vat_amount: lastMoneyOnLines(text, /^t\.?v\.?a\b/i),
    total_ttc: lastMoneyOnLines(text, /total\s*t\.?t\.?c/i),
    currency: "EUR",
    quality_score: 6,
  };
}

/* ------------- Template commande Logiweb (DISTRI CASH…) : en-tête Numéro/Date/Client/Référence/Immat ------------- */

export function isLogiwebOrder(raw: string): boolean {
  const t = cleanText(raw);
  return /num[ée]ro\s+date\s+client\s+r[ée]f[ée]rence\s+immatriculation/i.test(t) && /\bquantit[ée]\s+d[ée]signation\b/i.test(t) && /prix\s+net/i.test(t);
}

/** Ligne article Logiweb : « 2 16764 - DÉSIGNATION 80,50 35.2 % 52,16 104,32 1 ». PA = Prix Net unitaire, jamais le Montant HT. */
const LOGIWEB_LINE = /^(\d{1,4}(?:[.,]\d{1,2})?)\s+([A-Z0-9][A-Z0-9.\/]*)\s+-\s+(.+?)\s+(\d{1,6},\d{2})\s+(?:(\d{1,2}(?:[.,]\d{1,2})?)\s*%\s+)?(\d{1,6},\d{2})\s+(\d{1,6},\d{2})(?:\s+\d)?\s*$/;

export function logiwebOrderRules(raw: string): Fields | null {
  if (!isLogiwebOrder(raw)) return null;
  const rows = cleanText(raw).split("\n").map((r) => r.replace(/\s+/g, " ").trim()).filter(Boolean);
  const head = rows.findIndex((r) => /num[ée]ro\s+date\s+client/i.test(r));
  const body = rows.findIndex((r, i) => i > head && /quantit[ée]\s+d[ée]signation/i.test(r));
  // Bloc d'en-tête : valeurs entre la ligne de libellés et « Quantité Désignation ».
  const zone = rows.slice(head + 1, body).filter((r) => !/^(etabli|edit[ée]|kms)/i.test(r));
  let document_date: string | null = null; let orderNo: string | null = null; let client: string | null = null;
  let plate: string | null = null; const others: string[] = [];
  for (const r of zone) {
    const dm = /(\d{2}\/\d{2}\/\d{4})/.exec(r);
    if (dm && !document_date) {
      document_date = isoDate(dm[1]!);
      orderNo = /(\d{6,10})\s+\d{2}\/\d{2}\/\d{4}/.exec(r)?.[1] ?? null;
      client = /\d{2}\/\d{2}\/\d{4}\s+(\d{3,7})\b/.exec(r)?.[1] ?? null;
      const tail = r.replace(/^.*?\d{2}\/\d{2}\/\d{4}\s*(?:\d{3,7}\b)?/, "");
      others.push(...tail.split(" ").filter(Boolean));
      others.push(...r.replace(/\d{2}\/\d{2}\/\d{4}.*$/, "").split(" ").filter((t) => t !== orderNo && !/^commande$/i.test(t)));
      continue;
    }
    for (const t of r.split(" ")) {
      if (/^commande$/i.test(t)) continue;
      const p = findFrenchPlate(t);
      if (p && !plate) { plate = p; continue; }
      others.push(t);
    }
  }
  const reference = others.find((t) => /^\d{3,8}$/.test(t) && t !== orderNo && t !== client) ?? null;
  const origin = /origine\s+cde\s*:\s*([A-Z0-9][\w-]*)/i.exec(rows.join("\n"))?.[1]?.toUpperCase() ?? null;
  const lines: Line[] = [];
  const anomalies: string[] = [];
  const end = rows.findIndex((r, i) => i > body && /^(tva\s+base|informations\s+d|total\b)/i.test(r));
  for (const r of rows.slice(body + 1, end > body ? end : rows.length)) {
    const m = LOGIWEB_LINE.exec(r);
    if (!m) continue;
    const quantity = qtyOf(m[1]!);
    const net = money(m[6]!); const amount = money(m[7]!);
    lines.push({ reference: m[2]!.toUpperCase(), label: m[3]!.trim(), quantity, unit_price: net, amount });
    if (quantity != null && net != null && amount != null && Math.abs(quantity * net - amount) > 0.02) anomalies.push(`Ligne ${m[2]} : ${quantity} × ${m[6]} ≠ ${m[7]} à vérifier`);
  }
  if (!lines.length) return null;
  // Pied : ligne où Total HT + Total TVA = Total TTC (les autres lignes TVA sont base/taux/montant).
  let total_ht: number | null = null, vat_amount: number | null = null, total_ttc: number | null = null;
  const foot = rows.findIndex((r) => /total\s+ht.*total\s+ttc/i.test(r));
  for (const r of foot >= 0 ? rows.slice(foot + 1) : []) {
    const v = r.split(" ").filter((t) => /^\d{1,7},\d{2}$/.test(t)).map((x) => money(x)!);
    for (let i = 0; i + 2 < v.length; i += 1) {
      if (Math.abs(v[i]! + v[i + 1]! - v[i + 2]!) <= 0.02) { total_ht = v[i]!; vat_amount = v[i + 1]!; total_ttc = v[v.length - 1]!; break; }
    }
    if (total_ht != null) break;
  }
  const sum = Math.round(lines.reduce((t, l) => t + (l.amount ?? 0), 0) * 100) / 100;
  const control_alerts = [...anomalies];
  if (total_ht != null && Math.abs(sum - total_ht) > 0.02) control_alerts.push(`Écart de contrôle : somme des lignes ${sum.toFixed(2).replace(".", ",")} € ≠ Total HT ${total_ht.toFixed(2).replace(".", ",")} €`);
  const supplierRaw = rows[0] && /[A-Za-z]{3}/.test(rows[0]) && !isGarageName(rows[0]) ? rows[0].toUpperCase() : null;
  return {
    template: "logiweb_commande",
    doc_kind: "commande",
    supplier: supplierRaw,
    supplier_info: supplierRaw ? { name: supplierRaw } : null,
    supplier_client_number: client,
    order_origin: origin,
    order_reference: orderNo,
    document_number: orderNo,
    document_date,
    order_date: document_date,
    // Repère document : proposé comme n° de dossier (rapprochement OR), jamais créé comme OR officiel.
    customer_reference: reference,
    document_reference: reference,
    or_number: reference,
    or_numbers: reference ? [reference] : [],
    plate,
    plate_printed: !!plate,
    lines,
    line_quality: control_alerts.length ? null : "complete",
    control_alerts,
    total_ht: total_ht ?? sum,
    vat_amount,
    total_ttc,
    currency: "EUR",
    quality_score: 6,
  };
}

/**
 * Section « Références en attente / Reliquat / Reste à livrer » (titre seul sur sa ligne) : ces articles ne sont ni livrés
 * ni facturés. Les lignes qui suivent sont retirées jusqu'au bloc des totaux, au pied de page ou à un saut de page.
 */
const PENDING_HEAD = /^\s*(?:(?:r[ée]f[ée]rences?|pi[èe]ces?|articles?)\s+en\s+(?:attente|reliquat|commande)|reliquats?|reste\s+[àa]\s+livrer)\s*:?\s*$/i;
const PENDING_END = /\b(?:total|montant|net\s+[àa]\s+payer|port|t\.?v\.?a|paiement|r[èe]glement)\b|\f/i;
export function dropPendingSections(text: string): string {
  if (!/en\s+(?:attente|reliquat|commande)|reliquat|reste\s+[àa]\s+livrer/i.test(text)) return text;
  const out: string[] = [];
  let skipping = false;
  for (const row of text.split("\n")) {
    if (PENDING_HEAD.test(row)) { skipping = true; continue; }
    if (skipping && PENDING_END.test(row)) skipping = false;
    if (!skipping) out.push(row);
  }
  return out.join("\n");
}

export function purchaseRules(rawText: string, ctx: RuleContext = {}): Fields {
  const raw = dropPendingSections(joinRenaultSuffix(rawText));
  const renault = renaultOrderDetailRules(raw);
  if (renault) return renault;
  const logiweb = logiwebOrderRules(raw);
  if (logiweb) return logiweb;
  const text = cleanText(raw);
  const low = text.toLowerCase();
  const doc_kind = /facture/.test(low) && !/bon de livraison/.test(low)
    ? "facture"
    : /bon de livraison|\bb\.?l\.?\b/.test(low)
      ? "bl"
      : /commande|confirmation/.test(low)
        ? "commande"
        : null;
  const secondary_refs = secondaryBlRefs(text);
  const labelledBl = doc_kind === "bl" ? labelledDeliveryNote(text) : doc_kind === "facture" ? labelledInvoice(text) : null;
  const rawDocNumber = labelledBl?.number ?? firstMatch(text.replace(/\*{1,3}\s*B\.?L\.?[^\n]*\*{0,3}/gi, " "), [
    /(?:facture|bon de livraison|\bB\.?L\.?|n°\s*(?:de\s*)?(?:document|pi[eè]ce))\s*(?:n[°o]\.?|num[ée]ro)?\s*[:#]?\s*([A-Z]{0,3}\d[A-Z0-9\-/]{3,})/i,
  ]);
  const docNumber = rawDocNumber && !/^\d{1,2}[/.\-]\d{1,4}([/.\-]\d{2,4})?$/.test(rawDocNumber) ? rawDocNumber : null;
  const order_reference = firstMatch(text, [/commande\s*(?:web|internet|en ligne|client|fournisseur)?\s*(?:n[°o]\.?|num[ée]ro)?\s*[:#]?\s*\**\s*([A-Z0-9][A-Z0-9\-]{4,})/i]);
  const plate = findFrenchPlate(text);
  const orRaw = firstMatch(text, [OR_LABEL, /\bO\.?R\.?(?:\s*n[°o])?\s*[:#.]\s*(\d{4,7})\b/i]);
  const lines = resolveNetPrices(parseItemLines(text), lastMoneyOnLines(text, /total\s*h\.?t|net\s*h\.?t|montant\s*h\.?t/i));
  const visibleBlocks = [...text.matchAll(/^r[ée]f\.?\s*:\s*[A-Z0-9][A-Z0-9.\-/]{3,}/gim)].length;
  // Une immatriculation lue après « Commande » (annotation CAZES) n'est jamais un n° de commande.
  const orderRef = order_reference && /\d/.test(order_reference) && !findFrenchPlate(order_reference) ? order_reference : null;
  const or_numbers = orNumbersFromText(text, [orderRef, docNumber]);
  const orSingle = plate && orRaw && findFrenchPlate(orRaw) ? null : orRaw;
  const totalHt = lastMoneyOnLines(text, /total\s*h\.?t|net\s*h\.?t|montant\s*h\.?t/i);
  const vat = lastMoneyOnLines(text, /\bt\.?v\.?a\b/i);
  const totalTtc = lastMoneyOnLines(text, /t\.?t\.?c|net\s*[àa]\s*payer|^total\s+(?!h\.?t)\d/i);
  const supplier = detectSupplier(text, ctx.suppliers) ?? headerSupplierName(text);
  const parsedOrderDate = doc_kind === "facture" ? (/date\s*(?:de\s*)?commande|command[ée]e?\s+le/i.test(text) ? orderDate(text) : null) : orderDate(text);
  const suspects = purchaseSuspects(text, { lines, plate, or_number: orSingle ?? or_numbers[0] ?? null });
  const qualityScore = (orderRef ? 1 : 0) + (parsedOrderDate ? 1 : 0) + (supplier ? 1 : 0) + (orSingle || or_numbers.length || plate ? 1 : 0) + (lines.length ? 2 : 0);
  return {
    doc_kind,
    or_numbers: orSingle && !or_numbers.includes(orSingle) && /^\d{5,6}$/.test(orSingle) ? [orSingle, ...or_numbers] : or_numbers,
    ref_candidates: refCandidates(text),
    supplier,
    supplier_info: headerSupplierInfo(text),
    document_number: docNumber,
    document_date: labelledBl?.date ?? documentDate(text),
    order_date: parsedOrderDate,
    delivery_note_number: doc_kind === "bl" ? docNumber : null,
    ...(secondary_refs.length ? { secondary_refs } : {}),
    invoice_number: doc_kind === "facture" ? docNumber : null,
    invoice_date: doc_kind === "facture" ? labelledBl?.date ?? documentDate(text) : null,
    order_reference: orderRef,
    or_number: orSingle ?? or_numbers[0] ?? null,
    plate,
    plate_printed: !!plate,
    lines,
    line_quality: lines.length > 0 && (!visibleBlocks || lines.length === visibleBlocks) ? "complete" : null,
    quality_score: qualityScore,
    total_ht: totalHt ?? (vat === 0 ? totalTtc : null),
    vat_amount: vat,
    total_ttc: totalTtc,
    shipping_ht: lastMoneyOnLines(text, /frais de port|\bport\b|transport|emballage/i),
    shipping_label: /^\s*((?:frais\s+de\s+)?(?:port|transport|livraison)[^\d€\n]*?)\s*:?\s*\d[\d .]*[.,]\d{2}/im.exec(text)?.[1]?.trim() ?? null,
    currency: "EUR",
    ...(suspects.length ? { _suspect: suspects } : {}),
  };
}

/* ------------------------------- Note de frais ----------------------------- */

export function expenseRules(raw: string): Fields {
  const text = cleanText(raw);
  const low = text.toLowerCase();
  const merchant = text.split("\n").find((l) => /[a-zA-Z]{3,}/.test(l) && !/ticket|re[çc]u|facture|bienvenue/i.test(l)) ?? null;
  const category = /gazole|diesel|sans plomb|sp ?9[58]|e10|carburant|litres?\b/.test(low)
    ? "carburant"
    : /p[ée]age|autoroute|vinci|sanef|aprr|asf\b/.test(low)
      ? "peage"
      : /parking|stationnement/.test(low)
        ? "parking"
        : /h[ôo]tel|nuit[ée]e|chambre/.test(low)
          ? "hotel"
          : /restaurant|brasserie|menu|couverts?|boisson/.test(low)
            ? "restaurant"
            : null;
  const vatRate = /(?:tva|t\.v\.a)\s*[:]?\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*%/i.exec(text)?.[1];
  const out: Fields = {
    merchant: merchant ? merchant.slice(0, 80) : null,
    date: isoDate(text),
    amount_ttc: lastMoneyOnLines(text, /total|t\.?t\.?c|[àa] payer|montant|carte|\bcb\b/i),
    vat_amount: lastMoneyOnLines(text, /\bt\.?v\.?a\b/i),
    vat_rate: vatRate ? money(vatRate.includes(",") || vatRate.includes(".") ? vatRate : `${vatRate},00`) : null,
    category,
    raw_text: text.split("\n").slice(0, 4).join("\n") || null,
  };
  return reconcileExpenseVat(out, text);
}

/**
 * Cohérence TVA d'un justificatif : taux ≠ montant.
 * - « TVA 20,00% = 4,79 » : 20 = taux, 4,79 = montant.
 * - montant égal au taux, ou supérieur/égal au TTC => rejeté.
 * - montant absent/rejeté mais TTC + taux fiables => TTC × taux / (100 + taux), arrondi centime.
 */
export function reconcileExpenseVat<T extends Record<string, unknown>>(f: T, text?: string | null): T {
  const n = (v: unknown) => (typeof v === "number" ? (Number.isFinite(v) ? v : null) : typeof v === "string" && v.trim() ? money(v) : null);
  const ttc = n(f["amount_ttc"]);
  let rate = n(f["vat_rate"]);
  let vat = n(f["vat_amount"]);
  let source = typeof f["vat_amount_source"] === "string" ? f["vat_amount_source"] : null;
  const printed = text
    ? [...text.matchAll(/t\.?v\.?a[^\n%]{0,12}?(\d{1,2}(?:[.,]\d{1,2})?)\s*%\s*(?:=|:)?\s*(\d+[.,]\d{2})/gi)]
        .map((m) => ({ rate: money(m[1]!), amount: money(m[2]!) }))
        .filter((line): line is { rate: number; amount: number } => line.rate != null && line.amount != null)
    : [];
  const existingLines = Array.isArray(f["vat_lines"]) ? f["vat_lines"] : [];
  const vatLines = existingLines.length ? existingLines : printed;
  const multiRate = hasMultipleExpenseVatRates({ ...f, vat_lines: vatLines });
  if (printed.length) {
    const printedRates = [...new Set(printed.map((line) => line.rate))];
    if (printedRates.length === 1) rate ??= printedRates[0]!;
    if (printedRates.length > 1) rate = null;
    const explicit = printedRates.length > 1
      ? Math.round(printed.reduce((sum, line) => sum + line.amount, 0) * 100) / 100
      : printed.at(-1)!.amount;
    // Le montant explicitement imprimé prime ; une valeur égale au taux est une confusion OCR connue.
    if (vat == null || source === "calculated" || (printedRates.length > 1 && source !== "ticket") || (printedRates.length === 1 && rate != null && Math.abs(vat - rate) < 0.005)) {
      vat = explicit;
      source = "ticket";
    }
  }
  if (multiRate) {
    rate = null;
    if (source === "calculated") vat = null;
  }
  if (rate != null && (rate < 0 || (rate !== 0 && !(EXPENSE_ORDINARY_VAT_RATES as readonly number[]).includes(rate)))) rate = null;
  if (vat != null && rate != null && Math.abs(vat - rate) < 0.005) {
    vat = null;
    source = null;
  }
  if (vat != null && ttc != null && vat >= ttc) {
    vat = null;
    source = null;
  }
  // Calcul théorique possible à taux unique seulement ; il est marqué pour confirmation, jamais présenté comme TVA lue.
  if (vat == null && ttc != null && rate != null && rate > 0 && (EXPENSE_ORDINARY_VAT_RATES as readonly number[]).includes(rate) && !multiRate) {
    vat = Math.round(((ttc * rate) / (100 + rate)) * 100) / 100;
    source = "calculated";
  }
  if (vat != null && source == null) source = "ticket";
  const rates = expenseVatRates({ ...f, vat_lines: vatLines });
  return {
    ...f,
    vat_amount: vat,
    vat_rate: rate,
    vat_amount_source: vat == null ? null : source,
    ...(vatLines.length ? { vat_lines: vatLines } : {}),
    ...(rates.length ? { vat_rates: rates } : {}),
  };
}

/* --------------------------- Atelier / véhicule ---------------------------- */

export function orOrPlateRules(raw: string): Fields {
  const text = cleanText(raw);
  const plate = findFrenchPlate(text);
  const or = firstMatch(text, [OR_LABEL]);
  return { or_number: or, plate };
}

/** Kilométrage plausible d'un compteur total (le trip/journalier < 100 km n'est pas un total fiable). */
export function plausibleMileage(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[\s.]/g, "")) : NaN;
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n);
  return r >= 100 && r < 1_500_000 ? r : null;
}

export function odometerRules(raw: string): Fields {
  const text = cleanText(raw);
  const vals = [...text.matchAll(/(\d[\d .]{2,8}\d)\s*km\b/gi)].map((m) => Number(m[1]!.replace(/\D/g, ""))).filter((n) => n >= 10 && n < 2_000_000);
  const best = plausibleMileage(vals.length ? Math.max(...vals) : null);
  return { mileage: best, unit: best ? "km" : null };
}

export function batteryRules(raw: string): Fields {
  const t = cleanText(raw).toUpperCase();
  const verdict = /REMPLACER|REPLACE|BAD|MAUVAIS/.test(t)
    ? "a_remplacer"
    : /RECHARG|SURVEILLER|WARN/.test(t)
      ? "a_surveiller"
      : /\bGOOD\b|\bBONNE?\b/.test(t)
        ? "bonne"
        : null;
  const volt = /(\d{1,2}[.,]\d{1,2})\s*V\b/.exec(t)?.[1];
  const ccas = [...t.matchAll(/(\d{2,4})\s*(?:A|CCA|EN)\b/g)].map((m) => Number(m[1]));
  const soh = /SOH\s*[:=]?\s*(\d{1,3})\s*%/.exec(t)?.[1];
  const soc = /SOC\s*[:=]?\s*(\d{1,3})\s*%/.exec(t)?.[1];
  return {
    verdict,
    voltage: volt ? money(volt.includes(",") || volt.includes(".") ? volt : `${volt},00`) : null,
    cca_measured: ccas[0] ?? null,
    cca_rated: ccas[1] ?? null,
    soh_pct: soh ? Number(soh) : null,
    soc_pct: soc ? Number(soc) : null,
  };
}

export function technicalControlRules(raw: string): Fields {
  const text = cleanText(raw);
  const due = firstMatch(text, [/(?:avant le|prochain(?:e)? (?:contr[ôo]le|visite)|validit[ée]|[ée]ch[ée]ance)[^\d]{0,30}(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4})/i]);
  const pol = firstMatch(text, [/pollution[^\d]{0,40}(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4})/i]);
  return { ct_due_date: isoDate(due), pollution_due_date: isoDate(pol), vehicle_kind: /\bVU\b|utilitaire|CTTE/i.test(text) ? "vu" : "vp" };
}

export function registrationRules(raw: string): Fields {
  const text = cleanText(raw);
  const a = firstMatch(text, [/\bA\.?\s*[:]?\s*([A-Z]{2}[\s-]?\d{3}[\s-]?[A-Z]{2})/]);
  const b = firstMatch(text, [/\bB\.?\s*[:]?\s*(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4})/]);
  return {
    plate: a ? formatPlate(a) : findFrenchPlate(text),
    vin: findVin(text),
    brand: firstMatch(text, [/\bD\.1\.?\s*[:]?\s*([A-Z][A-Z \-]{1,20})/]),
    model: firstMatch(text, [/\bD\.3\.?\s*[:]?\s*([A-Z0-9][A-Z0-9 \-]{1,25})/]),
    first_registration: isoDate(b),
    energy: firstMatch(text, [/\bP\.3\.?\s*[:]?\s*([A-Z]{2})\b/]),
  };
}

export function anyDocumentRules(raw: string): Fields {
  const text = cleanText(raw);
  const low = text.toLowerCase();
  const doc_kind = /certificat d'immatriculation|carte grise/.test(low)
    ? "carte_grise"
    : /ordre de r[ée]paration/.test(low)
      ? "or"
      : /rapport d'expertise/.test(low)
        ? "rapport_expertise"
        : /constat amiable/.test(low)
          ? "constat"
          : /facture/.test(low)
            ? "facture"
            : /devis/.test(low)
              ? "devis"
              : /bon de livraison/.test(low)
                ? "bl"
                : null;
  const km = odometerRules(text)["mileage"];
  return {
    doc_kind,
    plate: findFrenchPlate(text),
    vin: findVin(text),
    or_number: firstMatch(text, [OR_LABEL]),
    claim_number: firstMatch(text, [/sinistre\s*(?:n[°o]\.?)?\s*[:#]?\s*([A-Z0-9\-]{5,})/i]),
    mission_number: firstMatch(text, [/mission\s*(?:n[°o]\.?)?\s*[:#]?\s*([A-Z0-9\-]{5,})/i]),
    customer_email: /[\w.+-]+@[\w-]+\.[\w.]+/.exec(text)?.[0] ?? null,
    customer_phone: /(?:\+33|0)[1-9](?:[ .]?\d{2}){4}/.exec(text)?.[0] ?? null,
    mileage: km,
    document_date: isoDate(text),
  };
}

const CAR_BRANDS = ["ALFA ROMEO", "AUDI", "BMW", "CITROEN", "DACIA", "DS", "FIAT", "FORD", "HONDA", "HYUNDAI", "JEEP", "KIA", "LAND ROVER", "MAZDA", "MERCEDES", "MINI", "MITSUBISHI", "NISSAN", "OPEL", "PEUGEOT", "RENAULT", "SEAT", "SKODA", "SMART", "SUZUKI", "TESLA", "TOYOTA", "VOLKSWAGEN", "VW", "VOLVO", "IVECO", "LEXUS", "PORSCHE", "CUPRA", "MG"];

/** Téléphone français normalisé « 06 12 34 56 78 » ; mobile = 06/07. */
export function findFrenchPhones(text: string): { phone: string | null; mobile: string | null } {
  let phone: string | null = null;
  let mobile: string | null = null;
  for (const m of text.matchAll(/(?<!\d)(?:\+33\s?|0033\s?|0)([1-9])(?:[\s.-]?\d{2}){4}(?!\d)/g)) {
    const digits = m[0].replace(/\D/g, "").replace(/^(0033|33)/, "0");
    const d = digits.length === 9 ? `0${digits}` : digits;
    if (d.length !== 10) continue;
    if (isGaragePhone(d)) continue; // téléphone de l'en-tête du garage
    const f = d.replace(/(\d{2})(?=\d)/g, "$1 ");
    if (/^0[67]/.test(d)) mobile ??= f;
    else phone ??= f;
  }
  return { phone, mobile };
}

/** Lignes suivant un libellé (« Travaux demandés », « Demande client »…) jusqu'au prochain libellé. */
function blockAfter(lines: string[], label: RegExp, max = 8): string | null {
  const i = lines.findIndex((l) => label.test(l));
  if (i < 0) return null;
  const inline = lines[i]!.replace(label, "").replace(/^\s*[:\-]\s*/, "").trim();
  const out: string[] = inline && !isOrFreeTextForeign(inline) ? [inline] : [];
  for (const l of lines.slice(i + 1, i + 1 + max)) {
    if (/^(total|montant|signature|date|client|v[ée]hicule|kilom|immat|conseiller|r[ée]ception)/i.test(l) || /:\s*$/.test(l)) break;
    // Zonage strict : la première ligne étrangère (branding, bloc client, autre libellé) ferme la zone.
    if (isOrFreeTextForeign(l)) break;
    out.push(l);
  }
  return out.length ? out.join("\n") : null;
}

/** Zone stricte « Remarques du client » : jamais les blocs voisins ou le dessin carrosserie. */
function clientRemarksBlock(lines: string[]): string | null {
  const label = /remarques?\s+(?:du\s+)?client/i;
  const i = lines.findIndex((l) => label.test(l));
  if (i < 0) return null;
  const inline = lines[i]!.replace(label, "").replace(/^[\s:.\-–=]+/, "").trim();
  const out = inline ? [inline] : [];
  for (const line of lines.slice(i + 1, i + 6)) {
    if (/^(travaux|interventions?|montants?|signature|mentions?|conditions?|dessin|carrosserie|date|entr[ée]e|restitution|kilom|v[ée]hicule|client|conseiller)\b/i.test(line) || labelHits(line).length) break;
    out.push(line.trim());
  }
  const value = out.filter(Boolean).join("\n").trim();
  if (!value || value.length > 500 || !/[A-Za-zÀ-ÿ]{3}/.test(value) || /[{}<>]|(?:\b(?:page|total|tva|signature)\b.*){2}/i.test(value)) return null;
  return value;
}

/** Petites confusions OCR certaines dans une appellation véhicule. */
export function normalizeVehicleModel(v: string | null | undefined): string | null {
  let s = (v ?? "").trim().replace(/\s+/g, " ");
  if (!s) return null;
  s = s.replace(/\b([A-Z]{2,})1O(\d{2})\b/g, "$1 1.0 $2");
  return s;
}

/* ---------- OR Renault / WinMotor : libellés sémantiques d'abord ---------- */

const OR_LABELS: [string, RegExp][] = [
  // Variantes OCR tolérées : « Modile », « Mod1le », « Merque ».
  ["model", /mod[eèéi1l]le(?:\s+(?:du\s+)?v[ée]hicule)?/i],
  ["vehicle", /v[ée]hicule(?=\s*:)/i],
  ["brand", /\bm[ae]rque\b/i],
  ["plate", /\bimmat(?:riculation)?\b\.?/i],
  ["vin", /\bvin\b|n[°o]\s*(?:de\s*)?s[ée]rie/i],
  ["firstreg", /(?:date\s+(?:de\s+)?)?(?:1[eè]?re\s+mise en circulation|1[eè]?re\s+mec)/i],
  ["delivery", /date\s+(?:de\s+)?livraison/i],
  ["mileage", /kilom[ée]trage/i],
  ["tapv", /\btapv\b/i],
  ["account", /n[°o]\s*(?:de\s+)?compte(?:\s+client)?/i],
  ["mobile", /t[ée]l\.?\s*portable|\bportable\b|\bmobile\b/i],
  ["email", /\be-?mail\b/i],
  ["phone", /t[ée]l[ée]phone|\bt[ée]l\b\.?/i],
  ["vo", /derni[eè]re\s+vente\s+vo/i],
  ["entry", /\bentr[ée]e\b/i],
  ["restitution", /\brestitution\b/i],
  ["remark", /remarques?\s+client/i],
];

type Hit = { k: string; start: number; end: number };
function labelHits(line: string): Hit[] {
  const hits: Hit[] = [];
  for (const [k, re] of OR_LABELS) for (const m of line.matchAll(new RegExp(re.source, "gi"))) hits.push({ k, start: m.index!, end: m.index! + m[0].length });
  hits.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Hit[] = [];
  for (const h of hits) if (!out.length || h.start >= out[out.length - 1]!.end) out.push(h);
  return out;
}

/** Valeurs lues après chaque libellé (même ligne, sinon ligne suivante si elle n'est pas un libellé). */
export function orLabeledValues(text: string): Record<string, string> {
  const lines = cleanText(text).split("\n");
  const out: Record<string, string> = {};
  lines.forEach((line, i) => {
    const hits = labelHits(line);
    // En-tête en tableau (OR Renault : « Immat. Marque Modèle N° compte ») : valeurs sur la ligne suivante.
    if (hits.length >= 2 && hits.every((h, j) => !line.slice(h.end, hits[j + 1]?.start ?? line.length).replace(/[\s:.\-–=|]+/g, ""))) {
      const nx = lines[i + 1]?.trim();
      if (nx && !labelHits(nx).length) {
        for (const [k, v] of Object.entries(splitTableRow(hits.map((h) => h.k), nx))) if (out[k] == null && v) out[k] = v;
        return;
      }
    }
    hits.forEach((h, j) => {
      if (out[h.k] != null) return;
      let v = line.slice(h.end, hits[j + 1]?.start ?? line.length).replace(/^[\s:.\-–=]+/, "").trim();
      if (!v && j === hits.length - 1) {
        const nx = lines[i + 1]?.trim();
        if (nx && !labelHits(nx).length) v = nx;
      }
      // Valeur parasite (en-tête garage, conseiller, « accueilli par ») : ignorée, une occurrence suivante peut servir.
      if (v && !isOrParasiteValue(v) && !isGaragePhone(v) && !isGarageEmail(v)) out[h.k] = v;
    });
  });
  return out;
}

/**
 * Ligne de valeurs sous un en-tête en tableau : chaque valeur est reconnue par sa NATURE
 * (immat au format, VIN 17 car., n° de compte = chiffres seuls, marque connue, modèle = reste
 * contenant des lettres) plutôt que par une position de colonne que l'OCR ne conserve pas.
 */
export function splitTableRow(keys: string[], row: string): Record<string, string> {
  const out: Record<string, string> = {};
  let rest = ` ${row.replace(/[|;]/g, " ")} `;
  const take = (k: string, re: RegExp) => {
    if (!keys.includes(k)) return;
    const m = re.exec(rest);
    if (!m) return;
    out[k] = m[1]!.trim();
    rest = rest.replace(m[0], " ");
  };
  take("vin", /\s([A-HJ-NPR-Z0-9]{17})\s/i);
  if (keys.includes("plate")) {
    const m = /\s([A-Z]{2,3}[\s-]?[0-9OQDILZSBG]{3}[\s-]?[A-Z]{2})\s/i.exec(rest);
    if (m) { out["plate"] = m[1]!.trim(); rest = rest.replace(m[0], " "); }
  }
  if (keys.includes("brand")) {
    const b = CAR_BRANDS.find((x) => new RegExp(`\\s${x}\\s`, "i").test(rest));
    if (b) { out["brand"] = b; rest = rest.replace(new RegExp(`\\s${b}\\s`, "i"), " "); }
  }
  // Chiffres seuls : n° de compte uniquement si aucun kilométrage n'est attendu dans la même ligne (sinon ambigu).
  if (keys.includes("account") && !keys.includes("mileage")) take("account", /\s(\d{3,12})\s/);
  if (keys.includes("mileage")) take("mileage", /\s(\d[\d ]{2,8})\s*km\b/i);
  if (keys.includes("model")) {
    const m = rest.replace(/\s+/g, " ").trim();
    if (/[A-Z]{2}/i.test(m) && !/^\d+$/.test(m)) out["model"] = m;
  }
  return out;
}

const PARASITE_RE = /accueilli|accueil par|conseiller|\bvotre\b|agent renault|signature|sastillon|veyssi|beynac|bezenac/;
const LABEL_ONLY_RE = /^(marque|modele|modele vehicule|vehicule|immat|immatriculation|vin|kilometrage|client|telephone|tel|email|mobile|portable|adresse|entree|restitution|tapv|travaux)$/;

/** Valeur parasite : en-tête garage, conseiller / « accueilli par », libellé seul (variantes OCR incluses). */
export function isOrParasiteValue(v: unknown): boolean {
  const n = String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!n) return false;
  return PARASITE_RE.test(n) || LABEL_ONLY_RE.test(n) || isGarageName(n);
}

/** Modèle véhicule plausible : au moins une lettre, pas un nombre seul, jamais égal au n° compte / OR / CP / téléphone / immat. */
export function isPlausibleModel(model: unknown, others: unknown[] = []): boolean {
  const m = String(model ?? "").trim();
  if (!/[A-Z]/i.test(m) || !/[A-Z0-9]{2}/i.test(m)) return false;
  const key = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const mk = key(m);
  return !others.some((o) => { const k = key(o); return k.length >= 3 && (k === mk || mk.includes(k) && /^\d+$/.test(k)); });
}

/**
 * Validation sémantique avant fusion (règles locales ou lecture IA) : toute valeur parasite est
 * retirée (null) et signalée, pour permettre le repli texte / vision sans jamais proposer de conflit.
 */
/** Ligne d'adresse (rue, lieu-dit) : ne doit jamais être un prénom. */
export function looksLikeAddress(v: unknown): boolean {
  const s = String(v ?? "").trim();
  if (!s) return false;
  return /^\d+\s/.test(s) || /^(LE|LA|LES)\s?BOURG$/i.test(s) || /\b(rue|route|rte|chemin|ch|avenue|av|bd|boulevard|impasse|imp|all[ée]e|place|pl|lieu[- ]?dit|lotissement|lot|hameau|quai|cours|r[ée]sidence|zone|za|zi|bp|cs)\b/i.test(s) || /^(LE|LA|LES)\s?[A-Z]+$/i.test(s) && /BOURG|MOULIN|PEYRAT|PONT|CHATEAU|BOIS|MAS/i.test(s);
}
export function normalizeAddressLine(v: unknown): string {
  return String(v ?? "").trim().replace(/^(LE|LA|LES)(BOURG)$/i, "$1 $2").toUpperCase();
}

const MAIL_DOMAINS = ["gmail.com", "hotmail.com", "hotmail.fr", "outlook.com", "outlook.fr", "yahoo.fr", "yahoo.com", "orange.fr", "free.fr", "sfr.fr", "wanadoo.fr", "laposte.net", "icloud.com", "live.fr", "neuf.fr", "bbox.fr"];
function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
}
/** E-mail probablement mal lu : domaine voisin d'un fournisseur connu (gmoail.com) ou partie locale proche — mais différente — du nom client. */
export function emailLooksDegraded(email: string, nameTokens: string[] = []): boolean {
  const [local = "", domain = ""] = email.toLowerCase().split("@");
  if (domain && !MAIL_DOMAINS.includes(domain) && MAIL_DOMAINS.some((k) => editDistance(domain, k) <= 2)) return true;
  const parts = local.split(/[^a-z]+/).filter((t) => t.length >= 4);
  return parts.some((p) => nameTokens.some((n) => n.length >= 4 && p !== n && editDistance(p, n) === 1));
}

/** Zones libres OR : retire les lignes parasites (schéma carrosserie, débris OCR, mentions de prix WinMotor). */
/**
 * Ligne manifestement étrangère à une zone libre d'OR (travaux / remarques) :
 * branding Renault, bloc conseiller, bloc client (civilité, adresse, CP ville, tél., e-mail), libellés imprimés.
 */
export function isOrFreeTextForeign(line: string, names: unknown[] = []): boolean {
  const l = line.trim();
  const n = l.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/renault|\bcare\b|^service$|longue vie|voitures? a vivre|conseill|accueilli|a renseigner|signature|mentions? l|conditions? g/.test(n)) return true;
  if (/^(m|mr|mme|mlle|mm|monsieur|madame|ste|societe)\.?\s+[a-z]/i.test(n)) return true;
  if (/^\d{5}\s+[a-z]/i.test(n) || /@/.test(l) || /(?<!\d)(?:\+33|0)[1-9](?:[\s.-]?\d{2}){4}(?!\d)/.test(l)) return true;
  if (/^\d+\s+(?:bis\s+|ter\s+)?(rue|route|rte|chemin|avenue|av|bd|boulevard|impasse|all[ée]e|place|lieu|lotissement|hameau|quai|cours|r[ée]sidence)\b/i.test(l) || /^(le|la|les)\s?bourg$/i.test(n)) return true;
  if (labelHits(l).length || /^(travaux|remarques?|immat|kilom|date|n[°o]\s*(or|client|compte)|v[ée]hicule|client)\b/i.test(n)) return true;
  // Fragment isolé trop court (« dant ») : bruit OCR, jamais un travail lisible.
  const words = l.split(/\s+/).filter((w) => /[A-Za-zÀ-ÿ]{2,}/.test(w));
  if (words.length === 1 && l.replace(/[^A-Za-zÀ-ÿ]/g, "").length <= 5) return true;
  const toks = names.map((v) => String(v ?? "").toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")).filter((t) => t.length >= 3);
  if (toks.length && toks.some((t) => n.replace(/[^a-z]/g, "").includes(t))) return true;
  return false;
}

export function cleanOrFreeText(v: string, names: unknown[] = []): string {
  const keep = v.split(/\n/).map((l) => l.replace(/\s+[^\sA-Za-z0-9À-ÿ]{1,2}$/, "").replace(/\s+\S$/, "").trim()).filter((l) => {
    if (!l) return false;
    if (/[[\]{}|]/.test(l)) return false;
    if (/prix unitaire|remise accord|non remis/i.test(l)) return false;
    if (isOrFreeTextForeign(l, names)) return false;
    const words = l.split(/\s+/).filter((w) => /^[A-Za-zÀ-ÿ'’-]{3,}$/.test(w));
    return words.length >= 1 && l.replace(/[^A-Za-zÀ-ÿ0-9]/g, "").length >= 4;
  });
  return keep.join("\n").replace(/\bFUITEDE\b/g, "FUITE DE");
}


/**
 * Retire d'une ligne d'adresse client les étiquettes administratives de la colonne
 * garage amalgamées par l'OCR (« restitution prévue le 15/10/2026 », « date d'entrée … »,
 * « votre conseiller … »). Ne touche ni au numéro de rue ni au code postal.
 */
const OR_ADMIN_LABEL =
  /(?:\b(?:date\s+de\s+)?(?:restitution|livraison|entr[ée]e|r[ée]ception|sortie|d[ée]p[ôo]t)(?=\s*(?:pr[ée]vu|souhait|v[ée]hicule|le\b|du\b|au\b|:|\d))(?:\s+(?:pr[ée]vue?|souhait[ée]e?|v[ée]hicule))?(?:\s+(?:le|du|au))?\s*:?\s*(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}(?:\s*(?:[àa]\s*)?\d{1,2}\s*[h:]\s*\d{0,2})?)?|\b(?:votre\s+conseiller|accueilli\s+par)\b\s*:?[^\n,]*)/gi;
export function stripOrAdminLabels(v: string): string {
  return v
    .split(/\n/)
    // Date (même tronquée « 05/08/2 ») en tête de ligne : fragment de « restitution prévue le… ».
    // « 12/14 rue… » (deux segments) n'est pas une date et reste intact.
    .map((line) => line.replace(OR_ADMIN_LABEL, " ").replace(/^\s*\d{1,2}[/.-]\d{1,2}[/.-]\d{1,4}(?:\s+|$)/, "").replace(/\s{2,}/g, " ").replace(/^[\s,;:-]+|[\s,;:-]+$/g, ""))
    .filter(Boolean)
    .join("\n");
}

export function sanitizeRepairOrder(f: Fields): { fields: Fields; rejected: string[] } {
  const rejected: string[] = [];
  const obj = (v: unknown): Fields => (v && typeof v === "object" && !Array.isArray(v) ? { ...(v as Fields) } : {});
  const client = obj(f["client"]), vehicle = obj(f["vehicle"]), order = obj(f["order"]);
  // Valeur parasite hors en-tête garage (l'en-tête, même tronqué, est coupé champ par champ plus bas).
  const parasite = (v: unknown) => isOrParasiteValue(v) && !cutGarageTail(v).cut;
  if (parasite(client["last_name"]) || parasite(client["first_name"])) {
    if (client["last_name"] != null) rejected.push("client.last_name");
    client["last_name"] = null;
    client["first_name"] = null;
  }
  const suspect = new Set<string>(Array.isArray(f["_suspect"]) ? (f["_suspect"] as string[]) : []);
  // Fin de nom/prénom collée à l'en-tête garage (« CECILE SAS CASTILLON ») : on coupe et on signale.
  for (const k of ["first_name", "last_name"]) {
    const v = typeof client[k] === "string" ? (client[k] as string) : "";
    const m = /^(.*?\S)\s+(?:SAS|SARL|EURL|GARAGE|ETS)\b.*$/i.exec(v);
    if (m && (isOrParasiteValue(v.slice(m[1]!.length)) || /castillon|digoin|veyssi/i.test(v.slice(m[1]!.length)))) {
      client[k] = m[1]!.trim();
      suspect.add("client.last_name"); suspect.add("client.first_name");
    }
  }
  // En-tête garage même tronqué (« SAS DAMIEN », « SAS DAMIEN DIGOIN A ») : retiré, jamais un nom client.
  for (const k of ["last_name", "first_name"]) {
    if (typeof client[k] !== "string") continue;
    const r = cutGarageTail(client[k]);
    if (!r.cut) continue;
    client[k] = r.value;
    if (!r.value) rejected.push(`client.${k}`);
    suspect.add("client.last_name"); suspect.add("client.first_name");
  }
  if (typeof client["last_name"] === "string" && typeof client["first_name"] === "string") {
    const d = dedupeFirstNameInLastName(client["last_name"], client["first_name"]);
    if (d !== client["last_name"].trim()) { client["last_name"] = d; suspect.add("client.last_name"); }
  }
  const ln = typeof client["last_name"] === "string" ? client["last_name"].trim() : "";
  const fn = typeof client["first_name"] === "string" ? client["first_name"].trim() : "";
  const company = /^(SOCI|SARL|SAS|EURL|SA\b|GARAGE|ETS)/i.test(ln);
  // Prénom suivi d'une adresse collée (« MARIE-ANNAELLE LEBOURG ») : on retire la fin et on signale.
  const ft = fn.split(/\s+/);
  for (const n of [2, 1]) {
    if (ft.length > n && looksLikeAddress(ft.slice(-n).join(" "))) {
      const addr = ft.slice(-n).join(" ");
      client["first_name"] = ft.slice(0, -n).join(" ");
      if (client["address"] == null || client["address"] === "") client["address"] = normalizeAddressLine(addr);
      suspect.add("client.first_name"); suspect.add("client.address");
      break;
    }
  }
  if (fn && looksLikeAddress(fn)) {
    // Prénom = ligne d'adresse : lecture de mise en page incohérente.
    suspect.add("client.first_name"); suspect.add("client.last_name");
    if (client["address"] == null || client["address"] === "") { client["address"] = normalizeAddressLine(fn); suspect.add("client.address"); }
    client["first_name"] = null;
    const toks = ln.split(/\s+/);
    if (!company && toks.length >= 2) { client["last_name"] = toks[0]; client["first_name"] = toks.slice(1).join(" "); }
  } else if (!company && !fn && ln.split(/\s+/).length >= 2) {
    suspect.add("client.last_name"); suspect.add("client.first_name");
  }
  const em = typeof client["email"] === "string" ? client["email"].toLowerCase() : "";
  const nm = [client["last_name"], client["first_name"]].map((v) => String(v ?? "").toLowerCase().normalize("NFD").replace(/[^a-z\s-]/g, "").split(/[\s-]+/)).flat().filter((t) => t.length >= 3);
  if (em) {
    const local = em.split("@")[0]!;
    if (!/[._-]/.test(local) && nm.some((a) => nm.some((b) => a !== b && local.includes(a + b)))) suspect.add("client.email");
    if (emailLooksDegraded(em, nm)) suspect.add("client.email");
  }
  const names = [client["last_name"], client["first_name"]];
  for (const k of ["client_remarks", "requested_work"]) {
    if (typeof order[k] === "string") { const c = cleanOrFreeText(order[k] as string, names); order[k] = c || null; }
  }
  for (const k of ["address", "address_extra", "city"]) {
    if (typeof client[k] === "string") {
      const c = stripOrAdminLabels(client[k] as string);
      if (c !== client[k]) suspect.add("client.address");
      client[k] = c || null;
    }
  }
  if (client["address"] != null && (isOrParasiteValue(client["address"]) || isGarageAddress(client["address"]))) {
    rejected.push("client.address");
    client["address"] = null; client["postal_code"] = null; client["city"] = null;
  }
  if (client["email"] != null && isGarageEmail(client["email"])) client["email"] = null;
  for (const k of ["phone", "mobile"]) if (client[k] != null && isGaragePhone(client[k])) client[k] = null;
  if (vehicle["plate"] != null && vehicle["plate"] !== "") {
    const p = strictPlate(vehicle["plate"]);
    if (!p) { rejected.push("vehicle.plate"); vehicle["plate"] = null; } else vehicle["plate"] = p;
  }
  // Plaque = n° d'OR / n° compte : jamais une immatriculation (cas OR 50690).
  if (vehicle["plate"] != null && checkPlate(vehicle["plate"], { orNumber: order["or_number"], account: client["account_number"] }) === "or_number") {
    rejected.push("vehicle.plate"); vehicle["plate"] = null;
  }
  // Modèle pollué par e-mail / téléphone / colonnes collées : retiré => relecture ciblée.
  if (vehicle["model"] != null && isPollutedModel(vehicle["model"])) { rejected.push("vehicle.model"); vehicle["model"] = null; }
  if (vehicle["model"] != null && (isOrParasiteValue(vehicle["model"]) || !isPlausibleModel(vehicle["model"], [client["account_number"], order["or_number"], client["postal_code"], client["phone"], client["mobile"], vehicle["plate"], vehicle["vin"]]))) {
    rejected.push("vehicle.model");
    vehicle["model"] = null;
  }
  if (vehicle["brand"] != null) {
    const b = String(vehicle["brand"]).toUpperCase().trim();
    if (isOrParasiteValue(b) || !CAR_BRANDS.some((x) => b === x || b.startsWith(`${x} `))) { rejected.push("vehicle.brand"); vehicle["brand"] = null; }
  }
  // Marque incompatible avec un modèle distinctif (RENAULT + CEED) : signalée, jamais corrigée => relecture ciblée.
  if (vehicle["brand"] != null && brandModelConflict(vehicle["brand"], vehicle["model"])) { suspect.add("vehicle.brand"); suspect.add("vehicle.model"); }
  const out: Fields = { ...f };
  delete out["_suspect"];
  if (suspect.size) out["_suspect"] = [...suspect];
  if (f["client"] !== undefined) out["client"] = client;
  if (f["vehicle"] !== undefined) out["vehicle"] = vehicle;
  if (f["order"] !== undefined) out["order"] = order;
  return { fields: out, rejected };
}

function dateTime(v: string | undefined): string | null {
  if (!v) return null;
  const m = /(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4})(?:\s*(?:[àa]\s*)?(\d{1,2})\s*[:h]\s*(\d{2}))?/.exec(v);
  const d = m ? isoDate(m[1]) : null;
  if (!d) return null;
  return m![2] ? `${d}T${m![2].padStart(2, "0")}:${m![3]}` : d;
}

export function repairOrderRules(raw: string): Fields {
  const text = cleanText(raw);
  const lines = text.split("\n");
  const L = orLabeledValues(text);
  // E-mail client = premier e-mail qui n'est pas celui du garage (en-tête de l'OR).
  const labeledEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(L["email"] ?? "")?.[0]?.toLowerCase();
  const email = (labeledEmail && !isGarageEmail(labeledEmail) ? labeledEmail : null)
    ?? [...text.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((m) => m[0].toLowerCase()).find((e) => !isGarageEmail(e)) ?? null;
  const suspect: string[] = [];
  // E-mail dégradé : un mot collé juste avant (« marie vielescot@… », « marie,vielescot@… ») = point probablement perdu.
  if (email) { const i = text.toLowerCase().indexOf(email); if (i > 0 && /[A-Za-z][\s,;']$/.test(text.slice(Math.max(0, i - 2), i))) suspect.push("client.email"); }
  const any = findFrenchPhones(text);
  const lp = findFrenchPhones(L["phone"] ?? "");
  const lm = findFrenchPhones(L["mobile"] ?? "");
  const mobile = lm.mobile ?? lm.phone ?? lp.mobile ?? any.mobile;
  const phone = lp.phone ?? (L["phone"] ? null : any.phone) ?? any.phone;
  // Adresse : ligne « code postal + ville » précédée de la ligne de rue.
  let address: string | null = null, postal_code: string | null = null, city: string | null = null;
  const cpIdx = lines.findIndex((l, i) => /^\d{5}\s+[A-ZÀ-Ü][A-ZÀ-Ü' -]{2,}$/i.test(l) && !isGarageAddress(lines[i - 1]) && !isGarageName(lines[i - 1]) && !isOrParasiteValue(lines[i - 1]) && !isOrParasiteValue(l));
  if (cpIdx >= 0) {
    const m = /^(\d{5})\s+(.+)$/.exec(lines[cpIdx]!)!;
    postal_code = m[1]!;
    city = m[2]!.trim().toUpperCase();
    const prev = lines[cpIdx - 1];
    if (prev && /\d/.test(prev) && /\b(rue|av|avenue|bd|boulevard|chemin|route|place|all[ée]e|impasse|lieu[- ]dit|lotissement|quai|cours)\b/i.test(prev)) address = prev;
    else if (prev && looksLikeAddress(prev) && !/^(M\.|MR|MME|MLLE|MONSIEUR|MADAME)\s/i.test(prev)) address = normalizeAddressLine(prev);
  }
  // Client : « M. / Mr / Mme / Monsieur / Madame / Société / Client : NOM Prénom ».
  let last_name: string | null = null, first_name: string | null = null;
  const civRe = /(?:^|\n)\s*(?:client\s*:?\s*)?(M\.|MR|MME|MLLE|MONSIEUR|MADAME|SOCI[ÉE]T[ÉE]|SARL|SAS|EURL|SA)\s+([A-ZÀ-Ü][A-ZÀ-Ü' -]{1,40})(?:\s+([A-ZÀ-Üa-zà-ü][a-zà-ü'-]{1,30}))?\s*$/gim;
  const okName = (m: RegExpMatchArray) => { const s = m.slice(1).filter(Boolean).join(" "); return !isGarageName(s) && !isOrParasiteValue(s); };
  let cm: RegExpMatchArray | null = null;
  for (const m of text.matchAll(civRe)) if (okName(m)) { cm = m; break; }
  if (!cm) {
    const m = /client\s*:\s*([A-ZÀ-Ü][A-ZÀ-Ü' -]{1,40})(?:\s+([A-ZÀ-Üa-zà-ü][a-zà-ü'-]{1,30}))?\s*$/im.exec(text);
    if (m && okName(m)) cm = m;
  }
  if (cm && cm.length === 4 && !/SOCI|SARL|SAS|EURL|^SA$/i.test(cm[1]!) && !cm[3]) {
    const toks = cm[2]!.trim().split(/\s+/);
    const up = toks.filter((t) => t === t.toUpperCase());
    const rest = toks.filter((t) => t !== t.toUpperCase());
    if (up.length && rest.length) { cm[2] = up.join(" "); cm[3] = rest.join(" "); }
    // « Mr GUERE JEAN MARIE » (tout en capitales) : 1er mot = nom, suite = prénom.
    else if (!rest.length && toks.length >= 2) { cm[2] = toks[0]!; cm[3] = toks.slice(1).join(" "); }
  }
  if (cm) {
    const company = cm.length === 4 && /SOCI|SARL|SAS|EURL|^SA$/i.test(cm[1]!);
    if (cm.length === 4) {
      last_name = company ? `${cm[1]!.toUpperCase()} ${cm[2]!.trim()}`.trim() : cm[2]!.trim();
      first_name = company ? null : (cm[3]?.trim() ?? null);
    } else {
      last_name = cm[1]!.trim();
      first_name = cm[2]?.trim() ?? null;
    }
  }
  // Marque : libellé « marque », sinon ligne « Véhicule : », sinon marque hors en-tête garage (« Agent Renault »).
  const brandIn = (s: string | undefined) => (s ? CAR_BRANDS.find((b) => new RegExp(`\\b${b}\\b`, "i").test(s)) ?? null : null);
  const brand = brandIn(L["brand"]) ?? brandIn(L["vehicle"])
    ?? CAR_BRANDS.find((b) => lines.some((l) => new RegExp(`\\b${b}\\b`, "i").test(l) && !/agent|concession|distribut|garage|r[ée]paration/i.test(l))) ?? null;
  // Modèle : uniquement libellé « modèle (véhicule) » ou « Véhicule : MARQUE modèle ».
  let model: string | null = normalizeVehicleModel(L["model"]?.split(/\s{2,}/)[0]) ?? null;
  if (!model && L["vehicle"]) {
    const vb = brandIn(L["vehicle"]);
    model = (vb ? L["vehicle"].replace(new RegExp(`^.*?\\b${vb}\\b`, "i"), "") : L["vehicle"]).trim() || null;
  }
  const lvin = L["vin"] ? (/\b([A-Z0-9]{17})\b/.exec(L["vin"].toUpperCase().replace(/\s+/g, "")) ?? [])[1] ?? null : null;
  const lvinOk = lvin ? normalizeVin(lvin).vin : null;
  const accM = L["account"] ? /\b(\d{3,12})\b/.exec(L["account"]) : null;
  const labeledAccount: string | null = accM && accM[1] ? accM[1] : null;
  const account_number = labeledAccount
    ?? firstMatch(text, [/(?:n[°o]\s*client|code client|compte client|client n[°o])\s*[:.]?\s*((?=[A-Z0-9]*\d)[A-Z0-9]{3,12})\b/i]);
  const entry_at = dateTime(L["entry"]);
  const delivery_at = dateTime(L["restitution"]);
  const orDate = firstMatch(text, [/(?:date(?: de l'?OR| OR| entr[ée]e)?)\s*[:.]?\s*(\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4})/i]);
  const lmil = L["mileage"] ? plausibleMileage(L["mileage"].replace(/km.*/i, "")) : null;
  const tapv = L["tapv"] ? /^([A-Z0-9]{2,8})\b/i.exec(L["tapv"])?.[1]?.toUpperCase() ?? null : null;
  const draft: Fields = {
    client: { account_number, last_name, first_name, address, postal_code, city, phone, mobile, email },
    vehicle: {
      // Immat : lecture au format strict ; une valeur labellisée « presque » SIV n'est corrigée que si non ambiguë.
      plate: (L["plate"] ? findFrenchPlate(L["plate"]) ?? strictPlate(L["plate"].split(/\s{2,}/)[0], findFrenchPlate(text)) : null) ?? findFrenchPlate(text),
      vin: lvinOk ?? findVin(text),
      ...(lvin && lvinOk && lvin !== lvinOk ? { vin_ocr_raw: lvin } : {}),
      brand: brand === "VW" ? "VOLKSWAGEN" : brand,
      model,
      // Kilométrage OR souvent manuscrit : seulement la valeur du libellé, jamais un nombre deviné ailleurs.
      mileage: lmil,
      // « Date livraison » n'est pas la 1re mise en circulation.
      first_registration: L["firstreg"] ? isoDate(L["firstreg"]) : null,
      delivery_date: L["delivery"] ? isoDate(L["delivery"]) : null,
      tapv,
      last_vo_sale_date: isoDate(L["vo"] ?? null) ?? null,
    },
    order: {
      or_number: firstMatch(text, [OR_LABEL]),
      or_date: entry_at?.slice(0, 10) ?? isoDate(orDate ?? text),
      entry_at,
      delivery_at,
      last_vo_sale: isoDate(L["vo"] ?? null) ?? null,
      requested_work: blockAfter(lines, /travaux (?:demand[ée]s|[àa] effectuer)|demande(?:s)? (?:du )?client|intervention(?:s)? demand[ée]e?s?/i),
      client_remarks: clientRemarksBlock(lines),
    },
  };
  if (suspect.length) draft["_suspect"] = suspect;
  return sanitizeRepairOrder(draft).fields;
}

/** 2e passe OCR gratuite utile sur une photo d'OR papier : n° d'OR ou immatriculation non lus. */
export function orScanNeedsRetry(text: string): boolean {
  const t = cleanText(text);
  return !findFrenchPlate(t) || !OR_LABEL.test(t);
}

/* ------------------------------- Registre ---------------------------------- */

const empty = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0);
const at = (o: Fields, path: string): unknown => path.split(".").reduce<unknown>((acc, k) => (acc && typeof acc === "object" ? (acc as Fields)[k] : undefined), o);

export type DocSpec = {
  rules: (text: string, ctx: RuleContext) => Fields;
  /** Champs indispensables ; un tableau imbriqué = « au moins un de ». */
  required: (string | string[])[];
  /** Validation sémantique avant fusion : valeurs parasites retirées et signalées (=> repli). */
  sanitize?: (f: Fields) => { fields: Fields; rejected: string[] };
};

export const DOC_SPECS: Record<DocKind, DocSpec> = {
  purchase: { rules: purchaseRules, required: ["supplier", "lines", ["order_date", "document_date"]] },
  expense: { rules: expenseRules, sanitize: sanitizeExpenseFields, required: ["merchant", "date", "amount_ttc"] },
  or_or_plate: { rules: orOrPlateRules, required: [["or_number", "plate"]] },
  plate: { rules: orOrPlateRules, required: ["plate"] },
  odometer: { rules: odometerRules, required: ["mileage"] },
  battery: { rules: batteryRules, required: ["verdict", "voltage"] },
  technical_control: { rules: technicalControlRules, required: ["ct_due_date"] },
  registration: { rules: registrationRules, required: ["plate", "vin"] },
  any_document: { rules: anyDocumentRules, required: [["plate", "vin", "or_number"]] },
  repair_order: { rules: repairOrderRules, sanitize: sanitizeRepairOrder, required: ["order.or_number", "vehicle.plate", ["order.requested_work", "order.client_remarks"], "client.last_name", "vehicle.model"] },
  none: { rules: () => ({}), required: ["__ai_only__"] },
};

export function missingFields(spec: DocSpec, f: Fields): string[] {
  const out: string[] = [];
  for (const r of spec.required) {
    if (Array.isArray(r)) {
      if (r.every((k) => empty(at(f, k)))) out.push(r.join("|"));
    } else if (empty(at(f, r))) out.push(r);
  }
  return out;
}

/** Complète seulement les champs absents (une valeur déjà lue n'est jamais écrasée). */
export function fillMissing(base: Fields, extra: Fields | null | undefined): Fields {
  if (!extra) return base;
  const out: Fields = { ...base };
  for (const [k, v] of Object.entries(extra)) {
    const cur = out[k];
    if (cur && typeof cur === "object" && !Array.isArray(cur) && v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = fillMissing(cur as Fields, v as Fields);
    } else if (empty(cur) || cur === false) out[k] = v;
  }
  return out;
}
