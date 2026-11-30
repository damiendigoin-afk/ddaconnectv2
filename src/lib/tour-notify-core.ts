export type ProviderSendResult = {
  ok: boolean;
  id?: string | undefined;
  error?: string | undefined;
};

export type FrontOfficeSendStatus = "sent" | "failed";

export function normalizeFrontOfficeRecipients(rows: Array<{ email?: unknown }>): string[] {
  return Array.from(
    new Set(
      rows
        .map((row) => (typeof row.email === "string" ? row.email.trim().toLowerCase() : ""))
        .filter(Boolean),
    ),
  );
}

function stableRecipientToken(recipient: string): string {
  let hash = 2166136261;
  for (const char of recipient.trim().toLowerCase()) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Empreinte stable du contenu envoyé (sujet, corps, pièces jointes). */
export function payloadFingerprint(parts: unknown[]): string {
  return stableRecipientToken(JSON.stringify(parts));
}

/**
 * Clé d'idempotence : identique pour UNE même requête (retry => dédoublonné
 * par le fournisseur), différente dès que le contenu change (jamais de 409
 * invalid_idempotent_request).
 */
export function frontOfficeIdempotencyKey(args: {
  inspectionId: string;
  recipient: string;
  mode: "automatic" | "manual";
  attemptId?: string;
  /** Numéro de réservation automatique : clé stable pour une même réservation. */
  attempt?: number;
  payload?: string;
}): string {
  let key = `tour-fo-${args.mode}-${args.inspectionId}-${stableRecipientToken(args.recipient)}`;
  if (args.mode === "manual" && args.attemptId) key += `-${args.attemptId}`;
  if (args.mode === "automatic" && args.attempt) key += `-a${args.attempt}`;
  if (args.payload) key += `-${args.payload}`;
  return key;
}

export const UNCERTAIN_SEND_MESSAGE =
  "Issue de l’envoi incertaine — vérifiez l’historique des envois avant tout renvoi manuel.";

/** Message lisible pour un échec de notification (jamais le JSON brut du fournisseur). */
export function frontOfficeErrorMessage(raw: string | null | undefined): string {
  const t = String(raw ?? "");
  if (!t.trim()) return "";
  if (/invalid_idempotent_request|concurrent_idempotent_requests|idempotency key|issue incertaine/i.test(t))
    return UNCERTAIN_SEND_MESSAGE;
  if (/^\s*[{[]/.test(t) || /statusCode|"name"\s*:/.test(t)) {
    const code = /"statusCode"\s*:\s*(\d+)/.exec(t)?.[1];
    return `Le service d’envoi a refusé le message${code ? ` (code ${code})` : ""}. Renvoyez la notification depuis le rapport.`;
  }
  return t;
}

export function acceptedProviderSend(result: ProviderSendResult): boolean {
  return result.ok === true && typeof result.id === "string" && result.id.trim().length > 0;
}

export function emailLogOutcome(result: ProviderSendResult): {
  status: FrontOfficeSendStatus;
  provider_id: string | null;
  error_message: string | null;
} {
  if (acceptedProviderSend(result)) {
    return { status: "sent", provider_id: result.id?.trim() ?? null, error_message: null };
  }
  return {
    status: "failed",
    provider_id: result.id?.trim() || null,
    error_message: (result.error || "Le fournisseur n'a pas confirmé l'envoi").slice(0, 500),
  };
}

export function aggregateFrontOfficeResults(results: ProviderSendResult[]): "sent" | "partial" | "failed" {
  const accepted = results.filter(acceptedProviderSend).length;
  if (accepted === results.length && results.length > 0) return "sent";
  if (accepted > 0) return "partial";
  return "failed";
}

export function assertUsablePdf(base64: string): void {
  if (!base64 || base64.length < 100 || !base64.startsWith("JVBERi0")) {
    throw new Error("Le PDF du compte-rendu est vide ou invalide");
  }
}

export type ClaimOutcome = "sent" | "failed" | "uncertain";

/**
 * Issue durable d'un envoi réservé :
 * - "sent" : accepté avec identifiant fournisseur ;
 * - "failed" : refus certain (4xx hors 409) — une nouvelle réservation est permise ;
 * - "uncertain" : 409, 5xx, réseau, réponse sans identifiant — jamais renvoyé automatiquement.
 */
export function classifyProviderOutcome(result: ProviderSendResult & { status?: number | undefined }): ClaimOutcome {
  if (acceptedProviderSend(result)) return "sent";
  const st = Number(result.status ?? 0);
  if (st >= 400 && st < 500 && st !== 409) return "failed";
  if (st === 0 && /not configured/i.test(result.error ?? "")) return "failed";
  return "uncertain";
}

export type ClaimResult = { claimed: boolean; attempt: number; status: string };

/** Message honnête pour un destinataire non réservé (jamais présenté comme un succès sauf "sent"). */
export function unclaimedMessage(status: string): string {
  if (status === "sent") return "déjà notifié";
  if (status === "reserved") return "envoi déjà en cours depuis une autre demande";
  if (status === "uncertain") return "issue d'un envoi précédent incertaine — vérifier avant tout renvoi manuel";
  return "réservation impossible — aucun envoi";
}
