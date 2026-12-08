/**
 * Droits des notes de frais — règle unique partagée par l'écran et le serveur
 * (même règle en base : can_manage_expense).
 *
 * - Valider / refuser / transmettre : manager uniquement, y compris ses propres notes.
 *   Ni l'accès au menu, ni l'ancienne fonction « valider_notes_frais », ni la clé
 *   « notes_frais_valider » ne donnent ce droit.
 * - Comptabilité : manager ou droit comptable explicite ; jamais le simple accès au menu.
 * - Saisie : accès au menu.
 */
export interface ExpenseRightsInput {
  isManager: boolean;
  hasModule: (key: string) => boolean;
  hasFunction: (key: string) => boolean;
}

export interface ExpenseRights {
  canCreate: boolean;
  canValidate: boolean;
  canAccount: boolean;
}

export function expenseRights(input: ExpenseRightsInput): ExpenseRights {
  const manager = input.isManager === true;
  return {
    canCreate: manager || input.hasModule("notes_frais") || input.hasModule("notes_frais_creer"),
    canValidate: manager,
    canAccount: manager || input.hasFunction("comptabilite") || input.hasModule("notes_frais_compta"),
  };
}
