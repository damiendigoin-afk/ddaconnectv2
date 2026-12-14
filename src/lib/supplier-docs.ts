import { CLOSED_TRIAGE, isReceptionDocKind, mailFullyImported, operationalMails, supplierMailPrefilter } from "@/lib/supplier-mail-filter";
/**
 * validation manuelle obligatoire puis suivi d'état.
 * Réutilise la table `inbox_documents` existante : aucune nouvelle table.
 */
import { supabase } from "@/integrations/supabase/client";
import { extensionOf, rejectReason } from "@/lib/documents";
import { dedupeDocs } from "@/lib/receipt-lines";
import { docSupplierSignals, resolveSupplier } from "@/lib/supplier-identify";
import { uploadWithRetry } from "@/lib/storage-retry";
import { recipientSiteConflict } from "@/lib/recipient-site";

export const SUPPLIER_DOC_TYPE = "facture_fournisseur";
const BUCKET = "dda-media";

export const DOC_STATUSES = [
  { key: "non_traite", label: "Non traité" },
  { key: "a_verifier", label: "À vérifier" },
  { key: "valide", label: "Validé" },
  { key: "lie_or", label: "Lié OR" },
  { key: "archive", label: "Archivé" },
] as const;

export type DocStatus = (typeof DOC_STATUSES)[number]["key"];

export function statusLabel(status: string): string {
  return DOC_STATUSES.find((s) => s.key === status)?.label ?? status;
}

export type InvoiceLine = {
  reference: string | null;
  label: string | null;
  quantity: number | null;
  unit_price: number | null;
  discount_pct: number | null;
  amount: number | null;
  delay?: string | null;
  /** Tarif brut HT unitaire avant remise (si lu). */
  gross_unit_price?: number | null;
  /** Taux de TVA de la ligne (jamais une quantité). */
  vat_pct?: number | null;
  amount_ttc?: number | null;
  /** part = pièce ; fee = frais (port, emballage) inclus dans les totaux mais jamais rapprochés comme pièce. */
  line_kind?: "part" | "fee";
  /** Code complément / variante imprimé à côté de la référence (ex. MX3), sans altérer la référence. */
  variant_code?: string | null;
  /** N° du document d'origine quand le fichier en contient plusieurs. */
  source_document?: string | null;
};

export type SupplierInfo = { address?: string | null; postal_code?: string | null; city?: string | null; phone?: string | null; email?: string | null; website?: string | null; siret?: string | null; vat_number?: string | null };

export type InvoiceExtract = {
  /** Frais de port / emballage HT lus (hors lignes pièces). */
  shipping_ht?: number | null;
  shipping_label?: string | null;
  or_number?: string | null;
  /** Plusieurs repères OR lus (commande fournisseur multi-OR) ; or_number = le premier. */
  or_numbers?: string[];
  document_number?: string | null;
  document_date?: string | null;
  /** Date de commande lue (jamais « Payée le »). */
  order_date?: string | null;
  doc_kind?: string | null;
  supplier?: string | null;
  /** Coordonnées de l'émetteur lues sur le document (préremplissage de la fiche). */
  supplier_info?: SupplierInfo | null;
  /** Fiche fournisseur rattachée au document (dès l'import). */
  supplier_id?: string | null;
  invoice_number?: string | null;
  invoice_date?: string | null;
  delivery_note_number?: string | null;
  customer_or_site?: string | null;
  order_reference?: string | null;
  /** Identifiants étiquetés lus (Transaction, Commande, BL…), comparés tous à la commande. */
  ref_candidates?: string[] | null;
  plate?: string | null;
  lines?: InvoiceLine[];
  total_ht?: number | null;
  vat_amount?: number | null;
  total_ttc?: number | null;
  handwritten_notes?: string | null;
  /** Date de livraison prévue lue sur le document. */
  expected_delivery_date?: string | null;
  /** Véhicule décrit sur le document (ex. bon de commande Renault). */
  vehicle_label?: string | null;
  /** Gabarit reconnu par une règle dédiée (ex. renault_detail_commande). */
  template?: string | null;
  /** Alertes de contrôle (ligne incomplète, écart de total) : à corriger, jamais validées silencieusement. */
  control_alerts?: string[];
  /** Index des lignes dont les contrôles numériques échouent : « Lecture à vérifier ». */
  suspect_lines?: number[];
  /** Références BL source / documents liés lus dans le tableau (jamais le n° principal). */
  secondary_refs?: string[];
  /** Provenance de la lecture (vision d'abord, champs complétés par les règles, divergences). */
  read_provenance?: { source: string; completed?: string[]; conflicts?: string[]; vision_initial?: "ok" | "failed"; recheck_used?: boolean; fallback_rules_fields?: string[]; requires_review?: boolean } | null;
  /** Lecture photo non fiable (vision en échec / contrôles en échec) : aucun rattachement ni rapprochement automatique. */
  requires_review?: boolean;
  review_reasons?: string[];
  /** Repère client imprimé, recopié en entier (jamais réduit à ses chiffres). */
  customer_reference?: string | null;
  /** Fichier contenant plusieurs documents : résumé de chacun (lignes au premier niveau, marquées source_document). */
  documents?: { number: string | null; date: string | null; doc_kind: string | null; line_count: number; total_ht: number | null; total_ttc: number | null; ok: boolean }[];
  /** Références listées « en attente / reliquat » : ni livrées ni facturées, jamais des lignes. */
  pending_refs?: string[];
};

export type SupplierDoc = {
  id: string;
  file_name: string;
  storage_path: string;
  mime_type: string | null;
  status: string;
  note: string | null;
  plate: string | null;
  customer_name: string | null;
  linked_kind: string | null;
  linked_id: string | null;
  site_id: string | null;
  created_at: string;
  extracted: InvoiceExtract;
};

const DOC_COLS = "id,file_name,storage_path,mime_type,status,note,plate,customer_name,linked_kind,linked_id,site_id,created_at,extracted";

function toExtract(value: unknown): InvoiceExtract {
  return value && typeof value === "object" ? (value as InvoiceExtract) : {};
}

export async function fetchSupplierDocs(siteId?: string | null): Promise<SupplierDoc[]> {
  let q = supabase
    .from("inbox_documents")
    .select(
      "id,file_name,storage_path,mime_type,status,note,plate,customer_name,linked_kind,linked_id,site_id,created_at,extracted",
    )
    .eq("doc_type", SUPPLIER_DOC_TYPE)
    .order("created_at", { ascending: false })
    .limit(200);
  if (siteId) q = q.eq("site_id", siteId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map((d) => ({ ...d, extracted: toExtract(d.extracted) }));
}

/** Dépôt du fichier + création de la fiche en « Non traité ». */
/** Document déjà archivé pour ce fichier (même SHA-256, même site, même type), sans rien créer. */
export async function findExistingSupplierDocId(file: File, siteId: string | null, docType?: string): Promise<string | null> {
  const hashBuf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const contentHash = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  let q = supabase.from("inbox_documents").select("id").eq("content_hash", contentHash).eq("doc_type", docType ?? SUPPLIER_DOC_TYPE).neq("status", "doublon").order("created_at", { ascending: false }).limit(1);
  q = siteId ? q.eq("site_id", siteId) : q.is("site_id", null);
  const { data } = await q;
  return (data?.[0] as { id?: string } | undefined)?.id ?? null;
}

/** Fichier original préparé : empreinte, doublon éventuel, chemin stockage (envoyé si nouveau). Aucune fiche créée. */
export type PreparedDocFile = { contentHash: string; path: string; reused: boolean; existing: SupplierDoc | null; uploadMs: number };

/**
 * Étape « fichier » de uploadSupplierDoc, lançable en parallèle de la lecture IA :
 * aucune donnée métier n'est écrite (seul l'original part en stockage, retry inchangé).
 */
export async function prepareSupplierDocFile(opts: { file: File; siteId?: string | null | undefined; docType?: string | undefined }): Promise<PreparedDocFile> {
  const t0 = Date.now();
  const reason = rejectReason(opts.file);
  if (reason) throw new Error(reason);
  // Anti-doublon : même fichier (SHA-256) sur le même site → document existant réutilisé.
  const hashBuf = await crypto.subtle.digest("SHA-256", await opts.file.arrayBuffer());
  const contentHash = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  let dq = supabase.from("inbox_documents").select(DOC_COLS).eq("content_hash", contentHash).eq("doc_type", opts.docType ?? SUPPLIER_DOC_TYPE).neq("status", "doublon").order("created_at", { ascending: false }).limit(1);
  dq = opts.siteId ? dq.eq("site_id", opts.siteId) : dq.is("site_id", null);
  const { data: same } = await dq;
  if (same?.[0]) return { contentHash, path: same[0].storage_path, reused: true, existing: { ...same[0], extracted: toExtract(same[0].extracted) }, uploadMs: Date.now() - t0 };
  // Même contenu déjà stocké (autre type/site visible) : un seul original en stockage, nouveau rattachement seulement.
  const { data: twin } = await supabase.from("inbox_documents").select("storage_path").eq("content_hash", contentHash).like("storage_path", "fournisseurs/%").limit(1);
  const reused = twin?.[0]?.storage_path ?? null;
  const path = reused ?? `fournisseurs/${crypto.randomUUID()}.${extensionOf(opts.file.name)}`;
  if (!reused) {
    await uploadWithRetry(supabase.storage.from(BUCKET) as never, path, opts.file, {
      contentType: opts.file.type || "application/octet-stream",
      upsert: false,
    });
  }

  return { contentHash, path, reused: !!reused, existing: null, uploadMs: Date.now() - t0 };
}

export async function uploadSupplierDoc(opts: {
  file: File;
  extracted: InvoiceExtract;
  siteId?: string | null;
  userId?: string | null;
  userName?: string | null;
  /** Type de document : BL/facture par défaut ; « bon_commande_fournisseur » pour une commande. */
  docType?: string;
  /** Traçabilité : e-mail et pièce jointe d'origine (anti-doublon). */
  sourceEmailId?: string | null;
  sourceEmailAttachmentId?: string | null;
  /** Original déjà préparé/envoyé en parallèle de la lecture (même fichier, même site). */
  prepared?: Promise<PreparedDocFile>;
}): Promise<SupplierDoc> {
  const prep = await (opts.prepared ?? prepareSupplierDocFile({ file: opts.file, siteId: opts.siteId, docType: opts.docType }));
  if (prep.existing) return prep.existing;
  const { contentHash, path, reused } = prep;
  // Destinataire imprimé ≠ garage de classement (boîte e-mail ou site actif) : signalé « à vérifier », jamais réaffecté ni
  // rattaché automatiquement. Lecture des garages non bloquante : sans elle, aucun signalement.
  if (opts.siteId && opts.extracted.customer_or_site && (opts.docType ?? SUPPLIER_DOC_TYPE) === SUPPLIER_DOC_TYPE) {
    const { data: sites } = await supabase.from("sites").select("id,code,name,legal_name,city,postal_code,contact_email,email_from_name").eq("active", true);
    const conflict = recipientSiteConflict(opts.extracted.customer_or_site, opts.siteId, sites ?? []);
    if (conflict) {
      const reasons = [...new Set([...(opts.extracted.review_reasons ?? []), conflict])];
      opts = { ...opts, extracted: { ...opts.extracted, requires_review: true, review_reasons: reasons, supplier_id: null } };
    }
  }
  // Identification du fournisseur dès l'import : fiche existante sûre => rattachement immédiat.
  // Lecture à vérifier : jamais de rattachement automatique (confirmation utilisateur obligatoire).
  if (!opts.extracted.supplier_id && opts.extracted.supplier && !opts.extracted.requires_review) {
    const { data: sups } = await supabase.from("suppliers").select("id,name,active,notes");
    const r = resolveSupplier(opts.extracted.supplier, sups ?? [], docSupplierSignals(opts.extracted.supplier_info));
    if (r.kind === "found") opts = { ...opts, extracted: { ...opts.extracted, supplier_id: r.supplier.id } };
  }
  const { data, error } = await supabase
    .from("inbox_documents")
    .insert({
      doc_type: opts.docType ?? SUPPLIER_DOC_TYPE,
      file_name: opts.file.name,
      file_size: opts.file.size,
      mime_type: opts.file.type || null,
      storage_path: path,
      status: "non_traite",
      plate: opts.extracted.plate ?? null,
      customer_name: opts.extracted.supplier ?? null,
      note: opts.extracted.handwritten_notes ?? null,
      extracted: opts.extracted as never,
      site_id: opts.siteId ?? null,
      created_by: opts.userId ?? null,
      created_by_name: opts.userName ?? null,
      source_email_id: opts.sourceEmailId ?? null,
      source_email_attachment_id: opts.sourceEmailAttachmentId ?? null,
      content_hash: contentHash,
    })
    .select(
      "id,file_name,storage_path,mime_type,status,note,plate,customer_name,linked_kind,linked_id,site_id,created_at,extracted",
    )
    .single();
  if (error) {
    // Fichier fraîchement envoyé sans fiche : orphelin supprimé (jamais un fichier partagé/réutilisé).
    if (!reused) await supabase.storage.from(BUCKET).remove([path]).catch(() => undefined);
    throw error;
  }
  return { ...data, extracted: toExtract(data.extracted) };
}

/** Enregistrement de la validation manuelle : rien n'est créé sans passage par cet écran. */
export async function updateSupplierDoc(
  id: string,
  patch: { status?: DocStatus; note?: string | null; plate?: string | null; extracted?: InvoiceExtract },
): Promise<void> {
  const { error } = await supabase
    .from("inbox_documents")
    .update({
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.note !== undefined ? { note: patch.note } : {}),
      ...(patch.plate !== undefined ? { plate: patch.plate } : {}),
      ...(patch.extracted ? { extracted: patch.extracted as never } : {}),
    })
    .eq("id", id);
  if (error) throw error;
}

/** Rattache la fiche fournisseur au document (extracted.supplier_id), sans toucher au reste. */
export async function linkDocSupplier(id: string, supplierId: string, supplierName?: string | null): Promise<void> {
  const { data, error } = await supabase.from("inbox_documents").select("extracted").eq("id", id).maybeSingle();
  if (error) throw error;
  const x = toExtract(data?.extracted);
  const next = { ...x, supplier_id: supplierId, supplier: x.supplier ?? supplierName ?? null };
  const { error: e2 } = await supabase.from("inbox_documents").update({ extracted: next as never }).eq("id", id);
  if (e2) throw e2;
}

/** Rattachement à un OR existant : bascule l'état en « Lié OR ». */
export async function linkSupplierDocToOrder(id: string, orderId: string): Promise<void> {
  const { error } = await supabase
    .from("inbox_documents")
    .update({ linked_kind: "repair_order", linked_id: orderId, status: "lie_or" })
    .eq("id", id);
  if (error) throw error;
}

/** Recherche d'un OR par numéro pour proposer un rattachement. */
export async function findOrderCandidates(term: string) {
  const t = term.trim();
  if (t.length < 3) return [];
  const { data } = await supabase
    .from("repair_orders")
    .select("id,or_number,or_date")
    .ilike("or_number", `%${t}%`)
    .limit(10);
  return data ?? [];
}

export async function supplierDocUrl(storagePath: string): Promise<string | null> {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, 3600);
  return data?.signedUrl ?? null;
}

export const ORDER_DOC_TYPE = "bon_commande_fournisseur";

/** Documents fournisseur encore à traiter (non validés, non liés, non archivés) — file existante réutilisée. */
export async function fetchPendingSupplierDocs(siteId: string | null): Promise<SupplierDoc[]> {
  let q = supabase
    .from("inbox_documents")
    .select("id,file_name,storage_path,mime_type,status,note,plate,customer_name,linked_kind,linked_id,site_id,created_at,extracted")
    .eq("doc_type", SUPPLIER_DOC_TYPE)
    .in("status", ["non_traite", "a_verifier"])
    .order("created_at", { ascending: false })
    .limit(100);
  if (siteId) q = q.or(`site_id.eq.${siteId},site_id.is.null`);
  const { data, error } = await q;
  if (error) throw error;
  // Une seule carte par document strictement identique (statut « doublon » exclu par le filtre de statut).
  return dedupeDocs((data ?? []).map((d) => ({ ...d, extracted: toExtract(d.extracted) })));
}

export type SupplierMail = { id: string; sent_at: string; from_name: string | null; from_address: string | null; to_addresses: string[] | null; cc_addresses: string[] | null; body_text: string | null; snippet: string | null; subject: string | null; detected_plate: string | null; site_id: string | null; effective_site_id: string | null; site_conflict?: boolean; files: string[]; attachments: MailAttachment[] };
export type MailAttachment = { id: string; filename: string; mime_type: string | null; storage_path: string | null; imported_doc_id: string | null };

const MAIL_PAGE = 200;
const MAIL_MAX_PAGES = 6;

/**
 * Documents opérationnels reçus par e-mail (BL/factures/avoirs), ouverts, 60 derniers jours, site effectif.
 * La catégorie de tri n'est plus un critère : un vrai BL classé « renault » remonte. Lecture paginée jusqu'à
 * obtenir `max` mails pertinents, pour qu'aucune limite avant filtrage ne masque les BL. Toute erreur est propagée.
 */
export async function fetchSupplierMails(
  siteId: string | null,
  sites: { id: string; code: string | null }[] = [],
  opts: { since?: string; until?: string; max?: number; strictSite?: boolean } = {},
): Promise<SupplierMail[]> {
  const since = opts.since ?? new Date(Date.now() - 60 * 86400000).toISOString();
  const max = opts.max ?? 50;
  type Row = Omit<SupplierMail, "files" | "effective_site_id" | "attachments"> & { triage_status: string | null; email_attachments: Omit<MailAttachment, "imported_doc_id">[] | null };
  const out: SupplierMail[] = [];
  for (let page = 0; page < MAIL_MAX_PAGES && out.length < max; page++) {
    let q = supabase
      .from("emails")
      .select("id, sent_at, from_name, from_address, to_addresses, cc_addresses, body_text, snippet, subject, detected_plate, site_id, triage_status, email_attachments(id, filename, mime_type, storage_path)")
      .eq("has_attachments", true)
      .or(supplierMailPrefilter())
      .not("triage_status", "in", `(${CLOSED_TRIAGE.join(",")})`)
      .gte("sent_at", since);
    if (opts.until) q = q.lt("sent_at", opts.until);
    const { data, error } = await q.order("sent_at", { ascending: false }).order("id").range(page * MAIL_PAGE, page * MAIL_PAGE + MAIL_PAGE - 1);
    if (error) throw new Error(`Lecture des e-mails fournisseurs impossible : ${error.message}`);
    const raw = (data ?? []) as unknown as Row[];
    const rows = raw.map((m) => ({ ...m, files: (m.email_attachments ?? []).map((a) => a.filename) }));
    const kept = operationalMails(rows, sites, siteId).filter((m) => !opts.strictSite || !siteId || m.effective_site_id === siteId);
    const attIds = kept.flatMap((m) => (m.email_attachments ?? []).map((a) => a.id));
    const imported = new Map<string, string>();
    for (let i = 0; i < attIds.length; i += 200) {
      const { data: docs, error: docErr } = await supabase.from("inbox_documents").select("id, source_email_attachment_id").in("source_email_attachment_id", attIds.slice(i, i + 200));
      if (docErr) throw new Error(`Lecture des documents déjà ajoutés impossible : ${docErr.message}`);
      for (const d of docs ?? []) if (d.source_email_attachment_id) imported.set(d.source_email_attachment_id, d.id);
    }
    for (const m of kept) {
      const docFiles = new Set(m.files);
      const attachments = (m.email_attachments ?? [])
        .filter((a) => docFiles.has(a.filename))
        .map((a) => ({ ...a, imported_doc_id: imported.get(a.id) ?? null }));
      // Mail entièrement ajouté à DDA : il sort de la file (même si le statut n'a pas pu être écrit).
      if (!mailFullyImported(attachments)) out.push({ ...m, attachments });
    }
    if (raw.length < MAIL_PAGE) break;
  }
  return out.slice(0, max);
}

/** BL déjà traité : réception validée / expédition rapprochée sur ce document, ou document rattaché à une réception. */
export function receptionDocHandled(d: { id: string; linked_kind: string | null }, handledIds: Set<string>): boolean {
  return handledIds.has(d.id) || d.linked_kind === "part_receipt";
}

export type ReceptionDoc = SupplierDoc & { received_at: string; from_mail: boolean };

/**
 * BL en attente de réception du site (60 jours) : documents « non traité » ou « à vérifier », lus comme BL ou arrivés
 * par un mail de BL, tant qu'aucune réception validée ne les porte (ni rattachement à une réception, ni expédition déjà
 * rapprochée à une commande : la carte commande les porte alors). Le statut seul ne fait jamais disparaître un BL. Lecture seule.
 */
export async function fetchReceptionDocs(siteId: string | null): Promise<ReceptionDoc[]> {
  const since = new Date(Date.now() - 60 * 86400000).toISOString();
  let q = supabase
    .from("inbox_documents")
    .select("id,file_name,storage_path,mime_type,status,note,plate,customer_name,linked_kind,linked_id,site_id,created_at,extracted,source_email_id")
    .eq("doc_type", SUPPLIER_DOC_TYPE)
    .in("status", ["non_traite", "a_verifier"])
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(500);
  if (siteId) q = q.eq("site_id", siteId);
  const { data, error } = await q;
  if (error) throw new Error(`Lecture des BL en attente impossible : ${error.message}`);
  const rows = data ?? [];
  if (!rows.length) return [];
  const ids = rows.map((d) => d.id);
  const mailIds = [...new Set(rows.map((d) => d.source_email_id).filter((v): v is string => !!v))];
  const [mails, ships, recs] = await Promise.all([
    mailIds.length ? supabase.from("emails").select("id, sent_at, subject").in("id", mailIds) : Promise.resolve({ data: [], error: null }),
    supabase.from("part_order_shipments").select("source_document_id").in("source_document_id", ids),
    supabase.from("part_receipts").select("source_document_id, status").in("source_document_id", ids),
  ]);
  const failed = mails.error ?? ships.error ?? recs.error;
  if (failed) throw new Error(`Lecture des BL en attente impossible : ${failed.message}`);
  const mailById = new Map((mails.data ?? []).map((m) => [m.id, m]));
  const handled = new Set<string>();
  for (const r of ships.data ?? []) if (r.source_document_id) handled.add(r.source_document_id);
  for (const r of recs.data ?? []) if (r.source_document_id && r.status !== "cancelled") handled.add(r.source_document_id);
  const docs = rows
    .filter((d) => !receptionDocHandled(d, handled))
    .map(({ source_email_id, ...d }) => {
      const mail = source_email_id ? mailById.get(source_email_id) : undefined;
      return { doc: { ...d, extracted: toExtract(d.extracted), received_at: mail?.sent_at ?? d.created_at, from_mail: !!source_email_id }, subject: mail?.subject ?? null };
    })
    .filter((x) => isReceptionDocKind(x.doc.extracted.doc_kind, x.subject))
    .map((x) => x.doc);
  return dedupeDocs(docs);
}

export async function getSupplierDoc(id: string): Promise<SupplierDoc | null> {
  const { data } = await supabase
    .from("inbox_documents")
    .select("id,file_name,storage_path,mime_type,status,note,plate,customer_name,linked_kind,linked_id,site_id,created_at,extracted")
    .eq("id", id)
    .maybeSingle();
  return data ? { ...data, extracted: toExtract(data.extracted) } : null;
}

/** Ajoute à DDA une pièce jointe e-mail : fichier réel → OCR → document tracé, anti-doublon. */
export async function importEmailAttachment(opts: {
  mail: SupplierMail;
  attachment: MailAttachment;
  siteId: string | null;
  userId?: string | null;
  userName?: string | null;
  fetchFile: (attachmentId: string) => Promise<{ ok: true; filename: string; mime: string; base64: string } | { ok: false; reason: string; message: string }>;
  read: (file: File) => Promise<{ file: File; extracted: InvoiceExtract; warning?: string | null }>;
  /** Lecture automatique à l'affichage : fiche créée seulement si la lecture est exploitable, statut du mail inchangé. */
  auto?: boolean;
}): Promise<{ doc: SupplierDoc | null; existing: string | null; warning?: string | null; error?: string }> {
  // Anti-doublon par pièce jointe : la vérification doit aboutir avant toute lecture (jamais d'analyse à l'aveugle).
  const findExisting = async () => {
    const { data, error } = await supabase.from("inbox_documents").select("id").eq("source_email_attachment_id", opts.attachment.id).maybeSingle();
    if (error) throw new Error(`Vérification du doublon impossible : ${error.message}`);
    return data?.id ?? null;
  };
  const dup = await findExisting();
  if (dup) return { doc: null, existing: dup };
  const f = await opts.fetchFile(opts.attachment.id);
  if (!f.ok) return { doc: null, existing: null, error: f.message };
  const bytes = Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0));
  const file = new File([bytes], f.filename, { type: f.mime });
  const r = await opts.read(file);
  if (opts.auto && !r.extracted.supplier && !(r.extracted.lines ?? []).length) {
    return { doc: null, existing: null, error: r.warning ?? "Lecture automatique incomplète." };
  }
  let doc: SupplierDoc;
  try {
    doc = await uploadSupplierDoc({
      file: r.file,
      extracted: r.extracted,
      siteId: opts.siteId,
      userId: opts.userId ?? null,
      userName: opts.userName ?? null,
      sourceEmailId: opts.mail.id,
      sourceEmailAttachmentId: opts.attachment.id,
    });
  } catch (e) {
    // Ouverture simultanée : l'index unique par pièce jointe a refusé la 2e fiche → on réutilise la fiche existante.
    const raced = await findExisting().catch(() => null);
    if (raced) return { doc: null, existing: raced };
    throw e;
  }
  const others = opts.mail.attachments.map((a) => (a.id === opts.attachment.id ? { ...a, imported_doc_id: doc.id } : a));
  if (!opts.auto && mailFullyImported(others)) {
    await supabase.from("emails").update({ triage_status: "traite" }).eq("id", opts.mail.id);
  }
  return { doc, existing: null, warning: r.warning ?? null };
}
