/** Périmètre de configuration seulement : aucun fournisseur du moteur pneus. */
export const FAURIE_PORTAL = "https://autoconnect.reyrey-neo.fr/autoconnect/neo/FAURIEHUBPR";
export const FAURIE_SITE_CODE = "castillon";
export const FAURIE_BLOCKER =
  "Consultation bloquée : méthode d’authentification et de lecture serveur autorisée à confirmer auprès de Faurie / Reynolds & Reynolds.";

export function faurieProvider(siteId: string): string {
  return `faurie:${siteId}`;
}