-- ============================================================
-- Schulzeit bei Jugendlichen (§ 5 Abs. 3 JArbSchG)
--   1. An Schultagen beginnt kein Auftrag vor 13:00 Uhr, auch nicht mit Zustimmung der Eltern.
--   2. Dauerfreigaben: Die Eltern wählen, ob sie bei Terminen in der möglichen Schulzeit am Nachmittag trotzdem gefragt werden.
--      Bestehende Dauerfreigaben fragen ab jetzt nach (Standard: ja).
-- VOR dem Veröffentlichen der App ausführen. Kann mehrfach ausgeführt werden.
-- Dieselben Regeln stehen in src/lib/school-hours.ts - bitte gemeinsam pflegen.
-- ============================================================

ALTER TABLE public.guardian_standing_approvals
  ADD COLUMN IF NOT EXISTS ask_school_time BOOLEAN NOT NULL DEFAULT true;

-- Schulferien in Baden-Württemberg. Quelle: km.baden-wuerttemberg.de/de/service/ferien (Stand 01.01.2027)
CREATE OR REPLACE FUNCTION public.is_school_holiday_bw(_d DATE)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM (VALUES
      (DATE '2026-10-26', DATE '2026-10-31'),
      (DATE '2026-12-23', DATE '2027-01-09'),
      (DATE '2027-03-25', DATE '2027-03-25'),
      (DATE '2027-03-30', DATE '2027-04-03'),
      (DATE '2027-05-18', DATE '2027-05-29'),
      (DATE '2027-07-29', DATE '2027-09-11'),
      (DATE '2027-11-02', DATE '2027-11-06'),
      (DATE '2027-12-23', DATE '2028-01-08'),
      (DATE '2028-04-13', DATE '2028-04-13'),
      (DATE '2028-04-18', DATE '2028-04-22'),
      (DATE '2028-06-06', DATE '2028-06-17'),
      (DATE '2028-07-27', DATE '2028-09-09'),
      (DATE '2028-10-30', DATE '2028-11-03'),
      (DATE '2028-12-23', DATE '2029-01-05'),
      (DATE '2029-03-26', DATE '2029-04-07'),
      (DATE '2029-05-22', DATE '2029-06-01'),
      (DATE '2029-07-26', DATE '2029-09-08'),
      (DATE '2029-10-29', DATE '2029-11-02'),
      (DATE '2029-12-22', DATE '2030-01-05'),
      (DATE '2030-04-15', DATE '2030-04-26'),
      (DATE '2030-06-11', DATE '2030-06-21'),
      (DATE '2030-07-25', DATE '2030-09-07')
    ) AS h(von, bis)
    WHERE _d BETWEEN h.von AND h.bis
  );
$$;

CREATE OR REPLACE FUNCTION public.enforce_youth_school_hours()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_start TIMESTAMP;
BEGIN
  -- Admins dürfen eingreifen (Support). Der Server selbst (auth.uid() leer) ist NICHT ausgenommen.
  IF auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF NEW.assigned_helper_id IS NULL OR NEW.scheduled_at IS NULL
     OR NEW.status NOT IN ('pending_helper', 'assigned', 'in_progress') THEN
    RETURN NEW;
  END IF;
  -- Schon zugesagte Termine bleiben bestehen und lassen sich starten. Geprüft werden neue Termine, Zusagen und Verschiebungen.
  IF TG_OP = 'UPDATE'
     AND OLD.assigned_helper_id IS NOT DISTINCT FROM NEW.assigned_helper_id
     AND OLD.scheduled_at IS NOT DISTINCT FROM NEW.scheduled_at
     AND (OLD.status IS NOT DISTINCT FROM NEW.status OR (OLD.status = 'assigned' AND NEW.status = 'in_progress')) THEN
    RETURN NEW;
  END IF;
  IF NOT public.has_role(NEW.assigned_helper_id, 'helper_youth') THEN
    RETURN NEW;
  END IF;

  v_start := NEW.scheduled_at AT TIME ZONE 'Europe/Berlin';
  IF EXTRACT(ISODOW FROM v_start) < 6
     AND v_start::time < TIME '13:00'
     AND NOT public.is_public_holiday_bw(v_start::date)
     AND NOT public.is_school_holiday_bw(v_start::date) THEN
    RAISE EXCEPTION 'An Schultagen können Jugendliche erst ab 13:00 Uhr arbeiten.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_youth_school_hours() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_youth_school_hours ON public.gigs;
CREATE TRIGGER trg_enforce_youth_school_hours
  BEFORE INSERT OR UPDATE ON public.gigs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_youth_school_hours();
