/**
 * Statut du point « Batterie » déduit du verdict explicite du test (ticket lu ou saisie).
 * Même règle que le trigger SQL sync_battery_point_status, qui fait foi à l'écriture :
 * à remplacer => défaut ; à surveiller => au moins « à surveiller » ; bonne => OK
 * seulement si aucune anomalie manuelle distincte. Sans verdict, rien n'est déduit.
 */
export type BatteryPointStatus = "unset" | "ok" | "watch" | "defect";

const RANK: Record<BatteryPointStatus, number> = { unset: 0, ok: 1, watch: 2, defect: 3 };

function asStatus(v: string | null | undefined): BatteryPointStatus {
  return v === "ok" || v === "watch" || v === "defect" ? v : "unset";
}

/** Statut imposé par un verdict connu, sinon null (verdict absent ou inconnu). */
export function batteryVerdictStatus(verdict: string | null | undefined): BatteryPointStatus | null {
  if (verdict === "a_remplacer") return "defect";
  if (verdict === "a_surveiller") return "watch";
  if (verdict === "bonne") return "ok";
  return null;
}

/**
 * Statut effectif après une écriture. `previous` = état enregistré avant l'écriture ;
 * il sert uniquement à relâcher un statut qui venait de l'ancien verdict (sans commentaire).
 */
export function syncBatteryStatus(args: {
  status: string | null | undefined;
  verdict: string | null | undefined;
  previous?: { status: string | null | undefined; verdict: string | null | undefined } | undefined;
  comment?: string | null | undefined;
}): BatteryPointStatus {
  const status = asStatus(args.status);
  const wanted = batteryVerdictStatus(args.verdict);
  if (!wanted) return status;
  if (RANK[status] < RANK[wanted]) return wanted;
  if (status === wanted || !args.previous) return status;
  // Statut plus grave que le nouveau verdict : relâché seulement s'il était la simple
  // conséquence de l'ancien verdict, inchangé par cette écriture et sans commentaire d'anomalie.
  const before = asStatus(args.previous.status);
  const fromOld = batteryVerdictStatus(args.previous.verdict);
  const synced = fromOld !== null && args.previous.verdict !== args.verdict && before === fromOld && status === before;
  return synced && !(args.comment ?? "").trim() ? wanted : status;
}

/** Message affiché quand un statut choisi est refusé par le verdict du test. */
export function batteryStatusNotice(verdict: string | null | undefined): string {
  return verdict === "a_remplacer"
    ? "Test batterie « à remplacer » : le point reste en défaut. Corrigez le verdict du test pour changer le statut."
    : "Test batterie « à surveiller » : le point ne peut pas être OK. Corrigez le verdict du test pour changer le statut.";
}
