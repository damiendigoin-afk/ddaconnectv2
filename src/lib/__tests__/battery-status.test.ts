import { describe, expect, it } from "vitest";

import { batteryVerdictStatus, syncBatteryStatus } from "../battery-status";
import { priorityFromStatus } from "../tour-pricing";

describe("statut du point batterie selon le verdict du test", () => {
  it("à remplacer => défaut, quel que soit le statut choisi (OK global, ancien état, non renseigné)", () => {
    for (const status of ["unset", "ok", "watch", "defect", null, undefined, "n'importe"]) {
      expect(syncBatteryStatus({ status, verdict: "a_remplacer" })).toBe("defect");
    }
  });

  it("cas réel CW-422-NJ : 198/820 CCA, à remplacer, enregistré OK => défaut, chiffré en urgent", () => {
    const status = syncBatteryStatus({ status: "ok", verdict: "a_remplacer" });
    expect(status).toBe("defect");
    expect(priorityFromStatus(status)).toBe("urgent");
  });

  it("à surveiller => au moins « à surveiller », sans dégrader un défaut manuel", () => {
    expect(syncBatteryStatus({ status: "ok", verdict: "a_surveiller" })).toBe("watch");
    expect(syncBatteryStatus({ status: "unset", verdict: "a_surveiller" })).toBe("watch");
    expect(syncBatteryStatus({ status: "watch", verdict: "a_surveiller" })).toBe("watch");
    expect(syncBatteryStatus({ status: "defect", verdict: "a_surveiller" })).toBe("defect");
    expect(priorityFromStatus("watch")).toBe("a_surveiller");
  });

  it("bonne => OK si non renseigné, anomalie manuelle conservée", () => {
    expect(syncBatteryStatus({ status: "unset", verdict: "bonne" })).toBe("ok");
    expect(syncBatteryStatus({ status: "ok", verdict: "bonne" })).toBe("ok");
    expect(syncBatteryStatus({ status: "watch", verdict: "bonne" })).toBe("watch");
    expect(syncBatteryStatus({ status: "defect", verdict: "bonne" })).toBe("defect");
  });

  it("verdict corrigé : le statut issu de l'ancien verdict est relâché, pas une anomalie manuelle", () => {
    // Ticket mal lu « à remplacer » puis corrigé en « bonne » : retour à OK.
    expect(syncBatteryStatus({ status: "defect", verdict: "bonne", previous: { status: "defect", verdict: "a_remplacer" } })).toBe("ok");
    expect(syncBatteryStatus({ status: "defect", verdict: "a_surveiller", previous: { status: "defect", verdict: "a_remplacer" } })).toBe("watch");
    expect(syncBatteryStatus({ status: "watch", verdict: "bonne", previous: { status: "watch", verdict: "a_surveiller" } })).toBe("ok");
    // Anomalie commentée, ou plus grave que l'ancien verdict : conservée.
    expect(syncBatteryStatus({ status: "defect", verdict: "bonne", previous: { status: "defect", verdict: "a_remplacer" }, comment: "Cosse oxydée" })).toBe("defect");
    expect(syncBatteryStatus({ status: "defect", verdict: "bonne", previous: { status: "defect", verdict: "a_surveiller" } })).toBe("defect");
    // Statut changé dans la même écriture : choix explicite respecté.
    expect(syncBatteryStatus({ status: "watch", verdict: "bonne", previous: { status: "defect", verdict: "a_remplacer" } })).toBe("watch");
  });

  it("sans verdict ou verdict inconnu : aucun statut inventé", () => {
    expect(batteryVerdictStatus(null)).toBeNull();
    expect(batteryVerdictStatus("")).toBeNull();
    expect(batteryVerdictStatus("hs")).toBeNull();
    for (const status of ["unset", "ok", "watch", "defect"]) {
      expect(syncBatteryStatus({ status, verdict: null })).toBe(status);
      expect(syncBatteryStatus({ status, verdict: "inconnu" })).toBe(status);
    }
  });
});
