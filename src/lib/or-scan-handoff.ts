import type { OrScanSource } from "./or-scan-intake";

/**
 * Relais en mémoire vers le parcours commun de l'Atelier : photo d'OR à lire, ou n° d'OR inconnu
 * à identifier par saisie. Usage unique, rien n'est persisté ici.
 */
export type OrHandoff = { photo: OrScanSource } | { orNumber: string };
let pending: OrHandoff | null = null;

export function handOrToAtelier(h: OrHandoff): void {
  pending = h;
}

/** Récupère la demande en attente et vide le relais (un seul traitement, même en double montage). */
export function takeOrHandoff(): OrHandoff | null {
  const h = pending;
  pending = null;
  return h;
}
