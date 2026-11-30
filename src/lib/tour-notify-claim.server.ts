import type { ClaimOutcome, ClaimResult } from "./tour-notify-core";

type Rpc = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

/**
 * Réservation atomique (contrainte unique en base) d'UNE notification
 * automatique par tour et destinataire. Toute erreur = pas de réservation = aucun envoi.
 */
export async function claimTourRecipient(client: unknown, inspectionId: string, recipient: string): Promise<ClaimResult> {
  const sb = client as Rpc;
  try {
    const { data, error } = await sb.rpc("claim_tour_notification", {
      _inspection: inspectionId,
      _recipient: recipient,
    });
    if (error || !data || typeof data !== "object") {
      console.error("[tour-notify] réservation impossible", error?.message ?? "réponse vide");
      return { claimed: false, attempt: 0, status: "error" };
    }
    const d = data as Record<string, unknown>;
    return { claimed: d["claimed"] === true, attempt: Number(d["attempt"] ?? 0), status: String(d["status"] ?? "") };
  } catch (e) {
    console.error("[tour-notify] réservation impossible", e instanceof Error ? e.message : e);
    return { claimed: false, attempt: 0, status: "error" };
  }
}

/** Issue d'une réservation automatique (attempt) ou succès d'un renvoi manuel (attempt null). */
export async function settleTourRecipient(
  client: unknown,
  args: { inspectionId: string; recipient: string; attempt: number | null; status: ClaimOutcome; providerId: string | null; error: string | null },
): Promise<void> {
  const sb = client as Rpc;
  try {
    const { error } = await sb.rpc("settle_tour_notification", {
      _inspection: args.inspectionId,
      _recipient: args.recipient,
      _attempt: args.attempt,
      _status: args.status,
      _provider_id: args.providerId,
      _error: args.error,
    });
    if (error) console.error("[tour-notify] issue non enregistrée", error.message);
  } catch (e) {
    console.error("[tour-notify] issue non enregistrée", e instanceof Error ? e.message : e);
  }
}
