import { brandedEmail, emailButton, sendEmail } from "./email.server";
import {
  classifyProviderOutcome,
  frontOfficeErrorMessage,
  UNCERTAIN_SEND_MESSAGE,
  frontOfficeIdempotencyKey,
  normalizeFrontOfficeRecipients,
  unclaimedMessage,
} from "./tour-notify-core";
import { claimTourRecipient, settleTourRecipient } from "./tour-notify-claim.server";

type Row = Record<string, unknown>;

/**
 * Filet de sécurité de la notification Front Office.
 *
 * Utilisé uniquement si le service complet (`tour-notify.server`, qui génère le
 * PDF) ne peut pas être chargé ou lève une exception dans le runtime serveur.
 * Il ne crée PAS un second système : mêmes destinataires paramétrés, même
 * service d'envoi, même clé d'idempotence — donc aucun doublon possible si le
 * service complet avait déjà envoyé le message. Seule la pièce jointe manque.
 */
// Chargement unique du client serveur (évite des imports concurrents divergents).
let adminModule: Promise<typeof import("@/integrations/supabase/client.server")> | undefined;
const loadAdmin = () => (adminModule ??= import("@/integrations/supabase/client.server"));

export async function sendTourFallbackNotice(args: {
  inspectionId: string;
  origin: string;
  logId: string | null;
  reason: string;
}): Promise<{ ok: boolean; recipients: string[]; error: string }> {
  const sb = (await loadAdmin()).supabaseAdmin;

  const { data: insp } = await sb
    .from("vehicle_inspections")
    .select("id, site_id, status, vehicle:vehicles(plate)")
    .eq("id", args.inspectionId)
    .single();
  if (!insp) return { ok: false, recipients: [], error: "Tour introuvable" };

  const siteId = typeof (insp as Row)["site_id"] === "string" ? ((insp as Row)["site_id"] as string) : null;
  let query = sb.from("tour_notification_recipients").select("email, site_id").eq("active", true);
  if (siteId) query = query.or(`site_id.eq.${siteId},site_id.is.null`);
  const { data: recRows } = await query;
  const recipients = normalizeFrontOfficeRecipients((recRows ?? []) as Row[]);
  if (!recipients.length) {
    if (args.logId) {
      await sb
        .from("tour_notifications")
        .update({
          status: "no_recipients",
          error_message: "Aucun destinataire Front Office configuré pour cet établissement",
        })
        .eq("id", args.logId);
    }
    return { ok: false, recipients: [], error: "Aucun destinataire Front Office configuré" };
  }

  const vehicle = ((insp as Row)["vehicle"] ?? null) as Row | null;
  const plate = typeof vehicle?.["plate"] === "string" ? (vehicle["plate"] as string) : "Sans plaque";
  const link = `${args.origin.replace(/\/+$/, "")}/tour/${args.inspectionId}/rapport`;
  const subject = `Tour de véhicule terminé – ${plate}`;
  const html = brandedEmail(
    `<p style="font-size:16px;margin:0 0 20px 0;">Le Tour Véhicule de <strong>${plate}</strong> est terminé.</p>
     <div style="text-align:center;padding:8px 0 16px 0;">${emailButton("Ouvrir le compte-rendu", link)}</div>
     <p style="font-size:13px;color:#71717a;">Le rapport PDF n'a pas pu être joint : le détail complet reste consultable en ligne.</p>`,
    { preview: `Tour terminé – ${plate}` },
  );

  // Même réservation atomique que le service complet : jamais deux envois
  // automatiques pour un même tour et destinataire.
  const outcomes: Array<{ accepted: boolean; already: boolean; error: string }> = await Promise.all(
    recipients.map(async (to) => {
      const claim = await claimTourRecipient(sb, args.inspectionId, to);
      if (!claim.claimed) {
        return { accepted: claim.status === "sent", already: claim.status === "sent", error: `${to} : ${unclaimedMessage(claim.status)}` };
      }
      const { data: log } = await sb
        .from("email_logs")
        .insert({
          inspection_id: args.inspectionId,
          recipient: to,
          subject,
          kind: "rapport_front_office",
          status: "pending",
        })
        .select("id")
        .single();
      let res: { ok: boolean; status?: number | undefined; id?: string | undefined; error?: string | undefined };
      try {
        res = await sendEmail({
          to,
          subject,
          html,
          idempotencyKey: frontOfficeIdempotencyKey({
            inspectionId: args.inspectionId,
            recipient: to,
            mode: "automatic",
            attempt: claim.attempt,
          }),
        });
      } catch (e) {
        res = { ok: false, status: 0, error: e instanceof Error ? e.message : String(e) };
      }
      const outcome = classifyProviderOutcome(res);
      const accepted = outcome === "sent";
      const error = accepted ? null : `${outcome === "uncertain" ? "Issue incertaine : " : ""}${res.error ?? "Envoi non confirmé"}`.slice(0, 500);
      if (log?.id) {
        await sb
          .from("email_logs")
          .update({
            status: accepted ? "sent" : "failed",
            provider_id: accepted ? (res.id ?? null) : null,
            error_message: error,
          })
          .eq("id", log.id);
      }
      await settleTourRecipient(sb, {
        inspectionId: args.inspectionId,
        recipient: to,
        attempt: claim.attempt,
        status: outcome,
        providerId: accepted ? (res.id ?? null) : null,
        error,
      });
      return {
        accepted,
        already: false,
        error: accepted ? "" : outcome === "uncertain" ? UNCERTAIN_SEND_MESSAGE : frontOfficeErrorMessage(error),
      };
    }),
  );

  const accepted = outcomes.filter((o) => o.accepted).length;
  const status =
    outcomes.every((o) => o.already) ? "skipped" : accepted === outcomes.length ? "sent" : accepted > 0 ? "partial" : "failed";
  const firstError = outcomes.find((o) => !o.accepted)?.error ?? "";
  if (args.logId) {
    await sb
      .from("tour_notifications")
      .update({
        status,
        recipients,
        error_message: `Envoi de secours sans PDF (${args.reason})`.slice(0, 500),
      })
      .eq("id", args.logId);
  }
  return {
    ok: accepted === outcomes.length,
    recipients,
    error: accepted === outcomes.length ? "" : firstError || "Envoi de secours non confirmé",
  };
}
