/**
 * Bouton interne « Ouvrir Faurie et copier la référence » (devis pneus).
 * Ouverture du portail synchrone dans le geste utilisateur ; copie
 * presse-papiers asynchrone, jamais attendue avant l'ouverture.
 */
export const FAURIE_PORTAL_URL = "https://autoconnect.reyrey-neo.fr/autoconnect/neo/FAURIEHUBPR";

export function isFaurieOffer(offer: { supplier?: string | null; available?: boolean }): boolean {
  return offer.available !== false && offer.supplier === "faurie";
}

export function faurieOfferRef(offer: { supplierRef?: string | null }): string | null {
  const ref = (offer.supplierRef ?? "").trim();
  return ref || null;
}

export type FaurieCopyResult =
  | { status: "copied"; ref: string }
  | { status: "copy_failed"; ref: string }
  | { status: "no_ref" };

type Deps = {
  open: (url: string, target: string, features: string) => unknown;
  writeText?: ((text: string) => Promise<void>) | null;
};

/** Ouvre le portail immédiatement puis tente la copie. */
export function openFaurieAndCopy(ref: string | null, deps: Deps): { opened: true; copy: Promise<FaurieCopyResult> } {
  deps.open(FAURIE_PORTAL_URL, "_blank", "noopener,noreferrer");
  if (!ref) return { opened: true, copy: Promise.resolve({ status: "no_ref" }) };
  const write = deps.writeText;
  if (!write) return { opened: true, copy: Promise.resolve({ status: "copy_failed", ref }) };
  let p: Promise<void>;
  try {
    p = write(ref);
  } catch {
    return { opened: true, copy: Promise.resolve({ status: "copy_failed", ref }) };
  }
  return {
    opened: true,
    copy: p.then(
      () => ({ status: "copied" as const, ref }),
      () => ({ status: "copy_failed" as const, ref }),
    ),
  };
}
