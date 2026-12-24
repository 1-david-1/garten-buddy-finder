-- ============================================================
-- Rechtliche Absicherung
--
--  1. Jugendschutz: Maschinen erst ab 16, gefährliche Geräte und Chemikalien bei JEDER Tätigkeit gesperrt,
--     keine Arbeit an Sonn- und Feiertagen, höchstens 5 Tage pro Woche. Gilt auch, wenn der Server (Service-Role)
--     schreibt - bisher waren solche Änderungen ausgenommen, z. B. nach einer automatischen Eltern-Freigabe.
--  2. Zustimmung zu den Nutzungsbedingungen (user_consents.kind = 'terms_of_use')
--  3. Beweissicherung: Zustimmungen überleben die Kontolöschung in einer getrennten, gesperrten Tabelle und werden
--     nach Ablauf der regelmäßigen Verjährung automatisch entfernt.
--  4. Automatische Sperren: Die betroffene Person wird sofort informiert.
--
-- Kann mehrfach ausgeführt werden. Dieselben Jugendschutz-Regeln stehen in src/lib/hedge-rules.ts und
-- src/lib/youth-calendar.ts - bitte gemeinsam pflegen.
-- ============================================================

DO $$
BEGIN
  IF to_regclass('public.gigs') IS NULL OR to_regclass('public.user_consents') IS NULL
     OR to_regclass('public.job_consents') IS NULL OR to_regclass('public.guardian_links') IS NULL THEN
    RAISE EXCEPTION 'Es fehlen Basis-Tabellen (gigs, user_consents, job_consents, guardian_links). Bitte zuerst supabase/diagnostics/check_database.sql ausführen und die fehlenden Migrationen einspielen.';
  END IF;
END $$;

-- ------------------------------------------------------------
-- 1. Jugendschutz
-- ------------------------------------------------------------

-- Ab diesem Alter dürfen Jugendliche Rasenmäher und Akku-/Elektro-Heckenscheren benutzen (siehe hedge-rules.ts).
CREATE OR REPLACE FUNCTION public.youth_machine_min_age()
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$ SELECT 16 $$;

-- Gesetzliche Feiertage in Baden-Württemberg (Freiburg)
CREATE OR REPLACE FUNCTION public.is_public_holiday_bw(_d DATE)
RETURNS BOOLEAN
LANGUAGE plpgsql IMMUTABLE
AS $$
DECLARE
  y INT := EXTRACT(YEAR FROM _d)::INT;
  a INT; b INT; c INT; d INT; e INT; f INT; g INT; h INT; i INT; k INT; l INT; m INT;
  v_easter DATE;
BEGIN
  IF to_char(_d, 'MM-DD') IN ('01-01', '01-06', '05-01', '10-03', '11-01', '12-25', '12-26') THEN
    RETURN true;
  END IF;
  a := y % 19; b := y / 100; c := y % 100; d := b / 4; e := b % 4; f := (b + 8) / 25;
  g := (b - f + 1) / 3; h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4;
  l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  v_easter := make_date(y, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
  RETURN (_d - v_easter) IN (-2, 1, 39, 50, 60);
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_youth_activity_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_text TEXT;
  v_birthdate DATE;
  v_day DATE;
  v_days INT;
  v_too_young BOOLEAN;
BEGIN
  -- Admins dürfen eingreifen (Support). Der Server selbst (auth.uid() leer) ist NICHT ausgenommen.
  IF auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF NEW.assigned_helper_id IS NULL
     OR NEW.status NOT IN ('pending_helper', 'assigned', 'in_progress') THEN
    RETURN NEW;
  END IF;
  IF NOT public.has_role(NEW.assigned_helper_id, 'helper_youth') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND OLD.assigned_helper_id IS NOT DISTINCT FROM NEW.assigned_helper_id
     AND OLD.status IS NOT DISTINCT FROM NEW.status
     AND OLD.service_type IS NOT DISTINCT FROM NEW.service_type
     AND OLD.title IS NOT DISTINCT FROM NEW.title
     AND OLD.description IS NOT DISTINCT FROM NEW.description
     AND OLD.scheduled_at IS NOT DISTINCT FROM NEW.scheduled_at THEN
    RETURN NEW;
  END IF;

  -- Nie vermittelt, auch nicht mit Zustimmung der Eltern
  IF NEW.service_type = 'baumpflege' THEN
    RAISE EXCEPTION 'Diese Tätigkeit ist für Jugendliche nicht möglich: Baumpflege (Klettern, Sägen, Arbeiten in der Höhe) wird Jugendlichen nicht vermittelt.';
  END IF;

  -- "ohne Leiter", "kein Häcksler": das unmittelbar verneinte Wort zählt nicht
  v_text := regexp_replace(
    lower(coalesce(NEW.title, '') || ' ' || coalesce(NEW.description, '')),
    '\m(ohne|keine?n?)\M\s+\S+', ' ', 'g');

  IF v_text ~ '(kettens(ä|ae|a)ge|motors(ä|ae|a)ge|baums(ä|ae|a)ge|h(ä|ae|a)cksler|hochentaster|stangenheckenschere|stangenschere|teleskop|benzin|\mleiter\M|ger(ü|ue|u)st|hubarbeitsb(ü|ue)hne|\msteiger\M|bagger|r(ü|ue|u)ttelplatte|motorhacke|trennschleifer|winkelschleifer|motorsense|freischneider|laubbl(ä|ae|a)ser|laubsauger|rasentraktor|aufsitzm(ä|ae|a)her|pflanzenschutzmittel|unkrautvernichter|herbizid|pestizid|insektizid|glyphosat)' THEN
    RAISE EXCEPTION 'Für Jugendliche nicht möglich: In Titel oder Beschreibung steht ein gefährliches Gerät, eine Leiter oder ein Gerüst oder ein chemisches Mittel.';
  END IF;

  v_day := (coalesce(NEW.scheduled_at, now()) AT TIME ZONE 'Europe/Berlin')::date;

  -- Maschinen erst ab 16 (Alter am Einsatztag; ohne Geburtsdatum gilt die Person als zu jung)
  SELECT birthdate INTO v_birthdate FROM public.profile_private WHERE id = NEW.assigned_helper_id;
  v_too_young := v_birthdate IS NULL
    OR (v_birthdate + make_interval(years => public.youth_machine_min_age()))::date > v_day;
  IF v_too_young AND NEW.service_type = 'rasenmähen' THEN
    RAISE EXCEPTION 'Rasenmähen ist erst ab % Jahren möglich, weil Rasenmäher Maschinen sind. Das gilt auch mit Zustimmung der Eltern.', public.youth_machine_min_age();
  END IF;
  IF v_too_young AND v_text ~ '(akku|elektro|elektrisch|motor|rasenm(ä|ae|a)her|rasentrimmer|vertikutierer)' THEN
    RAISE EXCEPTION 'Arbeiten mit Akku-, Elektro- oder Motorgeräten sind erst ab % Jahren möglich. Mit Handwerkzeug, zum Beispiel einer Handschere, geht es.', public.youth_machine_min_age();
  END IF;

  -- Sonn- und Feiertagsruhe, Fünf-Tage-Woche (§§ 15, 17, 18 JArbSchG)
  IF NEW.scheduled_at IS NOT NULL OR NEW.status = 'in_progress' THEN
    IF EXTRACT(ISODOW FROM v_day) = 7 THEN
      RAISE EXCEPTION 'Jugendliche dürfen sonntags nicht arbeiten.';
    END IF;
    IF public.is_public_holiday_bw(v_day) THEN
      RAISE EXCEPTION 'Jugendliche dürfen an gesetzlichen Feiertagen nicht arbeiten.';
    END IF;
    SELECT count(DISTINCT (g.scheduled_at AT TIME ZONE 'Europe/Berlin')::date) INTO v_days
    FROM public.gigs g
    WHERE g.assigned_helper_id = NEW.assigned_helper_id
      AND g.id <> NEW.id
      AND g.status IN ('assigned', 'in_progress', 'completed')
      AND g.scheduled_at IS NOT NULL
      AND date_trunc('week', g.scheduled_at AT TIME ZONE 'Europe/Berlin') = date_trunc('week', v_day::timestamp)
      AND (g.scheduled_at AT TIME ZONE 'Europe/Berlin')::date <> v_day;
    IF v_days >= 5 THEN
      RAISE EXCEPTION 'Jugendliche dürfen höchstens an 5 Tagen pro Woche arbeiten.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_youth_activity_rules ON public.gigs;
CREATE TRIGGER trg_enforce_youth_activity_rules
  BEFORE INSERT OR UPDATE ON public.gigs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_youth_activity_rules();

-- ------------------------------------------------------------
-- 2. Zustimmung zu den Nutzungsbedingungen
-- ------------------------------------------------------------
ALTER TABLE public.user_consents DROP CONSTRAINT IF EXISTS user_consents_kind_check;
ALTER TABLE public.user_consents ADD CONSTRAINT user_consents_kind_check CHECK (kind IN (
  'customer_child_protection_rules',
  'helper_safety_info',
  'terms_of_use'
));

-- ------------------------------------------------------------
-- 3. Beweissicherung (Art. 17 Abs. 3 lit. e DSGVO)
--    Ohne diese Tabelle löscht eine Kontolöschung auch den Nachweis, dass Regeln akzeptiert und Aufträge von den
--    Eltern freigegeben wurden. Gespeichert wird nur das Nötigste, ohne Name, E-Mail und Adresse.
--    Aufbewahrung: bis zum Ende des dritten Jahres nach der Löschung (§§ 195, 199 BGB).
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.legal_evidence_archive (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_user_id UUID NOT NULL,
  related_user_id UUID,
  gig_id UUID,
  kind TEXT NOT NULL,
  text_version TEXT,
  declared_at TIMESTAMPTZ,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  archived_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delete_after DATE NOT NULL
    DEFAULT (make_date(EXTRACT(YEAR FROM now())::int + 3, 12, 31))
);
COMMENT ON TABLE public.legal_evidence_archive IS
  'Nachweise nach Kontolöschung, nur zur Abwehr von Rechtsansprüchen. Kein Zugriff aus der App. Automatische Löschung nach delete_after.';
CREATE INDEX IF NOT EXISTS legal_evidence_archive_subject_idx ON public.legal_evidence_archive (subject_user_id);
CREATE INDEX IF NOT EXISTS legal_evidence_archive_delete_idx ON public.legal_evidence_archive (delete_after);
ALTER TABLE public.legal_evidence_archive ENABLE ROW LEVEL SECURITY;
-- Bewusst keine Policy: weder Nutzer noch Admins sehen die Tabelle in der App. Einsicht nur im SQL-Editor im Streitfall.
REVOKE ALL ON public.legal_evidence_archive FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.legal_evidence_archive TO service_role;

CREATE OR REPLACE FUNCTION public.archive_legal_evidence()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 'user_consents' THEN
    INSERT INTO public.legal_evidence_archive (subject_user_id, kind, text_version, declared_at)
    VALUES (OLD.user_id, OLD.kind, OLD.text_version, OLD.accepted_at);
  ELSIF TG_TABLE_NAME = 'gig_safety_confirmations' THEN
    INSERT INTO public.legal_evidence_archive (subject_user_id, gig_id, kind, text_version, declared_at)
    VALUES (OLD.user_id, OLD.gig_id, 'gig_safety', OLD.text_version, OLD.confirmed_at);
  ELSIF TG_TABLE_NAME = 'job_consents' THEN
    INSERT INTO public.legal_evidence_archive (subject_user_id, related_user_id, gig_id, kind, text_version, declared_at, details)
    VALUES (OLD.guardian_user_id, OLD.child_id, OLD.gig_id, 'job_' || OLD.result, OLD.consent_text_version, OLD.decided_at,
      -- nur Art, Zeit und Bestätigungen, keine Namen und keine Adresse
      jsonb_strip_nulls(jsonb_build_object(
        'serviceType', OLD.job_snapshot->'serviceType',
        'scheduledAt', OLD.job_snapshot->'scheduledAt',
        'durationMinutes', OLD.job_snapshot->'durationMinutes',
        'activityConditionsConfirmed', OLD.job_snapshot->'activityConditionsConfirmed',
        'autoApproved', OLD.job_snapshot->'autoApproved')));
  ELSIF TG_TABLE_NAME = 'guardian_links' THEN
    IF OLD.consent_given_at IS NOT NULL AND OLD.guardian_user_id IS NOT NULL THEN
      INSERT INTO public.legal_evidence_archive (subject_user_id, related_user_id, kind, text_version, declared_at)
      VALUES (OLD.guardian_user_id, OLD.child_id, 'guardian_consent', OLD.consent_text_version, OLD.consent_given_at);
    END IF;
  END IF;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.archive_legal_evidence() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_archive_user_consents ON public.user_consents;
CREATE TRIGGER trg_archive_user_consents AFTER DELETE ON public.user_consents
  FOR EACH ROW EXECUTE FUNCTION public.archive_legal_evidence();
DROP TRIGGER IF EXISTS trg_archive_gig_safety ON public.gig_safety_confirmations;
CREATE TRIGGER trg_archive_gig_safety AFTER DELETE ON public.gig_safety_confirmations
  FOR EACH ROW EXECUTE FUNCTION public.archive_legal_evidence();
DROP TRIGGER IF EXISTS trg_archive_job_consents ON public.job_consents;
CREATE TRIGGER trg_archive_job_consents AFTER DELETE ON public.job_consents
  FOR EACH ROW EXECUTE FUNCTION public.archive_legal_evidence();
DROP TRIGGER IF EXISTS trg_archive_guardian_links ON public.guardian_links;
CREATE TRIGGER trg_archive_guardian_links AFTER DELETE ON public.guardian_links
  FOR EACH ROW EXECUTE FUNCTION public.archive_legal_evidence();

-- Räumt abgelaufene Nachweise und alte Einträge im Löschprotokoll auf. Wird vom Server regelmäßig aufgerufen
-- (src/lib/server/retention.server.ts) und zusätzlich täglich per pg_cron, falls aktiviert.
CREATE OR REPLACE FUNCTION public.purge_expired_legal_data()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_evidence INT;
  v_log INT := 0;
BEGIN
  DELETE FROM public.legal_evidence_archive WHERE delete_after < current_date;
  GET DIAGNOSTICS v_evidence = ROW_COUNT;
  IF to_regclass('public.account_deletion_log') IS NOT NULL THEN
    DELETE FROM public.account_deletion_log
    WHERE make_date(EXTRACT(YEAR FROM created_at)::int + 3, 12, 31) < current_date;
    GET DIAGNOSTICS v_log = ROW_COUNT;
  END IF;
  RETURN jsonb_build_object('evidence', v_evidence, 'deletion_log', v_log);
END;
$$;
REVOKE ALL ON FUNCTION public.purge_expired_legal_data() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_legal_data() TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('purge-expired-legal-data', '30 3 * * *', 'SELECT public.purge_expired_legal_data()');
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron-Job konnte nicht angelegt werden: %', SQLERRM;
END $$;

-- ------------------------------------------------------------
-- 4. Automatische Sperren: Begründung und Widerspruchsweg mitteilen (Art. 17 DSA)
--    Sperren durch das Team verschickt die App selbst (safety.server.ts).
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_auto_restriction()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, category, title, body, link)
  VALUES (NEW.user_id, 'system', 'Du kannst vorerst keine Nachrichten senden',
    'Unser System hat automatisch eine Nachrichtensperre gesetzt, weil in einem Chat mit einer minderjährigen Person mehrfach private Kontaktdaten standen. Das verstößt gegen Abschnitt 7 der Nutzungsbedingungen. Ein Mensch aus unserem Team prüft den Fall. Du kannst innerhalb von 6 Monaten kostenlos widersprechen.',
    '/nutzungsbedingungen#widerspruch');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_auto_restriction() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_auto_restriction ON public.account_restrictions;
CREATE TRIGGER trg_notify_auto_restriction
  AFTER INSERT ON public.account_restrictions
  FOR EACH ROW WHEN (NEW.source = 'auto' AND NEW.kind = 'communication_ban')
  EXECUTE FUNCTION public.notify_auto_restriction();
