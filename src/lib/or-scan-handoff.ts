/**
 * Relais en mémoire d'une photo d'OR vers le parcours commun de l'Atelier (lecture complète,
 * journal privé, Ixellio, écran de vérification). Usage unique : la photo n'est jamais persistée ici.
 */
let pending: File | null = null;

export function handOrScanToAtelier(file: File): void {
  pending = file;
}

/** Récupère la photo en attente et vide le relais (un seul traitement, même en double montage). */
export function takeOrScanHandoff(): File | null {
  const f = pending;
  pending = null;
  return f;
}
