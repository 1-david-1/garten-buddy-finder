-- Sagt ein Helfer ab, wird ein über ein Gebot vergebener Auftrag wieder „offen“. Das abgelehnte Gebot zeigt dem Kunden, was
-- passiert ist. Löscht der Helfer danach sein Konto, verschwindet das Gebot mit, und der Termin wäre stillschweigend weg.
-- Diese Tabelle merkt sich nur den Zeitpunkt, bewusst ohne Namen. Gelesen wird sie vom Server, der sie dem Kunden zeigt.
CREATE TABLE IF NOT EXISTS public.gig_reopenings (
  gig_id UUID PRIMARY KEY REFERENCES public.gigs(id) ON DELETE CASCADE,
  reopened_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.gig_reopenings ENABLE ROW LEVEL SECURITY; -- bewusst ohne Policy: nur der Server liest
REVOKE ALL ON public.gig_reopenings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.gig_reopenings TO service_role;

CREATE OR REPLACE FUNCTION public.log_gig_reopening()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.gig_reopenings (gig_id) VALUES (NEW.id)
  ON CONFLICT (gig_id) DO UPDATE SET reopened_at = now();
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.log_gig_reopening() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_log_gig_reopening ON public.gigs;
CREATE TRIGGER trg_log_gig_reopening AFTER UPDATE ON public.gigs
  FOR EACH ROW WHEN (OLD.assigned_helper_id IS NOT NULL AND NEW.assigned_helper_id IS NULL AND NEW.status = 'open')
  EXECUTE FUNCTION public.log_gig_reopening();
