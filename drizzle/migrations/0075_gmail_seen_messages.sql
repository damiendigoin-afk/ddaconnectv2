CREATE TABLE public.gmail_seen_messages (
  account_id uuid NOT NULL REFERENCES public.email_accounts(id) ON DELETE CASCADE,
  gmail_message_id text NOT NULL,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, gmail_message_id)
);
GRANT ALL ON public.gmail_seen_messages TO service_role;
ALTER TABLE public.gmail_seen_messages ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.gmail_seen_messages IS 'Messages Gmail déjà traités comme doublons d''un e-mail existant (relève serveur uniquement, aucune policy : service_role seul).';