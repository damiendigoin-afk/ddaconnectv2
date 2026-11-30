CREATE TABLE public.tour_notification_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id uuid NOT NULL REFERENCES public.vehicle_inspections(id) ON DELETE CASCADE,
  recipient text NOT NULL,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','sent','failed','uncertain')),
  attempt integer NOT NULL DEFAULT 1,
  provider_id text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tour_notification_claims_unique UNIQUE (inspection_id, recipient)
);
GRANT ALL ON public.tour_notification_claims TO service_role;
ALTER TABLE public.tour_notification_claims ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.tour_notification_claims IS 'One automatic Front Office closing notification per tour and recipient; server-only.';

INSERT INTO public.tour_notification_claims (inspection_id, recipient, status, provider_id, created_at, updated_at)
SELECT DISTINCT ON (l.inspection_id, lower(trim(l.recipient)))
       l.inspection_id, lower(trim(l.recipient)), 'sent', l.provider_id, l.created_at, l.created_at
  FROM public.email_logs l
 WHERE l.kind = 'rapport_front_office' AND l.status = 'sent' AND l.inspection_id IS NOT NULL
   AND trim(l.recipient) <> ''
 ORDER BY l.inspection_id, lower(trim(l.recipient)), l.created_at
ON CONFLICT DO NOTHING;

INSERT INTO public.tour_notification_claims (inspection_id, recipient, status, created_at, updated_at)
SELECT DISTINCT n.inspection_id, lower(trim(r)), 'sent', n.created_at, n.created_at
  FROM public.tour_notifications n, unnest(n.recipients) r
 WHERE n.status = 'sent' AND trim(r) <> ''
   AND EXISTS (SELECT 1 FROM public.vehicle_inspections v WHERE v.id = n.inspection_id)
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.claim_tour_notification(_inspection uuid, _recipient text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_rec text := lower(trim(_recipient));
  v_row public.tour_notification_claims;
BEGIN
  IF v_rec IS NULL OR v_rec = '' THEN RAISE EXCEPTION 'Destinataire manquant'; END IF;
  INSERT INTO public.tour_notification_claims (inspection_id, recipient)
  VALUES (_inspection, v_rec)
  ON CONFLICT (inspection_id, recipient) DO NOTHING
  RETURNING * INTO v_row;
  IF v_row.id IS NOT NULL THEN
    RETURN jsonb_build_object('claimed', true, 'attempt', v_row.attempt, 'status', 'reserved');
  END IF;
  SELECT * INTO v_row FROM public.tour_notification_claims
   WHERE inspection_id = _inspection AND recipient = v_rec FOR UPDATE;
  IF v_row.status = 'failed' THEN
    UPDATE public.tour_notification_claims
       SET status = 'reserved', attempt = attempt + 1, error_message = NULL, updated_at = now()
     WHERE id = v_row.id RETURNING * INTO v_row;
    RETURN jsonb_build_object('claimed', true, 'attempt', v_row.attempt, 'status', 'reserved');
  END IF;
  RETURN jsonb_build_object('claimed', false, 'attempt', v_row.attempt, 'status', v_row.status);
END $$;

CREATE OR REPLACE FUNCTION public.settle_tour_notification(
  _inspection uuid, _recipient text, _attempt integer, _status text, _provider_id text, _error text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_rec text := lower(trim(_recipient));
BEGIN
  IF _status NOT IN ('sent','failed','uncertain') THEN RAISE EXCEPTION 'Statut invalide'; END IF;
  IF _attempt IS NULL THEN
    -- Manual resend confirmed: record it so automatic closing never resends.
    IF _status = 'sent' THEN
      INSERT INTO public.tour_notification_claims (inspection_id, recipient, status, provider_id)
      VALUES (_inspection, v_rec, 'sent', _provider_id)
      ON CONFLICT (inspection_id, recipient) DO UPDATE
        SET status = 'sent', provider_id = EXCLUDED.provider_id, error_message = NULL, updated_at = now()
        WHERE tour_notification_claims.status IN ('failed','uncertain');
    END IF;
    RETURN;
  END IF;
  UPDATE public.tour_notification_claims
     SET status = _status, provider_id = _provider_id, error_message = left(_error, 500), updated_at = now()
   WHERE inspection_id = _inspection AND recipient = v_rec AND attempt = _attempt AND status = 'reserved';
END $$;

REVOKE EXECUTE ON FUNCTION public.claim_tour_notification(uuid, text) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.settle_tour_notification(uuid, text, integer, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_tour_notification(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_tour_notification(uuid, text, integer, text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.finish_vehicle_inspection(_inspection_id uuid, _user_id uuid, _user_name text)
RETURNS public.vehicle_inspections LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_now timestamptz := now();
  v_row public.vehicle_inspections;
BEGIN
  UPDATE public.vehicle_inspections
     SET status = 'completed',
         completed_at = v_now,
         finished_at = v_now,
         duration_seconds = CASE
           WHEN started_at IS NULL THEN NULL
           ELSE GREATEST(0, floor(extract(epoch FROM (v_now - started_at)))::integer)
         END,
         completed_by = _user_id,
         completed_by_name = NULLIF(_user_name, ''),
         control_type = COALESCE(control_type, inspection_type),
         updated_at = v_now
   WHERE id = _inspection_id AND status IS DISTINCT FROM 'completed'
   RETURNING * INTO v_row;
  IF v_row.id IS NULL THEN
    -- Repeated close (double click, retry, other device): keep the first closing.
    SELECT * INTO v_row FROM public.vehicle_inspections WHERE id = _inspection_id;
    IF v_row.id IS NULL THEN
      RAISE EXCEPTION 'Tour véhicule introuvable';
    END IF;
  END IF;
  RETURN v_row;
END $$;