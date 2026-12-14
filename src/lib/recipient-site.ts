/**
 * Garage destinataire IMPRIMÉ sur un document d'achat (client livré / facturé) rapproché des garages connus.
 * Pur et testable. Sert à signaler une contradiction avec le garage où le document est classé (boîte e-mail ou site
 * actif) : jamais à réaffecter le document en silence.
 */
export type SiteIdentity = { id: string; code?: string | null; name?: string | null; legal_name?: string | null; city?: string | null; postal_code?: string | null; contact_email?: string | null; email_from_name?: string | null };

const norm = (v: unknown) => String(v ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** Mots communs à tous les garages : jamais distinctifs. */
const GENERIC = new Set(["garage", "garages", "auto", "autos", "automobile", "automobiles", "sas", "sasu", "sarl", "eurl", "societe", "ets", "saint", "contact", "mail", "www", "com", "fr"]);
const stem = (w: string) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);

const wordsOf = (vals: unknown[]) => vals.flatMap((v) => norm(v).split(" ")).filter((w) => w.length >= 4 && !GENERIC.has(w)).map(stem);

function siteWords(s: SiteIdentity): { own: Set<string>; shared: Set<string> } {
  const domain = (s.contact_email ?? "").split("@")[1]?.split(".")[0] ?? "";
  const cp = norm(s.postal_code).replace(/\s/g, "");
  const own = new Set([...wordsOf([s.name, s.legal_name, s.city, domain]), ...(/^\d{5}$/.test(cp) ? [cp] : [])]);
  // Nom d'expéditeur commun au groupe (même gérant sur plusieurs garages) : ses mots ne distinguent aucun garage.
  return { own, shared: new Set([...own, ...wordsOf([s.email_from_name])]) };
}

/** Garage désigné par le destinataire imprimé : un seul garage reconnu, sinon null (inconnu ou ambigu). */
export function recipientSiteId(customerText: string | null | undefined, sites: SiteIdentity[]): string | null {
  const text = new Set(norm(customerText).split(" ").map(stem));
  if (text.size < 2) return null;
  const all = sites.map((s) => ({ id: s.id, ...siteWords(s) }));
  // Un mot porté par un autre garage (même groupe, même gérant) ne distingue rien.
  const hits = all
    .map((s) => ({ id: s.id, n: [...s.own].filter((w) => text.has(w) && !all.some((o) => o.id !== s.id && o.shared.has(w))).length }))
    .filter((s) => s.n > 0);
  return hits.length === 1 ? hits[0]!.id : null;
}

/** Message de contrôle quand le destinataire imprimé désigne un autre garage que celui du document ; null sinon. */
export function recipientSiteConflict(customerText: string | null | undefined, docSiteId: string | null | undefined, sites: SiteIdentity[]): string | null {
  if (!docSiteId) return null;
  const printed = recipientSiteId(customerText, sites);
  if (!printed || printed === docSiteId) return null;
  const label = (id: string) => { const s = sites.find((x) => x.id === id); return s?.name ?? s?.code ?? "autre garage"; };
  return `Garage à vérifier : le destinataire imprimé (${String(customerText ?? "").replace(/\s+/g, " ").trim().slice(0, 90)}) correspond à « ${label(printed)} », alors que le document est classé sur « ${label(docSiteId)} »`;
}
