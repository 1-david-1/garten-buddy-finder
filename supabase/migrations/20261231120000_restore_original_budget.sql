-- Wird ein über ein Gebot vergebener Auftrag wieder frei, gilt wieder das Budget, das der Kunde ursprünglich genannt hat.
-- Vorher blieb der Gebotspreis stehen, weil die Annahme das Budget überschreibt und der alte Wert nirgends gespeichert war.
-- Als Trigger, weil mehrere Wege zurück auf „offen“ führen: Absage des Helfers, Nein der Eltern, Kontolöschung.
-- Aufträge, die beim Ausführen schon vergeben oder wieder offen sind, behalten ihren Preis: Das alte Budget ist dort nicht mehr bekannt.
ALTER TABLE public.gigs ADD COLUMN IF NOT EXISTS original_budget_cents INT;
COMMENT ON COLUMN public.gigs.original_budget_cents IS 'Budget des Kunden vor dem vereinbarten Gebotspreis. Nur gesetzt, solange der Auftrag über ein Gebot vergeben ist oder war.';

CREATE OR REPLACE FUNCTION public.keep_original_budget()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.assigned_helper_id IS NULL AND NEW.assigned_helper_id IS NOT NULL THEN
    IF NEW.budget_cents IS DISTINCT FROM OLD.budget_cents THEN
      NEW.original_budget_cents := OLD.budget_cents;
    END IF;
  ELSIF OLD.assigned_helper_id IS NOT NULL AND NEW.assigned_helper_id IS NULL AND NEW.status = 'open'
        AND NEW.original_budget_cents IS NOT NULL THEN
    NEW.budget_cents := NEW.original_budget_cents;
    NEW.original_budget_cents := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.keep_original_budget() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_keep_original_budget ON public.gigs;
CREATE TRIGGER trg_keep_original_budget BEFORE UPDATE ON public.gigs
  FOR EACH ROW EXECUTE FUNCTION public.keep_original_budget();
