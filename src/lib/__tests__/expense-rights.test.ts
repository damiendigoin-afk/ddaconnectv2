import { describe, expect, it } from "vitest";
import { expenseRights } from "../expense-rights";

const rights = (isManager: boolean, modules: string[] = [], functions: string[] = []) =>
  expenseRights({ isManager, hasModule: (k) => modules.includes(k), hasFunction: (k) => functions.includes(k) });

describe("droits notes de frais", () => {
  it("seul un manager peut valider, y compris sans accès menu", () => {
    expect(rights(true)).toEqual({ canCreate: true, canValidate: true, canAccount: true });
  });

  it("un salarié avec le seul menu saisit mais ne valide ni ne comptabilise", () => {
    expect(rights(false, ["notes_frais"])).toEqual({ canCreate: true, canValidate: false, canAccount: false });
  });

  it("l'ancienne fonction ou clé de validation ne donne plus le droit de valider", () => {
    const r = rights(false, ["notes_frais", "notes_frais_valider"], ["valider_notes_frais"]);
    expect(r.canValidate).toBe(false);
    expect(r.canAccount).toBe(false);
  });

  it("le droit comptable explicite reste, sans donner la validation", () => {
    expect(rights(false, ["notes_frais"], ["comptabilite"])).toEqual({ canCreate: true, canValidate: false, canAccount: true });
    expect(rights(false, ["notes_frais_compta"]).canAccount).toBe(true);
    expect(rights(false, ["notes_frais_compta"]).canValidate).toBe(false);
  });
});
