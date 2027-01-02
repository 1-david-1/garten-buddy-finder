-- Zwei Lücken aus dem simulierten Angriff vom 2.1.2027.
--
-- 1) Auktionen umgingen den Jugendschutz: guard_gig_insert verbietet Jugend-Konten als Auftraggeber und Eltern als
--    Auftraggeber ihres eigenen Kindes, gilt aber nicht für den Server (auth.uid() ist leer). Genau der beendet Auktionen.
--    Die Regeln stehen jetzt in booking_block_reason. Die prüft jeder Buchungsweg, auch der Server, und schon beim Gebot.
--    Alte Gebote solcher Konten werden beim Beenden übersprungen.
-- 2) Viele Textfelder hatten nur in der App eine Längengrenze. Direkt an der Datenbank ließen sich Megabyte speichern,
--    eine 5-MB-Postleitzahl blähte so die Helferliste für alle auf.

CREATE OR REPLACE FUNCTION public.booking_block_reason(p_buyer UUID, p_helper UUID)
RETURNS TEXT LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_buyer IS NULL THEN RETURN 'not_authenticated'; END IF;
  IF p_buyer = p_helper THEN RETURN 'cannot_purchase_own_listing'; END IF;
  IF public.has_role(p_buyer, 'helper_youth') THEN RETURN 'youth_cannot_book'; END IF;
  -- Sonst gäbe dieselbe Person den Auftrag in Auftrag und als Elternteil frei.
  IF EXISTS (
    SELECT 1 FROM public.guardian_links l
    WHERE l.child_id = p_helper AND l.guardian_user_id = p_buyer AND l.status = 'active'
  ) THEN
    RETURN 'guardian_cannot_book_own_child';
  END IF;
  IF public.is_restricted(p_buyer, 'jobs') THEN RETURN 'account_restricted'; END IF;
  IF public.verification_required() AND NOT public.is_verified(p_buyer) THEN RETURN 'buyer_not_verified'; END IF;
  IF public.users_blocked(p_buyer, p_helper) THEN RETURN 'user_blocked'; END IF;
  IF public.is_restricted(p_helper, 'jobs') OR (public.verification_required() AND NOT public.is_verified(p_helper)) THEN
    RETURN 'helper_not_bookable';
  END IF;
  IF public.has_role(p_helper, 'helper_youth') THEN
    IF NOT public.youth_jobs_enabled() OR NOT public.has_guardian_consent(p_helper) THEN RETURN 'helper_not_bookable'; END IF;
    IF public.has_open_severe_report(p_buyer) THEN RETURN 'youth_booking_not_possible'; END IF;
    IF public.youth_requires_live_check() AND NOT EXISTS (
      SELECT 1 FROM public.verification_results v
      WHERE v.user_id = p_buyer AND v.status = 'verified' AND v.live_checked_at IS NOT NULL
    ) THEN
      RETURN 'live_check_required';
    END IF;
  END IF;
  RETURN NULL;
END; $$;

-- NOT VALID: gilt für alles Neue und jede Änderung, ohne dass ein alter, zu langer Eintrag das Einspielen verhindert.
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_field_lengths;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_field_lengths CHECK (
  char_length(coalesce(postal_code, '')) <= 10
  AND char_length(coalesce(ust_id, '')) <= 40
  AND char_length(coalesce(language, '')) <= 10
  AND char_length(coalesce(profile_image_url, '')) <= 1000
  AND cardinality(coalesce(categories, '{}')) <= 20
  AND char_length(coalesce(categories::text, '')) <= 1000
  AND char_length(coalesce(notification_prefs::text, '')) <= 2000
) NOT VALID;

ALTER TABLE public.profile_private DROP CONSTRAINT IF EXISTS profile_private_field_lengths;
ALTER TABLE public.profile_private ADD CONSTRAINT profile_private_field_lengths CHECK (
  char_length(coalesce(tax_id, '')) <= 40 AND char_length(coalesce(guardian_email, '')) <= 254
) NOT VALID;

ALTER TABLE public.service_listings DROP CONSTRAINT IF EXISTS service_listings_postal_code_length;
ALTER TABLE public.service_listings ADD CONSTRAINT service_listings_postal_code_length CHECK (
  char_length(coalesce(postal_code, '')) <= 10
) NOT VALID;

-- Adresse und Postleitzahl eines Auftrags verschiebt ein Trigger aus gigs hierher.
ALTER TABLE public.gig_locations DROP CONSTRAINT IF EXISTS gig_locations_field_lengths;
ALTER TABLE public.gig_locations ADD CONSTRAINT gig_locations_field_lengths CHECK (
  char_length(coalesce(address, '')) <= 250 AND char_length(coalesce(postal_code, '')) <= 10
) NOT VALID;

ALTER TABLE public.gigs DROP CONSTRAINT IF EXISTS gigs_age_groups_length;
ALTER TABLE public.gigs ADD CONSTRAINT gigs_age_groups_length CHECK (
  cardinality(coalesce(allowed_age_groups, '{}')) <= 10 AND char_length(coalesce(allowed_age_groups::text, '')) <= 500
) NOT VALID;

ALTER TABLE public.user_reports DROP CONSTRAINT IF EXISTS user_reports_attachments_length;
ALTER TABLE public.user_reports ADD CONSTRAINT user_reports_attachments_length CHECK (
  cardinality(coalesce(attachments, '{}')) <= 10 AND char_length(coalesce(attachments::text, '')) <= 5000
) NOT VALID;

ALTER TABLE public.user_consents DROP CONSTRAINT IF EXISTS user_consents_text_version_length;
ALTER TABLE public.user_consents ADD CONSTRAINT user_consents_text_version_length CHECK (char_length(text_version) <= 100) NOT VALID;

ALTER TABLE public.gig_safety_confirmations DROP CONSTRAINT IF EXISTS gig_safety_confirmations_text_version_length;
ALTER TABLE public.gig_safety_confirmations ADD CONSTRAINT gig_safety_confirmations_text_version_length CHECK (
  char_length(text_version) <= 100
) NOT VALID;
