-- Restliche Fehler aus der Prüfung vom 30.12.2026, Teil 1. VOR dem Veröffentlichen der neuen App ausführen. Mehrfach ausführbar.

-- 1. Adresse: Wer als Helfer gesperrt oder mit dem Kunden gegenseitig blockiert ist, sieht Straße und Hausnummer nicht mehr.
-- Starten könnte er den Auftrag ohnehin nicht (enforce_gig_safety_rules).
CREATE OR REPLACE FUNCTION public.can_view_gig_location(p_gig_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1 FROM public.gigs g
      WHERE g.id = p_gig_id
        AND (
          g.customer_id = auth.uid()
          OR (g.assigned_helper_id = auth.uid() AND g.status IN ('assigned', 'in_progress')
              AND NOT public.is_restricted(auth.uid(), 'jobs')
              AND NOT public.users_blocked(auth.uid(), g.customer_id))
        )
    )
  );
$$;

-- 2. Auktionen
-- Sofortkauf nur, solange kein Gebot mindestens so hoch ist.
CREATE OR REPLACE FUNCTION public.purchase_service_listing(p_listing_id uuid, p_buy_now boolean, p_address text, p_postal_code text, p_district text DEFAULT NULL::text, p_expected_price_cents integer DEFAULT NULL::integer)
RETURNS gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_listing public.service_listings%ROWTYPE;
  v_price INT;
  v_gig public.gigs%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_listing FROM public.service_listings WHERE id = p_listing_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'listing_not_found'; END IF;
  IF v_listing.status <> 'active' THEN RAISE EXCEPTION 'listing_not_active'; END IF;
  IF p_buy_now THEN
    IF v_listing.listing_type <> 'auction' OR v_listing.buy_now_price_cents IS NULL THEN RAISE EXCEPTION 'buy_now_not_available'; END IF;
    IF v_listing.auction_end_time IS NOT NULL AND v_listing.auction_end_time <= now() THEN RAISE EXCEPTION 'auction_ended'; END IF;
    IF EXISTS (SELECT 1 FROM public.auction_bids b WHERE b.listing_id = p_listing_id AND b.amount_cents >= v_listing.buy_now_price_cents) THEN
      RAISE EXCEPTION 'buy_now_below_bid';
    END IF;
    v_price := v_listing.buy_now_price_cents;
  ELSE
    IF v_listing.listing_type = 'auction' THEN RAISE EXCEPTION 'auctions_require_bid_or_buy_now'; END IF;
    v_price := v_listing.price_cents;
  END IF;
  IF v_price IS NULL THEN RAISE EXCEPTION 'listing_has_no_price'; END IF;
  IF p_expected_price_cents IS NOT NULL AND p_expected_price_cents <> v_price THEN RAISE EXCEPTION 'price_changed'; END IF;
  PERFORM public.assert_can_book(auth.uid(), v_listing.helper_id);
  PERFORM public.save_booking_address(p_listing_id, p_address, p_postal_code, p_district);
  v_gig := public.create_listing_gig(v_listing, auth.uid(), v_price, NULL, 60, NULL);
  PERFORM public.close_listing_as_sold(p_listing_id);
  RETURN v_gig;
END;
$$;

CREATE OR REPLACE FUNCTION public.close_listing_as_sold(p_listing_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.offers SET status = 'rejected', updated_at = now()
    WHERE listing_id = p_listing_id AND status IN ('pending', 'countered');
  UPDATE public.service_listings SET status = 'sold' WHERE id = p_listing_id;
  -- Läuft die Auktion nach einem Sofortkauf noch, kann der Kauf abgesagt werden und die Auktion weitergehen. Ohne ihre Adressen
  -- könnten die bisherigen Bieter dann nicht mehr gewinnen. Gelöscht wird nach dem Ende: purge_auction_addresses().
  DELETE FROM public.booking_addresses a WHERE a.listing_id = p_listing_id
    AND NOT EXISTS (SELECT 1 FROM public.service_listings l
      WHERE l.id = p_listing_id AND l.listing_type = 'auction' AND l.auction_end_time > now());
END; $$;

-- Adressen beendeter Auktionen aufräumen (Aufruf vom Server, siehe auctions.server.ts).
CREATE OR REPLACE FUNCTION public.purge_auction_addresses()
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.booking_addresses a USING public.service_listings l
    WHERE l.id = a.listing_id AND l.listing_type = 'auction' AND l.status <> 'active' AND l.auction_end_time <= now();
$$;
REVOKE ALL ON FUNCTION public.purge_auction_addresses() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_auction_addresses() TO service_role;

-- Eine abgelaufene Auktion ohne Zuschlag darf der Helfer löschen, auch wenn Gebote da waren. Sonst bliebe sie für immer in der Liste.
DROP POLICY IF EXISTS "Helpers delete their own listings" ON public.service_listings;
CREATE POLICY "Helpers delete their own listings" ON public.service_listings
  FOR DELETE TO authenticated USING (
    helper_id = auth.uid() AND status <> 'sold'
    AND (status = 'expired' OR NOT EXISTS (SELECT 1 FROM public.auction_bids b WHERE b.listing_id = service_listings.id)));

-- 3. Buchen mit Termin
CREATE OR REPLACE FUNCTION public.purchase_with_schedule(p_listing_id uuid, p_scheduled_at timestamp with time zone, p_scheduled_end timestamp with time zone, p_message text, p_address text, p_postal_code text, p_district text DEFAULT NULL::text, p_expected_price_cents integer DEFAULT NULL::integer)
RETURNS gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_listing public.service_listings%ROWTYPE;
  v_helper public.profiles%ROWTYPE;
  v_minutes INT := 60;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_listing FROM public.service_listings WHERE id = p_listing_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'listing_not_found'; END IF;
  IF v_listing.status <> 'active' THEN RAISE EXCEPTION 'listing_not_active'; END IF;
  IF v_listing.listing_type = 'auction' THEN RAISE EXCEPTION 'auctions_cannot_be_booked_directly'; END IF;
  IF v_listing.price_cents IS NULL THEN RAISE EXCEPTION 'listing_has_no_price'; END IF;
  IF p_expected_price_cents IS NOT NULL AND p_expected_price_cents <> v_listing.price_cents THEN RAISE EXCEPTION 'price_changed'; END IF;
  IF p_scheduled_at IS NULL OR p_scheduled_at < now() + interval '2 hours' THEN RAISE EXCEPTION 'scheduled_too_soon'; END IF;
  PERFORM public.assert_can_book(auth.uid(), v_listing.helper_id);

  SELECT * INTO v_helper FROM public.profiles WHERE id = v_listing.helper_id;
  IF COALESCE(v_helper.vacation_mode, FALSE)
     AND (v_helper.vacation_return_date IS NULL OR p_scheduled_at < v_helper.vacation_return_date::timestamptz) THEN
    RAISE EXCEPTION 'helper_on_vacation';
  END IF;
  IF p_scheduled_end IS NOT NULL THEN
    v_minutes := EXTRACT(EPOCH FROM (p_scheduled_end - p_scheduled_at)) / 60;
    IF v_minutes <= 0 OR v_minutes > 720 THEN v_minutes := 60; END IF;
  END IF;

  -- Zwei gleichzeitige Buchungen beim selben Helfer nacheinander prüfen, auch bei verschiedenen Angeboten.
  PERFORM pg_advisory_xact_lock(hashtextextended(v_listing.helper_id::text, 0));
  -- Kein anderer Termin des Helfers zu dieser Zeit (30 Minuten Puffer für die Anfahrt).
  IF EXISTS (
    SELECT 1 FROM public.gigs g
    WHERE g.assigned_helper_id = v_listing.helper_id
      AND g.status IN ('pending_helper', 'assigned', 'in_progress')
      AND g.scheduled_at IS NOT NULL
      AND tstzrange(g.scheduled_at - interval '30 minutes',
                    g.scheduled_at + make_interval(mins => COALESCE(g.duration_minutes, 60)) + interval '30 minutes')
          && tstzrange(p_scheduled_at, p_scheduled_at + make_interval(mins => v_minutes))
  ) THEN
    RAISE EXCEPTION 'helper_not_available';
  END IF;

  -- Ein offener Preisvorschlag derselben Person ist damit erledigt. Bliebe er stehen, könnte der Helfer ihn nicht mehr annehmen,
  -- weil die Buchung die gespeicherte Adresse verbraucht.
  UPDATE public.offers SET status = 'withdrawn', updated_at = now()
    WHERE listing_id = p_listing_id AND offerer_id = auth.uid() AND status IN ('pending', 'countered');
  PERFORM public.save_booking_address(p_listing_id, p_address, p_postal_code, p_district);
  -- Das Angebot bleibt buchbar: Doppelbuchungen verhindert die Terminprüfung oben.
  RETURN public.create_listing_gig(v_listing, auth.uid(), v_listing.price_cents, p_scheduled_at, v_minutes, p_message);
END;
$$;

-- 4. Sagt ein Helfer nach der Zusage ab, zählt das auch bei Aufträgen aus einem Gebot fürs Vertrauens-Schild. Der Auftrag selbst wird
-- wieder „offen“ und merkt sich die Absage nicht.
CREATE TABLE IF NOT EXISTS public.gig_withdrawals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gig_id UUID NOT NULL REFERENCES public.gigs(id) ON DELETE CASCADE,
  helper_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gig_withdrawals_helper_idx ON public.gig_withdrawals (helper_id, created_at);
CREATE INDEX IF NOT EXISTS gig_withdrawals_gig_idx ON public.gig_withdrawals (gig_id);
ALTER TABLE public.gig_withdrawals ENABLE ROW LEVEL SECURITY; -- bewusst ohne Policy: nur der Server liest
REVOKE ALL ON public.gig_withdrawals FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.gig_withdrawals TO service_role;
CREATE OR REPLACE FUNCTION public.log_gig_withdrawal()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Nur die eigene Absage. Löst der Server den Auftrag (Eltern, Kontolöschung), ist auth.uid() leer.
  IF auth.uid() = OLD.assigned_helper_id THEN
    INSERT INTO public.gig_withdrawals (gig_id, helper_id) VALUES (OLD.id, OLD.assigned_helper_id);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.log_gig_withdrawal() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_log_gig_withdrawal ON public.gigs;
CREATE TRIGGER trg_log_gig_withdrawal AFTER UPDATE ON public.gigs
  FOR EACH ROW WHEN (OLD.status = 'assigned' AND NEW.status = 'open' AND OLD.assigned_helper_id IS NOT NULL)
  EXECUTE FUNCTION public.log_gig_withdrawal();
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
  DELETE FROM public.gig_withdrawals WHERE created_at < now() - interval '1 year';
  IF to_regclass('public.account_deletion_log') IS NOT NULL THEN
    DELETE FROM public.account_deletion_log
    WHERE make_date(EXTRACT(YEAR FROM created_at)::int + 3, 12, 31) < current_date;
    GET DIAGNOSTICS v_log = ROW_COUNT;
  END IF;
  RETURN jsonb_build_object('evidence', v_evidence, 'deletion_log', v_log);
END;
$$;

-- 5. Grenzen beim Veröffentlichen wie in der App (GIG_LIMITS): Direktbuchungen zählen nicht, laufende Verhandlungen zählen als offen.
CREATE OR REPLACE FUNCTION public.is_public_posting(p_gig public.gigs)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_gig.source_listing_id IS NULL
    AND (p_gig.assigned_helper_id IS NULL OR EXISTS (SELECT 1 FROM public.negotiations n WHERE n.gig_id = p_gig.id));
$$;
REVOKE ALL ON FUNCTION public.is_public_posting(public.gigs) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.enforce_gig_posting_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_addr TEXT;
  v_hour INTEGER;
  v_day INTEGER;
  v_open INTEGER;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  IF NEW.postal_code IS NULL OR NEW.postal_code !~ '^79(098|100|102|104|106|108|110|111|112|114|115|117)$' THEN
    RAISE EXCEPTION 'Aufträge können aktuell nur innerhalb von Freiburg im Breisgau veröffentlicht werden (Postleitzahlen 79098 bis 79117).';
  END IF;

  v_addr := btrim(coalesce(NEW.address, ''));
  IF v_addr !~ '^[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß .''’-]{2,59} +[0-9]{1,3} ?[A-Za-z]?' THEN
    RAISE EXCEPTION 'Bitte gib die Adresse mit Straße und Hausnummer an, zum Beispiel „Schwarzwaldstraße 12“.';
  END IF;

  IF public.contains_private_contact(coalesce(NEW.title, '') || ' ' || coalesce(NEW.description, '') || ' ' || v_addr) THEN
    RAISE EXCEPTION 'Bitte keine Telefonnummern, E-Mail-Adressen oder Links in Titel, Beschreibung oder Adresse. Kontakt läuft über den Chat in GreenMatch.';
  END IF;

  IF NEW.status = 'open' THEN
    SELECT count(*) INTO v_hour FROM public.gigs g
      WHERE customer_id = NEW.customer_id AND created_at > now() - interval '1 hour' AND public.is_public_posting(g);
    IF v_hour >= 3 THEN
      RAISE EXCEPTION 'Du hast in der letzten Stunde schon mehrere Aufträge veröffentlicht. Bitte warte etwas, bevor du den nächsten einstellst.';
    END IF;

    SELECT count(*) INTO v_day FROM public.gigs g
      WHERE customer_id = NEW.customer_id AND created_at > now() - interval '24 hours' AND public.is_public_posting(g);
    IF v_day >= 8 THEN
      RAISE EXCEPTION 'Du hast heute schon sehr viele Aufträge veröffentlicht. Bitte versuche es morgen erneut.';
    END IF;

    SELECT count(*) INTO v_open FROM public.gigs
      WHERE customer_id = NEW.customer_id AND status IN ('open', 'negotiating');
    IF v_open >= 5 THEN
      RAISE EXCEPTION 'Du hast schon 5 offene Aufträge. Bitte schließe oder storniere einen, bevor du einen neuen veröffentlichst.';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.gigs g
      JOIN public.gig_locations gl ON gl.gig_id = g.id
      WHERE g.customer_id = NEW.customer_id
        AND g.status <> 'cancelled'
        AND g.created_at > now() - interval '14 days'
        AND lower(btrim(g.title)) = lower(btrim(NEW.title))
        AND lower(btrim(coalesce(gl.address, ''))) = lower(v_addr)
    ) THEN
      RAISE EXCEPTION 'Diesen Auftrag hast du an dieser Adresse schon veröffentlicht.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 6. Adressen im Text auch dann erkennen, wenn unsichtbare Zeichen oder Vollbreite-Ziffern dazwischen stehen (wie containsStreetAddress in der App).
CREATE OR REPLACE FUNCTION public.contains_street_address(_text TEXT)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT public.normalize_contact_text(coalesce(_text, '')) ~* (
    '([a-zäöüß][a-zäöüß.\-]*(straße|strasse|str\.?|weg|allee|platz|gasse|ufer|damm|pfad|steig|halde)\.?'
    || '|[a-zäöüß]{3,}\s+(straße|strasse|weg|allee|platz|gasse|ufer|damm|pfad|steig|halde))'
    || '\s*\d{1,3}(?!\d)'
    || '(?!\s?(m|cm|km|qm|m²|m2|meter|min|minuten|stunden?|std|h|uhr|kg|l|€|euro|%|tage?|wochen?|monate?|jahre?|personen|stück|stueck|x|mal)(?![a-zäöüß]))'
  );
$$;

-- 7. Neue Konten heißen bis zur Einrichtung „Nutzer“. Vorher stand dort der Anfang der E-Mail-Adresse, lesbar für alle Angemeldeten.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_name TEXT := COALESCE(NULLIF(btrim(NEW.raw_user_meta_data->>'display_name'), ''), 'Nutzer');
BEGIN
  IF NOT public.setting_is_true('registration_enabled', true)
     AND NOT EXISTS (
       SELECT 1 FROM public.guardian_links g
       WHERE g.status = 'invited' AND lower(btrim(g.invited_email)) = lower(btrim(NEW.email))
     ) THEN
    RAISE EXCEPTION 'registration_closed';
  END IF;
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, CASE WHEN public.contains_private_contact(v_name) THEN 'Nutzer' ELSE v_name END)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- 8. Einwilligung der Eltern archivieren, wenn das Eltern-Konto gelöscht wird. Danach ist nicht mehr bekannt, wer zugestimmt hat.
CREATE OR REPLACE FUNCTION public.archive_guardian_consent()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.legal_evidence_archive (subject_user_id, related_user_id, kind, text_version, declared_at)
  VALUES (OLD.guardian_user_id, OLD.child_id, 'guardian_consent', OLD.consent_text_version, OLD.consent_given_at);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.archive_guardian_consent() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_archive_guardian_consent ON public.guardian_links;
CREATE TRIGGER trg_archive_guardian_consent AFTER UPDATE ON public.guardian_links
  FOR EACH ROW WHEN (OLD.guardian_user_id IS NOT NULL AND NEW.guardian_user_id IS NULL AND OLD.consent_given_at IS NOT NULL)
  EXECUTE FUNCTION public.archive_guardian_consent();

-- 9. Admin-Protokoll überlebt die Löschung des Admin-Kontos. admin_ref behält die Kennung.
ALTER TABLE public.admin_audit_log ADD COLUMN IF NOT EXISTS admin_ref UUID;
UPDATE public.admin_audit_log SET admin_ref = admin_id WHERE admin_ref IS NULL;
ALTER TABLE public.admin_audit_log ALTER COLUMN admin_id DROP NOT NULL;
ALTER TABLE public.admin_audit_log DROP CONSTRAINT IF EXISTS admin_audit_log_admin_id_fkey;
ALTER TABLE public.admin_audit_log ADD CONSTRAINT admin_audit_log_admin_id_fkey
  FOREIGN KEY (admin_id) REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE OR REPLACE FUNCTION public.keep_admin_ref()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.admin_ref := NEW.admin_id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.keep_admin_ref() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_keep_admin_ref ON public.admin_audit_log;
CREATE TRIGGER trg_keep_admin_ref BEFORE INSERT ON public.admin_audit_log
  FOR EACH ROW EXECUTE FUNCTION public.keep_admin_ref();

-- 10. Chatübersicht: letzte Nachricht und Zahl der ungelesenen je Chat. Läuft mit den Rechten der angemeldeten Person (RLS greift).
CREATE OR REPLACE FUNCTION public.my_chat_overview()
RETURNS TABLE(conversation_id UUID, sender_id UUID, body TEXT, created_at TIMESTAMPTZ, unread INTEGER)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT c.id, m.sender_id, m.body, m.created_at,
    (SELECT count(*)::int FROM public.messages u
      WHERE u.conversation_id = c.id AND u.sender_id <> auth.uid()
        AND u.created_at > coalesce((SELECT r.last_read_at FROM public.conversation_reads r
          WHERE r.conversation_id = c.id AND r.user_id = auth.uid()), '-infinity'::timestamptz))
  FROM public.conversations c
  JOIN LATERAL (SELECT x.sender_id, x.body, x.created_at FROM public.messages x
    WHERE x.conversation_id = c.id ORDER BY x.created_at DESC LIMIT 1) m ON true
  WHERE auth.uid() IN (c.participant_a, c.participant_b);
$$;
REVOKE ALL ON FUNCTION public.my_chat_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_chat_overview() TO authenticated, service_role;

-- 11. Indizes für oft gefilterte Spalten
CREATE INDEX IF NOT EXISTS escrow_transactions_gig_idx ON public.escrow_transactions (gig_id);
CREATE INDEX IF NOT EXISTS gigs_source_listing_idx ON public.gigs (source_listing_id) WHERE source_listing_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS user_reports_open_reported_idx ON public.user_reports (reported_user_id) WHERE status IN ('open', 'escalated');
CREATE INDEX IF NOT EXISTS offers_offerer_idx ON public.offers (offerer_id);
CREATE INDEX IF NOT EXISTS auction_bids_bidder_idx ON public.auction_bids (bidder_id);
CREATE INDEX IF NOT EXISTS reviews_customer_idx ON public.reviews (customer_id);
