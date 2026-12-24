-- ============================================================
-- Eigene Haftung senken und Ausweisprüfung abdichten
--
--  1. Geprüfte Identität ist fest: Neuer Name = Häkchen weg, Geburtsdatum nach der Prüfung nicht mehr änderbar.
--     (Vorher konnte ein geprüfter 14-Jähriger sein Geburtsdatum ändern und wurde automatisch zum Erwachsenen-Konto.)
--  2. Einmal-Prüfcode mit Ablaufzeit statt eines festen Codes je Konto
--  3. Fingerabdruck der geprüften Identität (HMAC, keine Klardaten): erkennt Doppelkonten und gesperrte Personen
--  4. Persönlicher Abgleich (Video/vor Ort) für Auftraggeber von Jugendlichen
--  5. Offene schwere Meldung = sofort kein Kontakt zu Minderjährigen, bis das Team entschieden hat
--  6. Schalter, um Aufträge für Jugendliche komplett abzuschalten
--
-- Kann mehrfach ausgeführt werden. Setzt 20261224000000_legal_protection.sql voraus.
-- ============================================================
DO $$
BEGIN
  IF to_regclass('public.legal_evidence_archive') IS NULL THEN
    RAISE EXCEPTION 'Bitte zuerst die Migration 20261224000000_legal_protection.sql ausführen.';
  END IF;
END $$;

-- ------------------------------------------------------------
-- Schalter (zum Umstellen die jeweilige Funktion mit anderem Wert neu anlegen)
-- ------------------------------------------------------------
-- false = keine neuen Aufträge für Jugendliche. Sinnvoll, bis Kanzlei und Versicherung zugestimmt haben:
--   CREATE OR REPLACE FUNCTION public.youth_jobs_enabled() RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$ SELECT false $$;
CREATE OR REPLACE FUNCTION public.youth_jobs_enabled()
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;

-- true = Auftraggeber brauchen für Aufträge mit Jugendlichen einen persönlichen Abgleich (Video oder vor Ort)
CREATE OR REPLACE FUNCTION public.youth_requires_live_check()
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$ SELECT true $$;

-- ------------------------------------------------------------
-- 1. Geprüfte Identität ist fest
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.drop_verification_on_name_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') OR OLD.verified_at IS NULL THEN
    RETURN NEW;
  END IF;
  -- Groß-/Kleinschreibung und Leerzeichen sind kein neuer Name
  IF lower(regexp_replace(coalesce(NEW.display_name, ''), '\s+', '', 'g'))
     IS DISTINCT FROM lower(regexp_replace(coalesce(OLD.display_name, ''), '\s+', '', 'g')) THEN
    NEW.verified_at := NULL;
    NEW.verification_method := NULL;
    UPDATE public.verification_results
       SET status = 'reverification_required', live_checked_at = NULL
     WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.drop_verification_on_name_change() FROM PUBLIC, anon, authenticated;

-- "zz": muss nach protect_profile_trust_fields laufen, das verified_at sonst zurücksetzt
DROP TRIGGER IF EXISTS trg_zz_drop_verification_on_name_change ON public.profiles;
CREATE TRIGGER trg_zz_drop_verification_on_name_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.drop_verification_on_name_change();

CREATE OR REPLACE FUNCTION public.lock_birthdate_after_check()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin')
     OR NEW.birthdate IS NOT DISTINCT FROM OLD.birthdate THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.verification_results WHERE user_id = NEW.id AND status <> 'rejected')
     OR EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id AND verified_at IS NOT NULL)
     OR EXISTS (SELECT 1 FROM public.verification_requests
                WHERE user_id = NEW.id AND kind IN ('identity', 'youth_documents') AND status = 'pending') THEN
    RAISE EXCEPTION 'Dein Geburtsdatum wurde schon geprüft oder wird gerade geprüft. Eine Änderung ist nur über das GreenMatch-Team möglich.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.lock_birthdate_after_check() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_lock_birthdate_after_check ON public.profile_private;
CREATE TRIGGER trg_lock_birthdate_after_check
  BEFORE UPDATE ON public.profile_private
  FOR EACH ROW EXECUTE FUNCTION public.lock_birthdate_after_check();

-- ------------------------------------------------------------
-- 2. Einmal-Prüfcodes (nur der Server liest und schreibt)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.id_check_codes (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE public.id_check_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.id_check_codes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.id_check_codes TO service_role;

-- ------------------------------------------------------------
-- 3. Fingerabdruck der geprüften Identität
--    HMAC aus Name + Geburtsdatum mit einem Schlüssel, der nur auf dem Server liegt. Daraus lassen sich die Angaben
--    nicht zurückrechnen. Bei gesperrten Personen bleibt er bis zum Ende des dritten Jahres nach der Kontolöschung.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.identity_fingerprints (
  user_id UUID PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  blocked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delete_after DATE
);
CREATE INDEX IF NOT EXISTS identity_fingerprints_fp_idx ON public.identity_fingerprints (fingerprint);
ALTER TABLE public.identity_fingerprints ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.identity_fingerprints FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.identity_fingerprints TO service_role;

CREATE OR REPLACE FUNCTION public.sync_fingerprint_block()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.identity_fingerprints f
     SET blocked = EXISTS (
       SELECT 1 FROM public.account_restrictions r
       WHERE r.user_id = NEW.user_id AND r.lifted_at IS NULL AND r.kind IN ('account', 'permanent'))
   WHERE f.user_id = NEW.user_id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.sync_fingerprint_block() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_sync_fingerprint_block ON public.account_restrictions;
CREATE TRIGGER trg_sync_fingerprint_block AFTER INSERT OR UPDATE ON public.account_restrictions
  FOR EACH ROW EXECUTE FUNCTION public.sync_fingerprint_block();

CREATE OR REPLACE FUNCTION public.release_fingerprint_on_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.identity_fingerprints
   WHERE user_id = OLD.id AND NOT blocked AND OLD.suspended_at IS NULL;
  UPDATE public.identity_fingerprints
     SET blocked = true, delete_after = make_date(EXTRACT(YEAR FROM now())::int + 3, 12, 31)
   WHERE user_id = OLD.id;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.release_fingerprint_on_delete() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_release_fingerprint_on_delete ON public.profiles;
CREATE TRIGGER trg_release_fingerprint_on_delete AFTER DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.release_fingerprint_on_delete();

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
  DELETE FROM public.identity_fingerprints WHERE delete_after < current_date;
  DELETE FROM public.id_check_codes WHERE expires_at < now() - interval '7 days';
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

-- ------------------------------------------------------------
-- 4. + 5. + 6. Kontakt zwischen Erwachsenen und Minderjährigen
-- ------------------------------------------------------------
ALTER TABLE public.verification_results ADD COLUMN IF NOT EXISTS live_checked_at TIMESTAMPTZ;

-- Zählt nur Meldungen geprüfter Personen, damit niemand mit Wegwerfkonten andere aussperrt.
CREATE OR REPLACE FUNCTION public.has_open_severe_report(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_reports r
    WHERE r.reported_user_id = _user_id
      AND r.severity = 'severe'
      AND r.status IN ('open', 'escalated')
      AND public.is_verified(r.reporter_id)
  );
$$;
REVOKE ALL ON FUNCTION public.has_open_severe_report(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_open_severe_report(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.enforce_minor_contact_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF NEW.assigned_helper_id IS NULL
     OR NEW.status NOT IN ('pending_helper', 'assigned', 'in_progress')
     OR NOT public.has_role(NEW.assigned_helper_id, 'helper_youth') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND OLD.assigned_helper_id IS NOT DISTINCT FROM NEW.assigned_helper_id
     AND OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;
  IF NOT public.youth_jobs_enabled() THEN
    RAISE EXCEPTION 'Aufträge für Jugendliche sind zurzeit nicht möglich.';
  END IF;
  -- Bewusst ohne Hinweis auf eine Meldung: Die meldende Person soll nicht gefährdet werden.
  IF public.has_open_severe_report(NEW.customer_id) THEN
    RAISE EXCEPTION 'Dieser Auftrag ist zurzeit nicht möglich. Bitte wende dich an das GreenMatch-Team.';
  END IF;
  IF public.youth_requires_live_check() AND NOT EXISTS (
    SELECT 1 FROM public.verification_results v
    WHERE v.user_id = NEW.customer_id AND v.status = 'verified' AND v.live_checked_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Für Aufträge mit Jugendlichen muss sich der Auftraggeber einmal persönlich beim GreenMatch-Team ausweisen (kurzes Videogespräch oder vor Ort). Das ist noch offen.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_minor_contact_rules() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_enforce_minor_contact_rules ON public.gigs;
CREATE TRIGGER trg_enforce_minor_contact_rules
  BEFORE INSERT OR UPDATE ON public.gigs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_minor_contact_rules();

CREATE OR REPLACE FUNCTION public.enforce_minor_message_hold()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_a UUID;
  v_b UUID;
BEGIN
  IF auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  SELECT participant_a, participant_b INTO v_a, v_b FROM public.conversations WHERE id = NEW.conversation_id;
  IF (public.has_role(v_a, 'helper_youth') OR public.has_role(v_b, 'helper_youth'))
     AND (public.has_open_severe_report(v_a) OR public.has_open_severe_report(v_b)) THEN
    RAISE EXCEPTION 'Dieser Chat ist zurzeit angehalten. Bitte wende dich an das GreenMatch-Team.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_minor_message_hold() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_enforce_minor_message_hold ON public.messages;
CREATE TRIGGER trg_enforce_minor_message_hold
  BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_minor_message_hold();
