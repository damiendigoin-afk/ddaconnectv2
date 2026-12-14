import { useState } from "react";
import { toast } from "sonner";

import { orderDocSignedUrl } from "@/lib/order-docs";
import { docOriginalLabel } from "@/lib/order-docs-rules";

/**
 * Accès au fichier d'origine d'un document fournisseur déjà enregistré (BL lu, déposé ou reçu par e-mail).
 * Lien signé court généré au clic (droits du site vérifiés par le stockage), nouvel onglet :
 * jamais de relecture, d'import ni de réception, et l'écran en cours garde sa saisie.
 */
export function DocOriginalButton({ doc, className = "" }: { doc: { storage_path: string | null; mime_type: string | null; file_name: string | null }; className?: string }) {
  const [busy, setBusy] = useState(false);
  if (!doc.storage_path) return null;
  const path = doc.storage_path;
  async function open(download: boolean) {
    if (busy) return;
    setBusy(true);
    // Onglet ouvert tout de suite (Safari bloque window.open après un await).
    const w = download ? null : window.open("", "_blank");
    try {
      const url = await orderDocSignedUrl(path, download);
      if (!url) { w?.close(); return void toast.error("Document inaccessible (droits du site ou fichier absent)."); }
      if (w) w.location.href = url; else window.location.href = url;
    } catch {
      w?.close();
      toast.error("Document inaccessible (droits du site ou fichier absent).");
    } finally {
      setBusy(false);
    }
  }
  const cls = "underline disabled:opacity-50";
  return (
    <div className={`flex flex-wrap gap-3 text-xs font-extrabold uppercase ${className}`} data-testid="doc-original">
      <button type="button" className={cls} disabled={busy} title={doc.file_name ?? undefined} onClick={(e) => { e.stopPropagation(); void open(false); }}>{busy ? "Ouverture…" : docOriginalLabel(doc.mime_type, doc.file_name)}</button>
      <button type="button" className={cls} disabled={busy} onClick={(e) => { e.stopPropagation(); void open(true); }}>Télécharger</button>
    </div>
  );
}
