/**
 * Enregistrement automatique du kilométrage SAISI MANUELLEMENT (tour véhicule).
 *
 * Règles :
 * - seule une saisie manuelle valide est enregistrée sans clic (pause de frappe
 *   ou sortie du champ) ; une lecture OCR affichée seule ou l'ancienne valeur
 *   du véhicule ne le sont jamais ;
 * - vide / invalide ne devient jamais zéro ; une valeur inférieure au dernier
 *   kilométrage connu attend une validation explicite (bouton ou navigation) ;
 * - une seule écriture à la fois : la requête suivante part après la précédente
 *   avec la toute dernière valeur (pas d'écrasement par une ancienne requête),
 *   et une valeur déjà enregistrée n'est jamais réécrite (blur + minuterie + clic).
 */
import { parseMileageInput } from "@/lib/mileage-capture";

export const MILEAGE_AUTOSAVE_DELAY_MS = 700;

export type MileageSaveState =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "saving" }
  | { kind: "saved"; km: number }
  | { kind: "needs_confirm"; km: number; previous: number }
  | { kind: "invalid" }
  | { kind: "error" };

type Target =
  | { kind: "none" }
  | { kind: "done"; km: number }
  | { kind: "invalid" }
  | { kind: "lower"; km: number; previous: number }
  | { kind: "save"; km: number };

export type MileageAutosaveOptions = {
  save: (km: number) => Promise<void>;
  /** Dernier kilométrage connu à l'ouverture de la carte (référence figée). */
  previous: number | null;
  /** Valeur déjà enregistrée pour ce tour, le cas échéant. */
  initial: number | null;
  onState: (state: MileageSaveState) => void;
  onSaved: (km: number) => void;
  /** Validation explicite d'une valeur inférieure à la référence. */
  confirmLower: (km: number, previous: number) => boolean;
  /** false : aucune écriture sans clic (mise à jour hors tour). */
  auto?: boolean;
  delayMs?: number;
};

export class MileageAutosave {
  private raw: string;
  private manual = false;
  private explicit = false;
  private approvedLower: number | null = null;
  private lastSaved: number | null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private worker: Promise<boolean> | null = null;
  private disposed = false;

  constructor(private readonly o: MileageAutosaveOptions) {
    this.lastSaved = o.initial;
    this.raw = o.initial ? String(o.initial) : "";
  }

  /** Frappe de l'opérateur (y compris correction d'une lecture OCR). */
  setManual(raw: string) {
    this.raw = raw;
    this.manual = true;
    this.explicit = false;
    this.approvedLower = null;
    this.clearTimer();
    const t = this.target();
    if (t.kind === "save") {
      this.emit({ kind: "pending" });
      this.timer = setTimeout(() => {
        this.timer = null;
        void this.run();
      }, this.o.delayMs ?? MILEAGE_AUTOSAVE_DELAY_MS);
    } else if (t.kind === "lower") this.emit({ kind: "needs_confirm", km: t.km, previous: t.previous });
    else if (t.kind === "done") this.emit({ kind: "saved", km: t.km });
    else this.emit({ kind: "idle" });
  }

  /** Lecture OCR affichée : proposition seulement, jamais enregistrée sans clic. */
  setDetected(raw: string) {
    this.raw = raw;
    this.manual = false;
    this.explicit = false;
    this.approvedLower = null;
    this.clearTimer();
    this.emit({ kind: "idle" });
  }

  /** Sortie du champ : enregistre tout de suite ce que la minuterie attendait. */
  blur() {
    if (this.timer) void this.run();
  }

  /** Clic « Confirmer le kilométrage » : action explicite et réessai. */
  async confirm(): Promise<boolean> {
    const km = parseMileageInput(this.raw);
    if (!km) {
      this.emit({ kind: "invalid" });
      return false;
    }
    const prev = this.o.previous;
    if (prev != null && km < prev && km !== this.lastSaved) {
      if (!this.o.confirmLower(km, prev)) return false;
      this.approvedLower = km;
    }
    this.explicit = true;
    return this.run();
  }

  /**
   * Avant de quitter la zone : attend l'enregistrement de la dernière valeur.
   * false = ne pas poursuivre (échec, valeur invalide ou validation refusée).
   */
  async flush(): Promise<boolean> {
    const ok = await this.run();
    const t = this.target();
    if (t.kind === "lower") {
      if (!this.o.confirmLower(t.km, t.previous)) return false;
      this.approvedLower = t.km;
      return this.run();
    }
    return ok;
  }

  /** Montage (ou remontage) de la carte : l'état d'écran est de nouveau publié. */
  attach() {
    this.disposed = false;
  }

  /** Démontage : dernière saisie en attente enregistrée au mieux, sans état d'écran. */
  dispose() {
    const waiting = this.timer !== null;
    this.disposed = true;
    if (waiting) void this.run();
  }

  private emit(state: MileageSaveState) {
    if (!this.disposed) this.o.onState(state);
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private target(): Target {
    if (!this.raw) return { kind: "none" };
    const km = parseMileageInput(this.raw);
    if (!km) return this.manual ? { kind: "invalid" } : { kind: "none" };
    if (km === this.lastSaved) return { kind: "done", km };
    if (!this.explicit && !(this.manual && this.o.auto !== false)) return { kind: "none" };
    const prev = this.o.previous;
    if (prev != null && km < prev && this.approvedLower !== km) return { kind: "lower", km, previous: prev };
    return { kind: "save", km };
  }

  private run(): Promise<boolean> {
    this.clearTimer();
    if (!this.worker) {
      this.worker = this.loop().finally(() => {
        this.worker = null;
      });
    }
    return this.worker;
  }

  private async loop(): Promise<boolean> {
    for (;;) {
      const t = this.target();
      if (t.kind === "none") return true;
      if (t.kind === "done") {
        this.emit({ kind: "saved", km: t.km });
        return true;
      }
      if (t.kind === "invalid") {
        this.emit({ kind: "invalid" });
        return false;
      }
      if (t.kind === "lower") {
        this.emit({ kind: "needs_confirm", km: t.km, previous: t.previous });
        return false;
      }
      this.emit({ kind: "saving" });
      try {
        await this.o.save(t.km);
      } catch {
        // La saisie a changé pendant la requête en échec : on tente la dernière valeur.
        const next = this.target();
        if (next.kind === "save" && next.km !== t.km) continue;
        this.emit({ kind: "error" });
        return false;
      }
      this.lastSaved = t.km;
      this.explicit = false;
      this.o.onSaved(t.km);
    }
  }
}
