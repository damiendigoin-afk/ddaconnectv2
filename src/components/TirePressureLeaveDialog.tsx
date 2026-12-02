import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { queueTirePressure, saveTourTirePressureChecked } from "@/lib/tour-tire-persistence";

export type PressureLeaveWheel = { id: string; point_key: string; point_label: string };

/** Ramène l'opérateur sur le choix pression de la roue : défilement puis focus clavier. */
function focusPressureQuestion(pointKey: string) {
  if (typeof document === "undefined") return;
  const field = Array.from(document.querySelectorAll<HTMLElement>("[data-testid]")).find(
    (el) => el.dataset["testid"] === `tire-pressure-${pointKey}`,
  );
  if (!field) return;
  field.scrollIntoView?.({ block: "center", behavior: "smooth" });
  field.querySelector<HTMLElement>('[role="radio"]:not([disabled])')?.focus({ preventScroll: true });
}

/**
 * Sortie d'une étape pneu sans réponse pression : boîte modale toujours visible à l'écran.
 * N'enregistre jamais que « false » (non contrôlée), uniquement sur clic explicite.
 */
export function TirePressureLeaveDialog(props: {
  open: boolean;
  wheels: PressureLeaveWheel[];
  /** Appelé une fois toutes les réponses « non contrôlée » enregistrées : navigation demandée. */
  onContinue: () => void | Promise<void>;
  /** Ferme la boîte sans rien enregistrer. */
  onBack: () => void;
}) {
  const { open, wheels, onContinue, onBack } = props;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const backTo = useRef<string | null>(null);
  // Libellés figés pendant la fermeture, quand la liste relue est déjà vide.
  const shown = useRef<PressureLeaveWheel[]>(wheels);
  if (wheels.length) shown.current = wheels;
  const list = wheels.length ? wheels : shown.current;
  const names = list.map((w) => w.point_label).join(", ");

  useEffect(() => {
    if (open) setError("");
  }, [open]);

  async function confirmUnchecked() {
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    setError("");
    try {
      for (const wheel of wheels) {
        try {
          await saveTourTirePressureChecked(wheel.id, false);
        } catch (cause) {
          if (typeof navigator !== "undefined" && navigator.onLine === false) queueTirePressure(wheel.id, false);
          else {
            console.error("tour_pressure_save", { wheel: wheel.point_key, error: cause });
            setError(`La réponse « non contrôlée » n’a pas été enregistrée pour ${wheel.point_label}. Réessayez.`);
            return;
          }
        }
      }
      backTo.current = null;
      await onContinue();
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  function back() {
    if (lock.current) return;
    backTo.current = list[0]?.point_key ?? null;
    onBack();
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!next) back(); }}>
      <AlertDialogContent
        className="max-h-[85dvh] w-[calc(100vw-1.5rem)] gap-3 overflow-y-auto rounded-xl border-4 border-status-watch p-4"
        onEscapeKeyDown={(event) => { if (lock.current) event.preventDefault(); }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const key = backTo.current;
          backTo.current = null;
          if (key) focusPressureQuestion(key);
        }}
      >
        <AlertDialogTitle className="text-lg font-extrabold">Pression non renseignée : {names}</AlertDialogTitle>
        <AlertDialogDescription className="text-sm text-foreground">
          {list.length > 1 ? "Ces roues n’ont" : "Cette roue n’a"} pas de réponse à la question « pression ». Revenez à la question
          pour choisir « Pression contrôlée » ou « Non contrôlée », ou continuez en déclarant la pression non contrôlée.
        </AlertDialogDescription>
        {error ? <p role="alert" className="rounded-lg border-2 border-destructive p-2 text-sm font-bold text-destructive">{error}</p> : null}
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={saving}
            aria-busy={saving}
            onClick={() => void confirmUnchecked()}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-foreground bg-foreground px-3 py-3 font-extrabold text-background disabled:opacity-60"
          >
            {saving ? <><Loader2 className="h-5 w-5 animate-spin" /> Enregistrement…</> : "Non contrôlée — continuer"}
          </button>
          <AlertDialogCancel
            disabled={saving}
            className="mt-0 min-h-12 rounded-xl border-2 border-border bg-card px-3 py-3 text-base font-bold"
          >
            Revenir à la question
          </AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
