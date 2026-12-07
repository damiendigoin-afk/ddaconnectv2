// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup } from "@testing-library/react";
afterEach(cleanup);
import { render, screen } from "@testing-library/react";
import type { SevenOffer } from "@/lib/tires";
import { clientOrderedOffers, clientVisibleOffers, hiddenEntrySlots } from "@/lib/tire-quote-entry-visibility";
import { TireQuoteSheet } from "@/components/TireQuoteSheet";
import { TireQuoteDocument } from "@/components/TireQuoteDocument";

function off(tier: "entree" | "milieu" | "haut", season: "ete" | "quatre_saisons", unit: number | null, extra: Partial<SevenOffer> = {}): SevenOffer {
  const available = unit != null;
  return {
    slot: `${tier}_${season}`, kind: "gamme", title: `${tier} ${season}`, tier, season, available,
    unavailableReason: available ? "" : "Aucune offre conforme", brand: available ? `B-${tier}` : null, model: "M",
    size: "205/55 R16", loadIndex: "91", speedIndex: "V", quantity: 2, unitSourceHt: unit, marginHt: 0,
    unitSellHt: unit, tiresHt: unit == null ? null : unit * 2, tiresTtc: unit == null ? null : unit * 2.4,
    mountLabel: "Montage", mountTtc: 40, totalHt: null, totalVat: null,
    totalTtc: unit == null ? null : unit * 2.4 + 40, ...extra,
  } as SevenOffer;
}
const header = { site: null, siteLabel: "Castels", createdAt: "2026-11-28T10:00:00Z", userName: null, size: "205/55 R16", quantity: 2, requestedBrand: null, customerName: null, plate: null, vehicleLabel: null, loadIndex: "91", speedIndex: "V" };

describe("visibilité client de l'entrée de gamme", () => {
  it("Faurie Castels 205/55 R16 91V : deux entrées indisponibles => 4 offres, aucune entrée", () => {
    const offers = [off("entree", "ete", null), off("entree", "quatre_saisons", null), off("milieu", "ete", 90), off("milieu", "quatre_saisons", 95), off("haut", "ete", 120), off("haut", "quatre_saisons", 125)];
    const v = clientVisibleOffers(offers);
    expect(v).toHaveLength(4);
    expect(v.some((o) => o.tier === "entree")).toBe(false);
    expect(offers).toHaveLength(6); // aucune offre sauvegardée supprimée
  });
  it("entrée moins chère que le milieu : visible", () => {
    expect(hiddenEntrySlots([off("entree", "ete", 60), off("milieu", "ete", 80)]).size).toBe(0);
  });
  it("égalité ou prix supérieur au milieu : masquée", () => {
    expect(hiddenEntrySlots([off("entree", "ete", 80), off("milieu", "ete", 80)]).get("entree_ete")).toBe("not_cheaper");
    expect(hiddenEntrySlots([off("entree", "ete", 85), off("milieu", "ete", 80)]).get("entree_ete")).toBe("not_cheaper");
  });
  it("sans milieu comparable (absent, indisponible ou autre saison) : visible", () => {
    expect(hiddenEntrySlots([off("entree", "ete", 99)]).size).toBe(0);
    expect(hiddenEntrySlots([off("entree", "ete", 99), off("milieu", "ete", null)]).size).toBe(0);
    expect(hiddenEntrySlots([off("entree", "ete", 99), off("milieu", "quatre_saisons", 50)]).size).toBe(0);
    expect(hiddenEntrySlots([off("entree", "ete", 99), off("milieu", "ete", 50, { quantity: 4 })]).size).toBe(0);
  });
  it("chaque saison est jugée séparément", () => {
    const h = hiddenEntrySlots([off("entree", "ete", 60), off("milieu", "ete", 80), off("entree", "quatre_saisons", 90), off("milieu", "quatre_saisons", 85)]);
    expect([...h.keys()]).toEqual(["entree_quatre_saisons"]);
  });
  it("écran/historique (TireQuoteSheet) et document client n'affichent pas l'entrée masquée", () => {
    const offers = [off("entree", "ete", 85), off("milieu", "ete", 80), off("entree", "quatre_saisons", 60), off("milieu", "quatre_saisons", 80)];
    const { unmount } = render(<TireQuoteSheet header={header} offers={offers} />);
    expect(screen.queryByText("entree ete")).toBeNull();
    expect(screen.getByText("entree quatre_saisons")).toBeTruthy();
    unmount();
    render(<TireQuoteDocument header={header} offers={offers} />);
    expect(screen.queryByText("entree ete")).toBeNull();
    expect(screen.getByText("entree quatre_saisons")).toBeTruthy();
  });
  it("écran interne : une alternative reste accessible sans carte client", () => {
    const offers = [off("entree", "ete", 85), off("milieu", "ete", 80)];
    render(<TireQuoteSheet header={header} offers={offers} internal rotate={() => ({ disabled: false, reason: "", onClick: () => {}, onPrev: () => {} })} />);
    expect(screen.getByTestId("entry-hidden-row").className).toContain("print:hidden");
  });
});

describe("ordre client des gammes", () => {
  it("par saison : Haut, Milieu, Entrée ; marque demandée en tête ; offres d'origine intactes", () => {
    const ident = off("haut", "ete", 150, { slot: "identique", kind: "identique", tier: null, season: null });
    const offers = [ident, off("entree", "ete", 70), off("entree", "quatre_saisons", 80), off("milieu", "ete", 90),
      off("milieu", "quatre_saisons", 95), off("haut", "ete", 120), off("haut", "quatre_saisons", 130)];
    const before = offers.map((o) => o.slot);
    expect(clientOrderedOffers(offers).map((o) => o.slot)).toEqual([
      "identique", "haut_ete", "milieu_ete", "entree_ete", "haut_quatre_saisons", "milieu_quatre_saisons", "entree_quatre_saisons"]);
    expect(offers.map((o) => o.slot)).toEqual(before);
  });

  it("entrée masquée : ordre Haut puis Milieu conservé", () => {
    const offers = [off("entree", "ete", null), off("milieu", "ete", 90), off("haut", "ete", 120)];
    expect(clientOrderedOffers(offers).map((o) => o.slot)).toEqual(["haut_ete", "milieu_ete"]);
  });
});
