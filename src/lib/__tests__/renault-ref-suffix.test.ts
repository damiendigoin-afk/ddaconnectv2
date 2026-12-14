import { describe, expect, it } from "vitest";
import { joinRenaultSuffix, purchaseRules, restoreRenaultSuffix } from "@/lib/doc-rules";
import { normalizePurchaseExtract } from "@/lib/purchase-extract";
import { normalizeRef } from "@/lib/parts-rules";

/** Texte natif du PDF réel de la commande 48752784 (identité du garage neutralisée). */
const ORDER_48752784 = ` Commande n°: 48752784
 Date : 14/12/2026   Statut :   En cours de traitement
 Client :   GARAGE TEST   Repère commande :   17763
 Référence   Désignation   Repère référence   Quantité   Mode de livraison   Prix unitaire   Prix total
Livraison à votre
 165464877 R   CARTOUCHE FILTRANTE AIR   1   30,67 €   HT   30,67 €   HT
 adresse  
Livraison à votre
 224019960 R   BOUGIE ALLUMAGE   3   16,56 €   HT   49,68 €   HT
 adresse  
Livraison à votre
 169196566 R   FILTRE GAZ   1   19,75 €   HT   19,75 €   HT
 adresse  
 Informations  Contact  Total : (3 articles)
 Total HT :   100,10 €
 TVA :   20,05 €
 Distributeur :   RENAULT BERGERAC - GROUPE…
 Total TTC :   120,15 €
 Compte de facturation :   000000
Page 1/1`;

type L = { reference: string | null; label: string | null; quantity: number | null; unit_price: number | null; amount?: number | null };
const linesOf = (text: string) => normalizePurchaseExtract(purchaseRules(text)).lines as L[];

describe("référence Renault : « R » final détaché", () => {
  it("commande réelle 48752784 : références complètes, désignations sans « R », quantités et prix inchangés", () => {
    const x = normalizePurchaseExtract(purchaseRules(ORDER_48752784));
    expect((x.lines as L[]).map((l) => [l.reference, l.label, l.quantity, l.unit_price])).toEqual([
      ["165464877R", "CARTOUCHE FILTRANTE AIR", 1, 30.67],
      ["224019960R", "BOUGIE ALLUMAGE", 3, 16.56],
      ["169196566R", "FILTRE GAZ", 1, 19.75],
    ]);
    expect(x.order_reference).toBe("48752784");
    expect(x.or_number).toBe("17763");
    expect(x.total_ht).toBe(100.1);
  });

  it("commande et BL lisent la même clé de rapprochement", () => {
    const order = linesOf(ORDER_48752784)[0]!;
    const bl = linesOf("BON DE LIVRAISON\nHUB PR BRIVE - GROUPE FAURIE\nCARTOUCHE FILTRANTE AIR 165464877R 1 44,00 30,30 30,67 20 36,80");
    expect(bl[0]?.reference).toBe("165464877R");
    expect(normalizeRef(order.reference ?? "")).toBe(normalizeRef(bl[0]?.reference ?? ""));
  });

  it("BL Faurie : « R » détaché dans la colonne code", () => {
    const l = linesOf("BON DE LIVRAISON\nHUB PR BRIVE - GROUPE FAURIE\nCARTOUCHE FILTRANTE AIR 165464877 R 1 44,00 30,30 30,67 20 36,80");
    expect([l[0]?.reference, l[0]?.label, l[0]?.quantity, l[0]?.unit_price]).toEqual(["165464877R", "CARTOUCHE FILTRANTE AIR", 1, 30.67]);
  });

  it("autre fournisseur : rien n'est recollé", () => {
    const text = "BON DE LIVRAISON\nAUTO PIECES DU SUD\n165464877 R CARTOUCHE FILTRANTE 1 30,67 30,67";
    expect(joinRenaultSuffix(text)).toBe(text);
    expect(linesOf(text).some((l) => l.reference === "165464877R")).toBe(false);
  });

  it("contexte Renault : références valides intactes", () => {
    const keep = ["RENAULT", "7701207718 R JOINT 1 5,00", "16546487 R FILTRE 1 5,00", "165464877 RADIATEUR 1 5,00", "165464877R FILTRE 1 5,00", "40262 JA000 R ROULEMENT 1 5,00", "208A09670R POT 1 5,00"].join("\n");
    expect(joinRenaultSuffix(keep)).toBe(keep);
  });

  it("ligne déjà lue (IA) : corrigée seulement en contexte Renault/Faurie, et idempotente", () => {
    const raw = { doc_kind: "commande", lines: [{ reference: "165464877", label: "R CARTOUCHE FILTRANTE AIR", quantity: 1, unit_price: 30.67, amount: 30.67 }] };
    const fixed = normalizePurchaseExtract({ ...raw, supplier: "RENAULT BERGERAC - GROUPE…" });
    expect([fixed.lines?.[0]?.reference, fixed.lines?.[0]?.label, fixed.lines?.[0]?.unit_price]).toEqual(["165464877R", "CARTOUCHE FILTRANTE AIR", 30.67]);
    expect(normalizePurchaseExtract(fixed).lines).toEqual(fixed.lines);
    const other = normalizePurchaseExtract({ ...raw, supplier: "AUTO PIECES DU SUD" });
    expect([other.lines?.[0]?.reference, other.lines?.[0]?.label]).toEqual(["165464877", "R CARTOUCHE FILTRANTE AIR"]);
  });

  it("contre-exemples sur ligne lue : aucune autre forme n'est touchée", () => {
    const same = (reference: string, label: string | null) => expect(restoreRenaultSuffix({ reference, label }, true)).toEqual({ reference, label });
    same("165464877", "RADIATEUR");
    same("165464877", "R 12");
    same("16546487", "R FILTRE GAZ");
    same("7701207718", "R JOINT TORIQUE");
    same("165464877R", "R FILTRE GAZ");
    same("40262JA000", "R ROULEMENT");
    expect(restoreRenaultSuffix({ reference: "165464877 R", label: "FILTRE" }, true)).toEqual({ reference: "165464877R", label: "FILTRE" });
    expect(restoreRenaultSuffix({ reference: "165464877", label: "R" }, true)).toEqual({ reference: "165464877R", label: null });
  });
});
