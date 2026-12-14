ALTER TABLE public.email_accounts
  ADD COLUMN IF NOT EXISTS sync_lease_until timestamptz,
  ADD COLUMN IF NOT EXISTS sync_lease_token uuid,
  ADD COLUMN IF NOT EXISTS quota_cooldown_until timestamptz,
  ADD COLUMN IF NOT EXISTS quota_strikes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sync_engine_version integer NOT NULL DEFAULT 1;

COMMENT ON COLUMN public.email_accounts.sync_lease_until IS 'Relève Gmail en cours jusqu''à cette heure (verrou par boîte, expire seul).';
COMMENT ON COLUMN public.email_accounts.sync_lease_token IS 'Jeton de la relève qui détient le verrou ; seule cette relève écrit son état et libère.';
COMMENT ON COLUMN public.email_accounts.quota_cooldown_until IS 'Aucun appel Gmail de relève avant cette heure (quota temporairement atteint).';
COMMENT ON COLUMN public.email_accounts.quota_strikes IS 'Dépassements de quota consécutifs (allonge la pause, remis à 0 après une relève sans dépassement).';
COMMENT ON COLUMN public.email_accounts.sync_engine_version IS '2 = historique parcouru par le moteur qui n''avance jamais au-delà d''une page partiellement importée.';