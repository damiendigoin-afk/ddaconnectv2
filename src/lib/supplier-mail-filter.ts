/** Pièces & achats — filtre pur de la file « Reçus par e-mail » (documents opérationnels uniquement). */

export type MailLite = {
  sent_at: string;
  from_address: string | null;
  to_addresses?: string[] | null;
  cc_addresses?: string[] | null;
  subject: string | null;
  triage_status: string | null;
  site_id: string | null;
  files: string[];
};

const norm = (s: string | null | undefined) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const STRONG_SUBJECT = /(facture|bon de livraison|\bbl\b|\bavoir\b|bon de retour|livraison)/;
const EXCLUDE_SUBJECT = /(newsletter|offre|promo|tarif|contrat|obligation|reglementaire|information|webinar|invitation|salon)/;
/** Adresse dédiée aux BL → code du site qui la possède. Une adresse dédiée désigne un seul garage. */
const DEDICATED_BL_SITE: Record<string, string> = { "bl@garagecastillon.fr": "castillon", "bl@dda-lalinde.fr": "dda" };
const DEDICATED_BL = Object.keys(DEDICATED_BL_SITE);
const recipients = (m: { to_addresses?: string[] | null | undefined; cc_addresses?: string[] | null | undefined }) =>
  [...(m.to_addresses ?? []), ...(m.cc_addresses ?? [])].map((a) => norm(a).trim());

/** Codes des sites désignés par les adresses BL dédiées présentes en destinataire (0, 1 ou 2 codes). */
export function dedicatedBlSiteCodes(m: { to_addresses?: string[] | null | undefined; cc_addresses?: string[] | null | undefined }): string[] {
  const codes = new Set<string>();
  for (const a of recipients(m)) { const c = DEDICATED_BL_SITE[a]; if (c) codes.add(c); }
  return [...codes];
}
const DOC_SENDERS = ["vos.documents@groupecazes.fr"];

/** Vraies pièces jointes documentaires (exclut image001.png, logos, signatures). */
export function documentAttachments(files: string[]): string[] {
  return files.filter((f) => {
    const n = norm(f).trim();
    if (!n) return false;
    if (/^image\d+\.(png|jpe?g|gif|bmp)$/.test(n)) return false;
    if (/(logo|signature|outlook|banner)/.test(n) && /\.(png|jpe?g|gif|bmp|svg)$/.test(n)) return false;
    if (/\.(gif|svg|ics|vcf)$/.test(n)) return false;
    return true;
  });
}

export function isDocumentMail(m: Pick<MailLite, "from_address" | "to_addresses" | "cc_addresses" | "subject" | "files">): boolean {
  if (!documentAttachments(m.files).length) return false;
  const subj = norm(m.subject);
  const from = norm(m.from_address).trim();
  const rcpt = recipients(m);
  if (DOC_SENDERS.includes(from)) return true;
  if (rcpt.some((a) => DEDICATED_BL.includes(a))) return true;
  if (STRONG_SUBJECT.test(subj) && !EXCLUDE_SUBJECT.test(subj)) return true;
  return false;
}

/**
 * Site effectif. Un site déjà enregistré sur le mail n'est jamais contredit. Sinon l'adresse BL dédiée en
 * destinataire décide seule (bl@dda-lalinde.fr → dda, bl@garagecastillon.fr → castillon) ; les deux adresses
 * dédiées ensemble = ambigu. À défaut, domaine des adresses ; null si absent ou ambigu. La boîte de relève
 * (membre d'un groupe) ne sert jamais à déduire le site.
 */
export function effectiveMailSite(
  m: Pick<MailLite, "site_id" | "from_address" | "to_addresses" | "cc_addresses">,
  sites: { id: string; code: string | null }[],
): string | null {
  if (m.site_id) return m.site_id;
  const byCode = (code: string | undefined) => sites.find((s) => s.code === code)?.id ?? null;
  const dedicated = dedicatedBlSiteCodes(m);
  if (dedicated.length > 1) return null;
  if (dedicated.length === 1) return byCode(dedicated[0]);
  const all = [m.from_address ?? "", ...(m.to_addresses ?? []), ...(m.cc_addresses ?? [])].map((a) => norm(a));
  const codes = new Set<string>();
  if (all.some((a) => a.includes("@garagecastillon.fr"))) codes.add("castillon");
  if (all.some((a) => a.includes("@dda-lalinde.fr"))) codes.add("dda");
  if (codes.size !== 1) return null;
  return byCode([...codes][0]);
}

/** Conflit à signaler : le site enregistré sur le mail n'est pas celui de l'adresse BL dédiée destinataire (ou deux adresses dédiées). */
export function mailSiteConflict(
  m: Pick<MailLite, "site_id" | "to_addresses" | "cc_addresses">,
  sites: { id: string; code: string | null }[],
): boolean {
  const dedicated = dedicatedBlSiteCodes(m);
  if (dedicated.length > 1) return true;
  if (!m.site_id || dedicated.length === 0) return false;
  const id = sites.find((s) => s.code === dedicated[0])?.id;
  return !!id && id !== m.site_id;
}

/** Statuts de tri qui sortent un mail de la file. */
export const CLOSED_TRIAGE = ["traite", "done", "archived", "clos", "closed", "ignore"];
const CLOSED = new Set(CLOSED_TRIAGE);

/**
 * Pré-filtre serveur (PostgREST `or`) : sur-ensemble large de isDocumentMail, indépendant de la catégorie
 * de tri (un BL classé « renault » doit remonter). Le filtre précis reste isDocumentMail côté lecture.
 */
export function supplierMailPrefilter(): string {
  const arr = (a: string) => `{"${a}"}`;
  return [
    "category.in.(fournisseur,magasin,bl)",
    ...DEDICATED_BL.flatMap((a) => [`to_addresses.cs.${arr(a)}`, `cc_addresses.cs.${arr(a)}`]),
    `from_address.in.(${DOC_SENDERS.map((a) => `"${a}"`).join(",")})`,
    ...["facture", "livraison", "avoir", "bon de retour", "bl"].map((w) => `subject.ilike.*${w}*`),
  ].join(",");
}

const BL_HINT = /(bon de livraison|bon[ _-]?de[ _-]?liv|\bb\.?l\b|livraison)/;
const BL_FILE = /(^|[^a-z])bl([^a-z]|$)|livraison|bon[ _-]?de[ _-]?liv/;
const NOT_BL = /(facture|\bavoir\b|bon de retour|releve)/;

/** Document à présenter dans la file de réception : lu comme BL, type non lu, ou arrivé par un mail de BL (même lu « facture »). */
export function isReceptionDocKind(docKind: string | null | undefined, mailSubject?: string | null): boolean {
  if (mailSubject && BL_HINT.test(norm(mailSubject))) return true;
  return !norm(docKind) || importDestination(docKind) === "reception";
}

/** Bon de livraison probable : indice BL dans l'objet ou le nom de PJ ; l'adresse dédiée BL suffit sauf objet facture/avoir. */
export function isDeliveryNoteMail(m: Pick<MailLite, "from_address" | "to_addresses" | "cc_addresses" | "subject" | "files">): boolean {
  if (!isDocumentMail(m)) return false;
  const subj = norm(m.subject);
  if (BL_HINT.test(subj)) return true;
  if (documentAttachments(m.files).some((f) => BL_FILE.test(norm(f)))) return true;
  if (NOT_BL.test(subj)) return false;
  const rcpt = recipients(m);
  return rcpt.some((a) => DEDICATED_BL.includes(a));
}

export function isOpenRecent(m: Pick<MailLite, "sent_at" | "triage_status">, now = new Date(), days = 60): boolean {
  if (m.triage_status && CLOSED.has(norm(m.triage_status))) return false;
  return new Date(m.sent_at).getTime() >= now.getTime() - days * 86400000;
}

/** File opérationnelle : pertinents, ouverts, 60 jours, filtrés par site actif (site effectif). */
export function operationalMails<T extends MailLite>(
  mails: T[],
  sites: { id: string; code: string | null }[],
  activeSite: string | null,
  now = new Date(),
): (T & { effective_site_id: string | null; site_conflict: boolean; files: string[] })[] {
  return mails
    .filter((m) => isOpenRecent(m, now) && isDocumentMail(m))
    .map((m) => ({ ...m, files: documentAttachments(m.files), effective_site_id: effectiveMailSite(m, sites), site_conflict: mailSiteConflict(m, sites) }))
    .filter((m) => !activeSite || m.effective_site_id === activeSite || m.effective_site_id === null);
}

/* ---------------- Import d'une pièce jointe e-mail dans DDA ---------------- */

type GmailPart = { filename?: string; mimeType?: string; body?: { attachmentId?: string; size?: number }; parts?: GmailPart[] };

/** Retrouve la partie Gmail d'une pièce jointe : identifiant stocké d'abord, sinon nom de fichier unique. */
export function pickGmailPart(payload: GmailPart | null | undefined, filename: string, storedId?: string | null): GmailPart | null {
  const all: GmailPart[] = [];
  const walk = (p: GmailPart) => {
    if (p.filename && p.body?.attachmentId) all.push(p);
    (p.parts ?? []).forEach(walk);
  };
  if (payload) walk(payload);
  if (storedId) {
    const byId = all.find((p) => p.body?.attachmentId === storedId);
    if (byId) return byId;
  }
  const byName = all.filter((p) => p.filename === filename);
  return byName.length >= 1 ? byName[0]! : null;
}

export type AttachmentState = "importable" | "deja_ajoute" | "non_archive";

/** État d'une pièce jointe : déjà ajoutée (doc DDA lié), importable (fichier stocké ou récupérable Gmail), sinon non archivée. */
export function attachmentState(a: { storage_path: string | null; imported_doc_id: string | null }, gmailRecoverable: boolean): AttachmentState {
  if (a.imported_doc_id) return "deja_ajoute";
  if (a.storage_path || gmailRecoverable) return "importable";
  return "non_archive";
}

/** Le mail peut sortir de la file quand toutes ses pièces documentaires sont ajoutées à DDA. */
export function mailFullyImported(atts: { filename: string; imported_doc_id: string | null }[]): boolean {
  const docs = atts.filter((a) => documentAttachments([a.filename]).length);
  return docs.length > 0 && docs.every((a) => !!a.imported_doc_id);
}

/** Écran de destination selon le type lu. */
export function importDestination(docKind: string | null | undefined): "reception" | "facture" | "documents" {
  const k = norm(docKind);
  if (k === "bl" || k.includes("livraison")) return "reception";
  if (k === "facture" || k === "avoir") return "facture";
  return "documents";
}
