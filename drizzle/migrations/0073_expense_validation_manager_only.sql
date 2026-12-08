-- Validation des notes de frais : manager uniquement (y compris ses propres notes).
-- L'accès au menu « notes_frais » et l'ancienne fonction « valider_notes_frais » ne donnent
-- plus aucun droit de gestion. La comptabilité reste un droit explicite, distinct de la validation.
CREATE OR REPLACE FUNCTION public.can_manage_expense(_user_id uuid, _site_id uuid, _action text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.is_active_user(_user_id)
    AND public.user_can_access_site(_user_id, _site_id)
    AND (
      public.has_role(_user_id, 'manager')
      OR (
        -- validate / send / toute action inconnue : jamais hors manager.
        coalesce(_action, '') IN ('account', 'read', 'edit')
        AND (
          public.has_user_function(_user_id, 'comptabilite')
          OR EXISTS (
            SELECT 1 FROM public.user_module_access a
            WHERE a.user_id = _user_id AND a.allowed
              AND a.module_key = 'notes_frais_compta'
          )
        )
      )
    )
$function$;

-- Plus aucune écriture directe hors manager : les transitions comptables passent par le serveur,
-- les corrections par correct_expense. Évite qu'un droit comptable passe une note « soumis » en validée/réglée.
DROP POLICY IF EXISTS exp_function_update ON public.expense_notes;