import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { usePartsCtx } from "@/components/parts/PartsUi";
import { fetchEmailAttachment, openEmailAttachment } from "@/lib/email-attachment.functions";
import { readPurchaseDoc } from "@/lib/purchase-doc";
import { importEmailAttachment, type MailAttachment, type SupplierDoc, type SupplierMail } from "@/lib/supplier-docs";

/** Actions communes sur une pièce jointe e-mail fournisseur : aperçu et ajout explicite à DDA (jamais automatique). */
export function useMailAttachmentActions() {
  const { writeSite, actor } = usePartsCtx();
  const qc = useQueryClient();
  const fetchFile = useServerFn(fetchEmailAttachment);
  const openFile = useServerFn(openEmailAttachment);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [importing, setImporting] = useState<string | null>(null);
  const [failed, setFailed] = useState<Record<string, string>>({});

  async function preview(a: MailAttachment) {
    // Ouvre la fenêtre tout de suite (évite le bloqueur de pop-up), puis y charge le fichier.
    const win = window.open("", "_blank");
    setPreviewing(a.id);
    try {
      const r = await openFile({ data: { attachmentId: a.id } });
      if (!r.ok) { win?.close(); toast.error(r.message); }
      else if (win) win.location.href = r.url; else window.open(r.url, "_blank");
    } catch (e) {
      win?.close();
      toast.error(e instanceof Error ? e.message : "Ouverture impossible");
    } finally {
      setPreviewing(null);
    }
  }

  /** Ajoute la pièce jointe à DDA (lecture du document comprise). null = échec déjà signalé. */
  async function importAttachment(m: SupplierMail, a: MailAttachment): Promise<{ docId: string; doc: SupplierDoc | null; existing: boolean } | null> {
    const siteId = m.effective_site_id ?? writeSite;
    if (!siteId) { toast.error("Site ambigu : choisissez le site actif dans la barre du haut."); return null; }
    setImporting(a.id);
    try {
      const r = await importEmailAttachment({ mail: m, attachment: a, siteId, userId: actor.userId, userName: actor.name, fetchFile: (id) => fetchFile({ data: { attachmentId: id } }), read: readPurchaseDoc });
      if (r.existing) { toast.info("Déjà ajouté à DDA."); return { docId: r.existing, doc: null, existing: true }; }
      if (r.error || !r.doc) { setFailed((f) => ({ ...f, [a.id]: r.error ?? "Import impossible" })); return null; }
      if (r.warning) toast.warning(r.warning);
      toast.success(`${a.filename} ajouté à DDA`);
      void qc.invalidateQueries({ queryKey: ["supplier-mails"] });
      void qc.invalidateQueries({ queryKey: ["pending-docs"] });
      void qc.invalidateQueries({ queryKey: ["reception-docs"] });
      return { docId: r.doc.id, doc: r.doc, existing: false };
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import impossible");
      return null;
    } finally {
      setImporting(null);
    }
  }

  return { previewing, importing, failed, preview, importAttachment };
}
