/** Périmètre de configuration seulement : aucun fournisseur du moteur pneus. */
export const FAURIE_PORTAL = "https://autoconnect.reyrey-neo.fr/autoconnect/neo/FAURIEHUBPR";
export const FAURIE_SITE_CODE = "castillon";
export const FAURIE_BLOCKER =
  "Consultation via le parcours normal du portail, lecture seule (aucun panier, devis ni commande).";

export function faurieProvider(siteId: string): string {
  return `faurie:${siteId}`;
}