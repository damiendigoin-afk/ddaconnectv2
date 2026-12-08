import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Mail, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { usePartsCtx } from "@/components/parts/PartsUi";
import { useMailAttachmentActions } from "@/components/parts/useMailAttachmentActions";
import { formatWorkshopTime, workshopDayBounds } from "@/lib/datetime";
import { fetchSupplierMails, getSupplierDoc, type MailAttachment, type SupplierDoc, type SupplierMail } from "@/lib/supplier-docs";
import { isDeliveryNoteMail } from "@/lib/supplier-mail-filter";

/**
 * BL reçus aujourd'hui (jour Europe/Paris) par e-mail sur le site actif. Simple liste : aucune lecture de PJ,
 * aucune réception ni mouvement de stock. « Réceptionner » lance l'ajout explicite puis le rapprochement habituel.
 */
export function TodayBlMails({ onDoc }: { onDoc: (doc: SupplierDoc) => void }) {
  const { readSite, sites, siteName } = usePartsCtx();
  const act = useMailAttachmentActions();
  const [opening, setOpening] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["supplier-mails", "today-bl", readSite, sites.length],
    enabled: sites.length > 0,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { start, end } = workshopDayBounds();
      const mails = await fetchSupplierMails(readSite, sites, { since: start, until: end, max: 200, strictSite: true });
      return mails.filter(isDeliveryNoteMail);
    },
  });

  async function receive(m: SupplierMail, a: MailAttachment) {
    if (opening || act.importing) return;
    setOpening(a.id);
    try {
      const r = a.imported_doc_id ? { docId: a.imported_doc_id, doc: null } : await act.importAttachment(m, a);
      if (!r) return;
      const doc = r.doc ?? (await getSupplierDoc(r.docId));
      if (doc) onDoc(doc); else toast.error("Document introuvable.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Ouverture impossible");
    } finally {
      setOpening(null);
    }
  }

  const mails = q.data ?? [];
  const link = "text-xs font-extrabold uppercase underline disabled:opacity-50";
  return (
    <section className="space-y-2" data-testid="today-bl-mails">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase text-muted-foreground">BL reçus aujourd’hui par e-mail{q.data ? ` (${mails.length})` : ""}</h2>
        <button type="button" onClick={() => void q.refetch()} disabled={q.isFetching} className={`inline-flex items-center gap-1 ${link}`}>
          <RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} />Actualiser
        </button>
      </div>
      {q.isError ? (
        <p role="alert" className="rounded-xl border-2 border-destructive bg-card p-3 text-sm font-bold text-destructive">
          {q.error instanceof Error ? q.error.message : "Lecture des e-mails impossible."} Touchez « Actualiser » pour réessayer.
        </p>
      ) : q.isPending ? (
        <p className="card-surface p-3 text-sm text-muted-foreground">Chargement des BL du jour…</p>
      ) : !mails.length ? (
        <p className="card-surface p-3 text-sm text-muted-foreground">
          Aucun BL reçu par e-mail aujourd’hui sur ce site. Les BL déjà ajoutés à DDA et les autres jours sont dans{" "}
          <Link to="/pieces-achats/documents" className="font-bold underline">Documents à traiter</Link>.
        </p>
      ) : (
        <div className="max-h-96 divide-y-2 divide-border overflow-y-auto rounded-xl border-2 border-border bg-card">
          {mails.map((m) => (
            <div key={m.id} className="p-2 text-sm">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <span className="flex min-w-0 items-center gap-1.5"><Mail className="h-4 w-4 shrink-0 text-brand" /><b className="truncate">{m.from_name ?? m.from_address}</b></span>
                <span className="shrink-0 text-xs font-bold tabular-nums">{formatWorkshopTime(m.sent_at)}</span>
              </div>
              <div className="truncate text-xs text-muted-foreground">{m.subject || "(sans objet)"}{!readSite ? ` · ${siteName(m.effective_site_id)}` : ""}</div>
              {m.attachments.map((a) => (
                <div key={a.id} className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-0 flex-1 truncate text-xs font-bold">{a.filename}</span>
                  {act.failed[a.id] ? <span className="text-xs font-bold text-destructive">{act.failed[a.id]}</span> : null}
                  <button type="button" className={link} disabled={act.previewing === a.id} onClick={() => void act.preview(a)}>{act.previewing === a.id ? "Ouverture…" : "Voir le PDF"}</button>
                  <button type="button" className="rounded-md bg-brand px-2 py-1 text-xs font-extrabold uppercase text-brand-foreground disabled:opacity-50" disabled={opening !== null || act.importing !== null} onClick={() => void receive(m, a)}>
                    {opening === a.id ? "Lecture…" : "Réceptionner"}
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
