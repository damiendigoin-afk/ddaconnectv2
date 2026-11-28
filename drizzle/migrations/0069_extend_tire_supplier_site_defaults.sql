ALTER TABLE public.tire_supplier_site_settings
  ADD CONSTRAINT tire_supplier_site_settings_default_supplier_check
  CHECK (default_supplier IN ('centralepneus', 'catalogue_local', 'districash', 'faurie', 'top_price')) NOT VALID;

ALTER TABLE public.tire_supplier_site_settings
  VALIDATE CONSTRAINT tire_supplier_site_settings_default_supplier_check;

CREATE OR REPLACE FUNCTION public.validate_tire_supplier_site_default()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.default_supplier = 'faurie' AND NOT EXISTS (
    SELECT 1 FROM public.sites WHERE id = NEW.site_id AND code = 'castillon'
  ) THEN
    RAISE EXCEPTION 'Faurie est réservé au site Castels (Castillon Veyssière).';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER tire_supplier_site_settings_validate_default
BEFORE INSERT OR UPDATE OF site_id, default_supplier ON public.tire_supplier_site_settings
FOR EACH ROW EXECUTE FUNCTION public.validate_tire_supplier_site_default();

COMMENT ON CONSTRAINT tire_supplier_site_settings_default_supplier_check ON public.tire_supplier_site_settings IS
  'Modes du devis pneus interne; Faurie est aussi limité à Castels par trigger.';