import { useSyncExternalStore } from "react";
import { toast } from "sonner";

import { frontOfficeErrorMessage } from "@/lib/tour-notify-core";
import { closeTour } from "@/lib/tour-close.functions";
import { uploadsFailed, uploadsPending } from "@/lib/upload-tracker";

/**
 * Clôture d'un Tour Véhicule, dans l'ordre imposé :
 * vérification des uploads photo → clôture + notification Front Office
 * exécutées côté serveur (le PDF complet est généré après synchronisation des
 * photos). Aucun message de succès n'est affiché sans confirmation réelle.
 */
// Verrou synchrone par tour, partagé par tous les boutons de clôture de l'appareil :
// un double clic réutilise la clôture en cours au lieu d'en lancer une seconde.
const inflight = new Map<string, Promise<boolean>>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function isTourFinishing(tourId: string): boolean {
  return inflight.has(tourId);
}

/** État visible « Enregistrement et envoi en cours » pour les boutons de clôture. */
export function useTourFinishing(tourId: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => inflight.has(tourId),
    () => false,
  );
}

export function finishTour(args: Parameters<typeof runFinishTour>[0]): Promise<boolean> {
  const current = inflight.get(args.tourId);
  if (current) return current;
  const p = runFinishTour(args).finally(() => {
    inflight.delete(args.tourId);
    emit();
  });
  inflight.set(args.tourId, p);
  emit();
  return p;
}

async function runFinishTour(args: {
  tourId: string;
  userId: string;
  userName: string;
  source?: string;
  /** Site actif : comble un site manquant sur le tour, sans jamais l'écraser. */
  siteId?: string | null;
}): Promise<boolean> {
  if (uploadsPending() > 0) {
    toast.error("Envoi de photos en cours. Patientez avant de terminer le Tour.");
    return false;
  }
  if (uploadsFailed() > 0) {
    toast.error(
      "Une ou plusieurs photos n'ont pas été enregistrées. Réessayer avant de terminer le Tour.",
    );
    return false;
  }

  try {
    const res = await closeTour({
      data: {
        inspectionId: args.tourId,
        origin: window.location.origin,
        userName: args.userName || "Utilisateur",
        source: args.source ?? "bouton_terminer",
        siteId: args.siteId ?? null,
      },
    });
    if (!res.closed) {
      toast.error(res.error || "Le tour n’a pas pu être clôturé.");
      return false;
    }
    if (res.notified) {
      toast.success(`Tour terminé — Front Office notifié (${res.recipients.length} destinataire(s))`);
    } else {
      toast.error(
        `Tour terminé — notification Front Office non envoyée. ${frontOfficeErrorMessage(res.error)}`.trim(),
        { duration: 10_000 },
      );
    }
    return true;
  } catch (e) {
    console.error("[tour] clôture impossible", e);
    toast.error(`Le tour n’a pas pu être clôturé : ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}
