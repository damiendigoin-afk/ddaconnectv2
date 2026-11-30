CREATE OR REPLACE FUNCTION public.settle_tour_notification(
  _inspection uuid, _recipient text, _attempt integer, _status text, _provider_id text, _error text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_rec text := lower(trim(_recipient));
BEGIN
  IF _status NOT IN ('sent','failed','uncertain') THEN RAISE EXCEPTION 'Statut invalide'; END IF;
  IF _attempt IS NULL THEN
    IF _status = 'sent' THEN
      INSERT INTO public.tour_notification_claims (inspection_id, recipient, status, provider_id)
      VALUES (_inspection, v_rec, 'sent', _provider_id)
      ON CONFLICT (inspection_id, recipient) DO UPDATE
        SET status = 'sent', provider_id = EXCLUDED.provider_id, error_message = NULL, updated_at = now()
        WHERE tour_notification_claims.status IN ('failed','uncertain');
    ELSIF _status = 'uncertain' THEN
      -- Manual resend with unknown outcome: block automatic sends; never downgrade sent nor touch an active reservation.
      INSERT INTO public.tour_notification_claims (inspection_id, recipient, status, error_message)
      VALUES (_inspection, v_rec, 'uncertain', left(_error, 500))
      ON CONFLICT (inspection_id, recipient) DO UPDATE
        SET status = 'uncertain', error_message = EXCLUDED.error_message, updated_at = now()
        WHERE tour_notification_claims.status = 'failed';
    END IF;
    RETURN;
  END IF;
  UPDATE public.tour_notification_claims
     SET status = _status, provider_id = _provider_id, error_message = left(_error, 500), updated_at = now()
   WHERE inspection_id = _inspection AND recipient = v_rec AND attempt = _attempt AND status = 'reserved';
END $$;
REVOKE EXECUTE ON FUNCTION public.settle_tour_notification(uuid, text, integer, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_tour_notification(uuid, text, integer, text, text, text) TO service_role;