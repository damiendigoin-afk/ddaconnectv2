import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";

import { usePartsCtx } from "@/components/parts/PartsUi";
import { fetchEmailAttachment } from "@/lib/email-attachment.functions";
import { readPurchaseDoc } from "@/lib/purchase-doc";
import { fetchSupplierMails, importEmailAttachment, type MailAttachment, type SupplierMail } from "@/lib/supplier-docs";
import { isDeliveryNoteMail } from "@/lib/supplier-mail-filter";

/** BL e-mail lus automatiquement : fenêtre récente et plafond par session, un seul à la fois. */
export const BL_AUTO_READ_DAYS = 4;
const MAX_PER_SESSION = 40;
/** Une pièce jointe n'est lue qu'une fois par session (jamais à chaque rendu, saisie ou actualisation). */
const attempted = new Map<string, "reading" | "done" | { error: string }>();
let sessionReads = 0;

export type PendingBlMail = { mail: SupplierMail; attachment: MailAttachment; state: "queued" | "reading" | "failed"; message?: string | undefined };

/**
 * BL reçus par e-mail sur le site actif, pas encore dans DDA : lecture progressive par le pipeline existant
 * (même lecture que « Ajouter à DDA »), une fois par pièce jointe ; seule une fiche documentaire est créée
 * (anti-doublon par pièce jointe), jamais de commande, réception, stock ni e-mail. Vue groupe : aucune lecture.
 */
export function useBlMailAutoRead(): { pending: PendingBlMail[]; error: string | null } {
  const { readSite, sites, actor } = usePartsCtx();
  const qc = useQueryClient();
  const fetchFile = useServerFn(fetchEmailAttachment);
  const [, setTick] = useState(0);
  const running = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const q = useQuery({
    queryKey: ["supplier-mails", "bl-auto", readSite, sites.length],
    enabled: !!readSite && sites.length > 0,
    refetchInterval: 60_000,
    queryFn: async () => {
      const since = new Date(Date.now() - BL_AUTO_READ_DAYS * 86400000).toISOString();
      const mails = await fetchSupplierMails(readSite, sites, { since, max: 80, strictSite: true });
      return mails.filter(isDeliveryNoteMail);
    },
  });

  const todo = (q.data ?? []).flatMap((mail) => mail.attachments.filter((a) => !a.imported_doc_id).map((attachment) => ({ mail, attachment })));

  useEffect(() => {
    if (running.current) return;
    const next = todo.find((t) => !attempted.has(t.attachment.id));
    if (!next || sessionReads >= MAX_PER_SESSION || !next.mail.effective_site_id) return;
    running.current = true;
    sessionReads++;
    const id = next.attachment.id;
    attempted.set(id, "reading");
    setTick((t) => t + 1);
    void importEmailAttachment({ mail: next.mail, attachment: next.attachment, siteId: next.mail.effective_site_id, userId: actor.userId, userName: actor.name, fetchFile: (attId) => fetchFile({ data: { attachmentId: attId } }), read: readPurchaseDoc, auto: true })
      .then((r) => attempted.set(id, r.doc || r.existing ? "done" : { error: r.error ?? "Lecture impossible" }))
      .catch((e: unknown) => attempted.set(id, { error: e instanceof Error ? e.message : "Lecture impossible" }))
      .finally(() => {
        running.current = false;
        void qc.invalidateQueries({ queryKey: ["reception-docs"] });
        void qc.invalidateQueries({ queryKey: ["pending-docs"] });
        void qc.invalidateQueries({ queryKey: ["supplier-mails"] });
        if (mounted.current) setTick((t) => t + 1);
      });
  });

  const pending = todo
    .filter((t) => attempted.get(t.attachment.id) !== "done")
    .map((t): PendingBlMail => {
      const s = attempted.get(t.attachment.id);
      if (s && typeof s === "object") return { ...t, state: "failed", message: s.error };
      return { ...t, state: s === "reading" ? "reading" : "queued" };
    });
  return { pending, error: q.isError ? (q.error instanceof Error ? q.error.message : "Lecture des e-mails impossible.") : null };
}
