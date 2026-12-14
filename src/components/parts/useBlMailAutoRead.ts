import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";

import { usePartsCtx } from "@/components/parts/PartsUi";
import { fetchEmailAttachment } from "@/lib/email-attachment.functions";
import { readPurchaseDoc } from "@/lib/purchase-doc";
import { pendingMailState, type MailState } from "@/lib/reception-feed";
import { fetchSupplierMails, importEmailAttachment, type MailAttachment, type SupplierMail } from "@/lib/supplier-docs";
import { isDeliveryNoteMail } from "@/lib/supplier-mail-filter";

/** Lecture AUTOMATIQUE bornée : BL des derniers jours seulement, plafond par session, un seul à la fois. La liste, elle, couvre les 60 jours. */
export const BL_AUTO_READ_DAYS = 4;
const MAX_PER_SESSION = 40;
/** Mémoire de session partagée : une pièce jointe n'est lue qu'une fois (jamais à chaque rendu, saisie ou actualisation). */
const attempted = new Map<string, "reading" | "done" | { error: string }>();
let sessionReads = 0;

export type PendingBlMail = { mail: SupplierMail; attachment: MailAttachment; state: MailState; message?: string | undefined };

/**
 * BL reçus par e-mail sur le site actif (60 jours de la file existante), pas encore dans DDA : tous visibles et lisibles au clic.
 * Seuls les plus récents sont lus automatiquement par le pipeline existant, une fois par pièce jointe ; seule une fiche
 * documentaire est créée (anti-doublon par pièce jointe), jamais de commande, réception, stock ni e-mail. Vue groupe : rien.
 */
export function useBlMailAutoRead(): { pending: PendingBlMail[]; error: string | null; manual: <T>(attachmentId: string, run: () => Promise<T | null>) => Promise<T | null> } {
  const { readSite, sites, actor } = usePartsCtx();
  const qc = useQueryClient();
  const fetchFile = useServerFn(fetchEmailAttachment);
  const [, setTick] = useState(0);
  const running = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const bump = () => { if (mounted.current) setTick((t) => t + 1); };

  const q = useQuery({
    queryKey: ["supplier-mails", "bl-unread", readSite, sites.length],
    enabled: !!readSite && sites.length > 0,
    refetchInterval: 120_000,
    queryFn: async () => (await fetchSupplierMails(readSite, sites, { max: 800, strictSite: true })).filter(isDeliveryNoteMail),
  });

  const autoSince = Date.now() - BL_AUTO_READ_DAYS * 86400000;
  const todo = (q.data ?? []).flatMap((mail) => mail.attachments.filter((a) => !a.imported_doc_id).map((attachment) => ({ mail, attachment, recent: Date.parse(mail.sent_at) >= autoSince })));

  useEffect(() => {
    if (running.current || sessionReads >= MAX_PER_SESSION) return;
    const next = todo.find((t) => t.recent && !attempted.has(t.attachment.id) && !!t.mail.effective_site_id && !t.mail.site_conflict);
    if (!next) return;
    running.current = true;
    sessionReads++;
    const id = next.attachment.id;
    attempted.set(id, "reading");
    bump();
    void importEmailAttachment({ mail: next.mail, attachment: next.attachment, siteId: next.mail.effective_site_id, userId: actor.userId, userName: actor.name, fetchFile: (attId) => fetchFile({ data: { attachmentId: attId } }), read: readPurchaseDoc, auto: true })
      .then((r) => attempted.set(id, r.doc || r.existing ? "done" : { error: r.error ?? "Lecture impossible" }))
      .catch((e: unknown) => attempted.set(id, { error: e instanceof Error ? e.message : "Lecture impossible" }))
      .finally(() => {
        running.current = false;
        void qc.invalidateQueries({ queryKey: ["reception-docs"] });
        void qc.invalidateQueries({ queryKey: ["pending-docs"] });
        void qc.invalidateQueries({ queryKey: ["supplier-mails"] });
        bump();
      });
  });

  /** Import manuel d'une PJ : réservée dans la même mémoire de session, donc jamais lue en parallèle par l'automatique. */
  async function manual<T>(attachmentId: string, run: () => Promise<T | null>): Promise<T | null> {
    if (attempted.get(attachmentId) === "reading") return null;
    attempted.set(attachmentId, "reading");
    bump();
    try {
      const r = await run();
      attempted.set(attachmentId, r ? "done" : { error: "Lecture impossible" });
      return r;
    } catch (e) {
      attempted.set(attachmentId, { error: e instanceof Error ? e.message : "Lecture impossible" });
      throw e;
    } finally {
      bump();
    }
  }

  const pending: PendingBlMail[] = [];
  for (const t of todo) {
    const attempt = attempted.get(t.attachment.id);
    const state = pendingMailState(attempt, t.recent && sessionReads < MAX_PER_SESSION);
    if (state === "done") continue;
    pending.push({ mail: t.mail, attachment: t.attachment, state, message: attempt && typeof attempt === "object" ? attempt.error : undefined });
  }
  return { pending, error: q.isError ? (q.error instanceof Error ? q.error.message : "Lecture des e-mails impossible.") : null, manual };
}
