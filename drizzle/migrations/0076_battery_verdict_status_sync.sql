CREATE OR REPLACE FUNCTION public.sync_battery_point_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $fn$
DECLARE
  v text;
  old_v text;
  wanted text;
  from_old text;
  rank_now int;
  rank_wanted int;
BEGIN
  IF NEW.battery_test IS NULL OR jsonb_typeof(NEW.battery_test) <> 'object' THEN
    RETURN NEW;
  END IF;
  v := NEW.battery_test->>'verdict';
  wanted := CASE v WHEN 'a_remplacer' THEN 'defect' WHEN 'a_surveiller' THEN 'watch' WHEN 'bonne' THEN 'ok' END;
  IF wanted IS NULL THEN
    RETURN NEW;
  END IF;
  rank_now := CASE NEW.status WHEN 'ok' THEN 1 WHEN 'watch' THEN 2 WHEN 'defect' THEN 3 ELSE 0 END;
  rank_wanted := CASE wanted WHEN 'ok' THEN 1 WHEN 'watch' THEN 2 ELSE 3 END;
  IF rank_now < rank_wanted THEN
    NEW.status := wanted;
  ELSIF rank_now > rank_wanted AND TG_OP = 'UPDATE' THEN
    old_v := CASE WHEN jsonb_typeof(OLD.battery_test) = 'object' THEN OLD.battery_test->>'verdict' END;
    from_old := CASE old_v WHEN 'a_remplacer' THEN 'defect' WHEN 'a_surveiller' THEN 'watch' WHEN 'bonne' THEN 'ok' END;
    IF from_old IS NOT NULL AND old_v IS DISTINCT FROM v
       AND OLD.status = from_old AND NEW.status = OLD.status
       AND coalesce(btrim(NEW.comment), '') = '' THEN
      NEW.status := wanted;
    END IF;
  END IF;
  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION public.sync_battery_point_status() IS 'Tour véhicule : aligne le statut du point batterie sur le verdict explicite du test (promotion ; relâchement seulement si le statut venait de l''ancien verdict, sans commentaire). Miroir écran : src/lib/battery-status.ts.';

-- Auto-contrôle sur une copie temporaire (supprimée en fin de transaction) : toute assertion fausse annule la migration entière.
CREATE TEMP TABLE _battery_sync_test (LIKE public.inspection_points INCLUDING DEFAULTS) ON COMMIT DROP;
CREATE TRIGGER _battery_sync_test_trg BEFORE INSERT OR UPDATE ON _battery_sync_test
  FOR EACH ROW EXECUTE FUNCTION public.sync_battery_point_status();
INSERT INTO _battery_sync_test SELECT * FROM public.inspection_points WHERE point_key = 'batterie' AND battery_test IS NULL LIMIT 1;

DO $t$
DECLARE s text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM _battery_sync_test) THEN RETURN; END IF;
  UPDATE _battery_sync_test SET status = 'watch', comment = NULL, battery_test = NULL RETURNING status INTO s;
  ASSERT s = 'watch', 'sans test : statut inchangé';
  UPDATE _battery_sync_test SET status = 'ok', battery_test = '{"voltage": 12.5}' RETURNING status INTO s;
  ASSERT s = 'ok', 'sans verdict : rien de déduit';
  UPDATE _battery_sync_test SET battery_test = '{"verdict": "hs"}' RETURNING status INTO s;
  ASSERT s = 'ok', 'verdict inconnu : rien de déduit';
  UPDATE _battery_sync_test SET battery_test = '{"verdict": "a_remplacer", "cca_measured": 198}' RETURNING status INTO s;
  ASSERT s = 'defect', 'à remplacer => défaut';
  UPDATE _battery_sync_test SET status = 'ok' RETURNING status INTO s;
  ASSERT s = 'defect', 'OK global refusé';
  UPDATE _battery_sync_test SET status = 'unset' RETURNING status INTO s;
  ASSERT s = 'defect', 'ancien état non renseigné refusé';
  UPDATE _battery_sync_test SET measure_value = '198 CCA' RETURNING status INTO s;
  ASSERT s = 'defect', 'autre écriture : défaut conservé';
  UPDATE _battery_sync_test SET battery_test = '{"verdict": "a_surveiller"}' RETURNING status INTO s;
  ASSERT s = 'watch', 'verdict corrigé : statut issu de l''ancien verdict relâché';
  UPDATE _battery_sync_test SET status = 'ok' RETURNING status INTO s;
  ASSERT s = 'watch', 'à surveiller : OK refusé';
  UPDATE _battery_sync_test SET status = 'defect' RETURNING status INTO s;
  ASSERT s = 'defect', 'défaut manuel plus grave conservé';
  UPDATE _battery_sync_test SET battery_test = '{"verdict": "bonne"}' RETURNING status INTO s;
  ASSERT s = 'defect', 'bonne : défaut manuel distinct conservé';
  UPDATE _battery_sync_test SET status = 'ok' RETURNING status INTO s;
  ASSERT s = 'ok', 'bonne : OK accepté';
  UPDATE _battery_sync_test SET battery_test = '{"verdict": "a_remplacer"}' RETURNING status INTO s;
  ASSERT s = 'defect', 'à remplacer après bonne';
  UPDATE _battery_sync_test SET battery_test = '{"verdict": "bonne"}' RETURNING status INTO s;
  ASSERT s = 'ok', 'ticket mal lu corrigé en bonne : retour OK';
  UPDATE _battery_sync_test SET battery_test = '{"verdict": "a_remplacer"}', comment = 'Cosse oxydée' RETURNING status INTO s;
  UPDATE _battery_sync_test SET battery_test = '{"verdict": "bonne"}' RETURNING status INTO s;
  ASSERT s = 'defect', 'anomalie commentée conservée';
  UPDATE _battery_sync_test SET status = 'unset', comment = NULL, battery_test = NULL;
  UPDATE _battery_sync_test SET battery_test = '{"verdict": "bonne"}' RETURNING status INTO s;
  ASSERT s = 'ok', 'bonne + non renseigné => OK';
END
$t$;

DROP TRIGGER IF EXISTS sync_battery_point_status ON public.inspection_points;
CREATE TRIGGER sync_battery_point_status
  BEFORE INSERT OR UPDATE ON public.inspection_points
  FOR EACH ROW EXECUTE FUNCTION public.sync_battery_point_status();

-- Reprise de l'historique : promotion seulement, ancien statut journalisé (rollback possible), idempotent.
WITH tgt AS (
  SELECT p.id, p.status AS old_status,
         CASE p.battery_test->>'verdict' WHEN 'a_remplacer' THEN 'defect' ELSE 'watch' END AS new_status
    FROM public.inspection_points p
   WHERE jsonb_typeof(p.battery_test) = 'object'
     AND ((p.battery_test->>'verdict' = 'a_remplacer' AND p.status IS DISTINCT FROM 'defect')
       OR (p.battery_test->>'verdict' = 'a_surveiller' AND coalesce(p.status, 'unset') IN ('ok', 'unset')))
     FOR UPDATE
), aud AS (
  INSERT INTO public.field_changes (entity_type, entity_id, field, old_value, new_value, changed_by_name)
  SELECT 'inspection_point', id, 'status', old_status, new_status, 'Synchronisation verdict batterie 2026-12-16 (validée Damien)'
    FROM tgt
  RETURNING 1
)
UPDATE public.inspection_points p
   SET status = tgt.new_status
  FROM tgt
 WHERE p.id = tgt.id;