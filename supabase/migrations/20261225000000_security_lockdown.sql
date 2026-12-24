-- ============================================================
-- Sicherheits-Abschluss vor dem Start
--
-- Jeder kann mit dem öffentlichen Schlüssel und dem eigenen Login direkt mit der Datenbank sprechen, an der
-- App vorbei. Diese Migration sorgt dafür, dass dabei nur noch das geht, was auch in der App erlaubt ist:
--   1. Hilfsfunktionen und Einstellungen (Wartung, Registrierung, Höchstbetrag wirken jetzt wirklich)
--   2. Aufträge: kein direktes Ändern mehr, nur noch Stornieren und Termin vorschlagen über Funktionen
--   3. Gebote: nur anlegen, nur auf passende offene Aufträge
--   4. Angebote, Preisvorschläge, Auktionen: Ort ist immer die Adresse der Kundin/des Kunden
--   5. Bewertungen, Zahlungen, Rechnungen
--   6. Jugendliche: Sichtbarkeit und Chat nur mit Anlass
--   7. Meldungen und Nachweise überstehen Kontolöschungen
--   8. Rechte: alles entzogen und einzeln neu vergeben
--
-- WICHTIG: zusammen mit der passenden App-Version einspielen (die alte App ruft Funktionen mit alten Parametern auf).
-- ============================================================
DO $$ BEGIN
  IF to_regclass('public.gigs') IS NULL OR to_regclass('public.legal_evidence_archive') IS NULL THEN
    RAISE EXCEPTION 'Bitte zuerst alle früheren Migrationen einspielen (es fehlt mindestens 20261224000000_legal_protection.sql).';
  END IF;
END $$;

-- ------------------------------------------------------------
-- 1. Einstellungen und Hilfsfunktionen
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.setting_is_true(p_key TEXT, p_default BOOLEAN)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT lower(value #>> '{}') = 'true' FROM public.admin_settings WHERE key = p_key), p_default);
$$;

CREATE OR REPLACE FUNCTION public.max_gig_budget()
RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((
    SELECT (value #>> '{}')::int FROM public.admin_settings
    WHERE key = 'max_gig_budget_cents' AND (value #>> '{}') ~ '^[1-9][0-9]{0,8}$'
  ), 500000);
$$;

-- Einzige Funktion, die auch ohne Anmeldung aufrufbar ist (Anmeldeseite, Wartungshinweis).
CREATE OR REPLACE FUNCTION public.get_public_settings()
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'registrationEnabled', public.setting_is_true('registration_enabled', true),
    'maintenanceMode', public.setting_is_true('maintenance_mode', false),
    'maxGigBudgetCents', public.max_gig_budget()
  );
$$;

-- Registrierung geschlossen: nur eingeladene Eltern dürfen noch ein Konto anlegen.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.setting_is_true('registration_enabled', true)
     AND NOT EXISTS (
       SELECT 1 FROM public.guardian_links g
       WHERE g.status = 'invited' AND lower(btrim(g.invited_email)) = lower(btrim(NEW.email))
     ) THEN
    RAISE EXCEPTION 'registration_closed';
  END IF;
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

-- Straße mit Hausnummer im Freitext (gleiche Regel wie containsStreetAddress in src/lib/gig-location.ts, ohne PLZ).
CREATE OR REPLACE FUNCTION public.contains_street_address(_text TEXT)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT coalesce(_text, '') ~* (
    '([a-zäöüß][a-zäöüß.\-]*(straße|strasse|str\.?|weg|allee|platz|gasse|ufer|damm|pfad|steig|halde)\.?'
    || '|[a-zäöüß]{3,}\s+(straße|strasse|weg|allee|platz|gasse|ufer|damm|pfad|steig|halde))'
    || '\s*\d{1,3}(?!\d)'
    || '(?!\s?(m|cm|km|qm|m²|m2|meter|min|minuten|stunden?|std|h|uhr|kg|l|€|euro|%|tage?|wochen?|monate?|jahre?|personen|stück|stueck|x|mal)(?![a-zäöüß]))'
  );
$$;

-- Beträge: Obergrenze aus den Einstellungen, für alles, was ein Nutzer auslöst.
CREATE OR REPLACE FUNCTION public.enforce_amount_limits()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_max INT := public.max_gig_budget();
  v_row JSONB := to_jsonb(NEW);
  v_col TEXT;
  v_amount INT;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  FOREACH v_col IN ARRAY TG_ARGV LOOP
    v_amount := (v_row ->> v_col)::int;
    IF TG_OP = 'UPDATE' AND (to_jsonb(OLD) ->> v_col) IS NOT DISTINCT FROM (v_row ->> v_col) THEN
      CONTINUE;
    END IF;
    IF v_amount IS NOT NULL AND v_amount <= 0 THEN
      RAISE EXCEPTION 'Der Betrag muss größer als 0 € sein.';
    END IF;
    IF v_amount > v_max THEN
      RAISE EXCEPTION 'Der Betrag darf höchstens % € sein.', to_char(v_max / 100.0, 'FM999999990');
    END IF;
  END LOOP;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_amount_limits ON public.gigs;
CREATE TRIGGER trg_amount_limits BEFORE INSERT OR UPDATE OF budget_cents ON public.gigs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_amount_limits('budget_cents');
DROP TRIGGER IF EXISTS trg_amount_limits ON public.negotiations;
CREATE TRIGGER trg_amount_limits BEFORE INSERT OR UPDATE OF bid_cents, counter_bid_cents ON public.negotiations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_amount_limits('bid_cents', 'counter_bid_cents');
DROP TRIGGER IF EXISTS trg_amount_limits ON public.service_listings;
CREATE TRIGGER trg_amount_limits BEFORE INSERT OR UPDATE ON public.service_listings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_amount_limits('price_cents', 'start_price_cents', 'reserve_price_cents', 'buy_now_price_cents');

-- ------------------------------------------------------------
-- 2. Aufträge
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Bidding helper can move gig to negotiating" ON public.gigs;
DROP POLICY IF EXISTS "Assigned helper can update gig status" ON public.gigs;
DROP POLICY IF EXISTS "Customer manages own gigs" ON public.gigs;
DROP POLICY IF EXISTS "Helpers can view open gigs" ON public.gigs;

-- Eigenes Gebot auf diesen Auftrag? (als Funktion, weil sich die Regeln von gigs und negotiations sonst gegenseitig aufrufen)
CREATE OR REPLACE FUNCTION public.has_own_bid(p_gig_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.negotiations n WHERE n.gig_id = p_gig_id AND n.helper_id = auth.uid());
$$;

DROP POLICY IF EXISTS "Customer views own gigs" ON public.gigs;
CREATE POLICY "Customer views own gigs" ON public.gigs
  FOR SELECT TO authenticated USING (auth.uid() = customer_id);
-- Neu nur als offene Ausschreibung oder als Anfrage an einen bestimmten Helfer. Alles Weitere läuft über Funktionen.
DROP POLICY IF EXISTS "Customer creates own gigs" ON public.gigs;
CREATE POLICY "Customer creates own gigs" ON public.gigs
  FOR INSERT TO authenticated WITH CHECK (
    auth.uid() = customer_id
    AND (
      (status = 'open' AND assigned_helper_id IS NULL)
      OR (status = 'pending_helper' AND assigned_helper_id IS NOT NULL AND assigned_helper_id <> auth.uid())
    )
  );
-- Laufende Aufträge anderer Helfer gehen niemanden etwas an (vorher sah jeder Helfer sie samt zugewiesener Person).
CREATE POLICY "Helpers can view open gigs" ON public.gigs
  FOR SELECT TO authenticated USING (
    public.is_helper(auth.uid())
    AND (status IN ('open', 'negotiating') OR (status IN ('assigned', 'in_progress') AND public.has_own_bid(id)))
  );

-- Das erste Gebot setzt den Auftrag auf "in Verhandlung" (vorher durfte der Bieter dafür den ganzen Auftrag ändern).
CREATE OR REPLACE FUNCTION public.mark_gig_negotiating()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.gigs SET status = 'negotiating' WHERE id = NEW.gig_id AND status = 'open';
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_mark_gig_negotiating ON public.negotiations;
CREATE TRIGGER trg_mark_gig_negotiating AFTER INSERT ON public.negotiations
  FOR EACH ROW WHEN (NEW.status = 'pending') EXECUTE FUNCTION public.mark_gig_negotiating();

-- Gebuchtes Angebot nach Absage wieder freigeben: genau das gebuchte. Abgelaufene Auktionen starten nicht neu.
CREATE OR REPLACE FUNCTION public.release_source_listing(p_gig public.gigs)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_listing public.service_listings%ROWTYPE;
BEGIN
  IF p_gig.source_listing_id IS NOT NULL THEN
    SELECT * INTO v_listing FROM public.service_listings WHERE id = p_gig.source_listing_id AND status = 'sold' FOR UPDATE;
  ELSE
    -- Aufträge aus der Zeit vor dieser Migration kennen ihr Angebot nicht.
    SELECT * INTO v_listing FROM public.service_listings
      WHERE helper_id = p_gig.assigned_helper_id AND title = p_gig.title AND status = 'sold'
      ORDER BY updated_at DESC LIMIT 1 FOR UPDATE;
  END IF;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  BEGIN
    UPDATE public.service_listings
      SET status = CASE
            WHEN v_listing.listing_type = 'auction' AND coalesce(v_listing.auction_end_time, now()) <= now()
              THEN 'expired'::public.service_listing_status
            ELSE 'active'::public.service_listing_status END,
          updated_at = now()
      WHERE id = v_listing.id;
  EXCEPTION WHEN OTHERS THEN
    -- z. B. fehlende Freigabe der Eltern: als Entwurf zurück, die Absage selbst darf daran nicht scheitern
    UPDATE public.service_listings SET status = 'draft', updated_at = now() WHERE id = v_listing.id;
  END;
END; $$;

CREATE OR REPLACE FUNCTION public.cancel_gig(p_gig_id UUID, p_reason TEXT)
RETURNS public.gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_gig public.gigs%ROWTYPE;
  v_reason TEXT := left(btrim(coalesce(p_reason, '')), 500);
BEGIN
  SELECT * INTO v_gig FROM public.gigs WHERE id = p_gig_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'gig_not_found'; END IF;
  IF auth.uid() IS NULL OR (auth.uid() <> v_gig.customer_id AND auth.uid() IS DISTINCT FROM v_gig.assigned_helper_id) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF v_gig.status NOT IN ('open', 'negotiating', 'pending_helper', 'assigned', 'in_progress') THEN
    RAISE EXCEPTION 'gig_not_cancellable';
  END IF;
  IF v_reason = '' THEN RAISE EXCEPTION 'reason_required'; END IF;

  UPDATE public.gigs
    SET status = 'cancelled', cancellation_reason = v_reason, cancelled_by = auth.uid(), cancelled_at = now()
    WHERE id = p_gig_id RETURNING * INTO v_gig;
  UPDATE public.escrow_transactions SET state = 'cancelled' WHERE gig_id = p_gig_id AND state IN ('pending', 'held');
  UPDATE public.negotiations SET status = 'declined' WHERE gig_id = p_gig_id AND status IN ('pending', 'countered');
  UPDATE public.verification_requests SET status = 'cancelled', decided_at = now()
    WHERE gig_id = p_gig_id AND kind = 'job_approval' AND status = 'pending';
  IF v_gig.assigned_helper_id IS NOT NULL THEN
    PERFORM public.release_source_listing(v_gig);
  END IF;
  RETURN v_gig;
END; $$;

-- Termin: nach der Annahme ist er fest. Ausnahme: Es gab noch gar keinen.
CREATE OR REPLACE FUNCTION public.propose_gig_date(p_gig_id UUID, p_scheduled_at TIMESTAMPTZ)
RETURNS public.gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_gig public.gigs%ROWTYPE;
BEGIN
  SELECT * INTO v_gig FROM public.gigs WHERE id = p_gig_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'gig_not_found'; END IF;
  IF auth.uid() IS NULL OR auth.uid() <> v_gig.customer_id THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF p_scheduled_at IS NULL OR p_scheduled_at < now() THEN RAISE EXCEPTION 'date_in_past'; END IF;
  IF NOT (v_gig.status IN ('open', 'negotiating', 'pending_helper')
          OR (v_gig.status = 'assigned' AND v_gig.scheduled_at IS NULL)) THEN
    RAISE EXCEPTION 'gig_already_accepted';
  END IF;
  UPDATE public.gigs SET scheduled_at = p_scheduled_at WHERE id = p_gig_id RETURNING * INTO v_gig;
  RETURN v_gig;
END; $$;

CREATE OR REPLACE FUNCTION public.respond_to_booking(p_gig_id UUID, p_accept BOOLEAN)
RETURNS public.gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_gig public.gigs%ROWTYPE;
  v_from_bid BOOLEAN;
BEGIN
  SELECT * INTO v_gig FROM public.gigs WHERE id = p_gig_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'gig_not_found'; END IF;
  IF auth.uid() IS NULL OR v_gig.assigned_helper_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF v_gig.status NOT IN ('pending_helper', 'assigned') THEN RAISE EXCEPTION 'gig_not_pending_helper'; END IF;

  IF p_accept THEN
    IF v_gig.status = 'pending_helper' THEN
      UPDATE public.gigs SET status = 'assigned' WHERE id = p_gig_id RETURNING * INTO v_gig;
    END IF;
    RETURN v_gig;
  END IF;

  v_from_bid := EXISTS (
    SELECT 1 FROM public.negotiations n
    WHERE n.gig_id = p_gig_id AND n.helper_id = auth.uid() AND n.status = 'accepted'
  );
  IF v_from_bid THEN
    -- Preis war über ein Gebot vereinbart: Auftrag wieder für andere Helfer öffnen.
    UPDATE public.negotiations SET status = 'withdrawn'
      WHERE gig_id = p_gig_id AND helper_id = auth.uid() AND status = 'accepted';
    UPDATE public.gigs SET status = 'open', assigned_helper_id = NULL WHERE id = p_gig_id RETURNING * INTO v_gig;
  ELSE
    -- Direktbuchung: Der Kunde wollte genau diesen Helfer, der Auftrag wird nicht öffentlich ausgeschrieben.
    UPDATE public.gigs SET status = 'cancelled' WHERE id = p_gig_id RETURNING * INTO v_gig;
    PERFORM public.release_source_listing(v_gig);
  END IF;
  DELETE FROM public.escrow_transactions WHERE gig_id = p_gig_id AND state = 'pending';
  RETURN v_gig;
END; $$;

-- Löschung eines Kontos scheiterte, wenn die Person je einen fremden Auftrag storniert hatte.
ALTER TABLE public.gigs DROP CONSTRAINT IF EXISTS gigs_cancelled_by_fkey;
ALTER TABLE public.gigs ADD CONSTRAINT gigs_cancelled_by_fkey
  FOREIGN KEY (cancelled_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- ------------------------------------------------------------
-- 3. Gebote
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_place_bid(p_gig_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL
    AND NOT public.has_role(auth.uid(), 'helper_youth')  -- Gebote Jugendlicher nur über die Freigabe der Eltern
    AND NOT public.is_restricted(auth.uid(), 'jobs')
    AND (NOT public.verification_required() OR public.is_verified(auth.uid()))
    AND EXISTS (
      SELECT 1 FROM public.gigs g
      WHERE g.id = p_gig_id
        AND g.status IN ('open', 'negotiating')
        AND g.customer_id <> auth.uid()
        AND NOT public.users_blocked(auth.uid(), g.customer_id)
        AND EXISTS (
          SELECT 1 FROM public.user_roles r
          WHERE r.user_id = auth.uid() AND r.role IN ('helper_adult', 'helper_pro')
            AND (coalesce(cardinality(g.allowed_age_groups), 0) = 0 OR r.role::text = ANY (g.allowed_age_groups))
        )
    );
$$;
DROP POLICY IF EXISTS "Helper creates own bid" ON public.negotiations;
CREATE POLICY "Helper creates own bid" ON public.negotiations
  FOR INSERT TO authenticated WITH CHECK (
    auth.uid() = helper_id AND status = 'pending' AND counter_bid_cents IS NULL AND public.can_place_bid(gig_id)
  );
-- Annehmen, Gegengebot und Zurückziehen laufen über den Server (negotiations.functions.ts).
DROP POLICY IF EXISTS "Customer updates negotiations on own gigs" ON public.negotiations;
DROP POLICY IF EXISTS "Helper updates own bid" ON public.negotiations;

-- ------------------------------------------------------------
-- 4. Angebote, Preisvorschläge, Auktionen
-- ------------------------------------------------------------
-- 4a. Einsatzadresse der Käuferseite, bis aus Vorschlag oder Gebot ein Auftrag wird. Nur für sie selbst sichtbar.
CREATE TABLE IF NOT EXISTS public.booking_addresses (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL REFERENCES public.service_listings(id) ON DELETE CASCADE,
  address TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  district TEXT CHECK (district IS NULL OR char_length(district) <= 40),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);
ALTER TABLE public.booking_addresses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Owner reads own booking address" ON public.booking_addresses;
CREATE POLICY "Owner reads own booking address" ON public.booking_addresses
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

ALTER TABLE public.offers ADD COLUMN IF NOT EXISTS counter_amount_cents INTEGER;
DROP TRIGGER IF EXISTS trg_amount_limits ON public.offers;
CREATE TRIGGER trg_amount_limits BEFORE INSERT OR UPDATE OF amount_cents, counter_amount_cents ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.enforce_amount_limits('amount_cents', 'counter_amount_cents');

-- 4b. Darf p_buyer bei p_helper buchen? NULL = ja, sonst ein Fehlercode (Texte dazu in service-listings.functions.ts).
CREATE OR REPLACE FUNCTION public.booking_block_reason(p_buyer UUID, p_helper UUID)
RETURNS TEXT LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_buyer IS NULL THEN RETURN 'not_authenticated'; END IF;
  IF p_buyer = p_helper THEN RETURN 'cannot_purchase_own_listing'; END IF;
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

CREATE OR REPLACE FUNCTION public.assert_can_book(p_buyer UUID, p_helper UUID)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_code TEXT := public.booking_block_reason(p_buyer, p_helper);
BEGIN
  IF v_code IS NOT NULL THEN RAISE EXCEPTION '%', v_code; END IF;
END; $$;

CREATE OR REPLACE FUNCTION public.save_booking_address(p_listing_id UUID, p_address TEXT, p_postal_code TEXT, p_district TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_addr TEXT := btrim(coalesce(p_address, ''));
BEGIN
  IF p_postal_code IS NULL OR p_postal_code !~ '^79(098|100|102|104|106|108|110|111|112|114|115|117)$' THEN
    RAISE EXCEPTION 'Buchungen sind aktuell nur innerhalb von Freiburg im Breisgau möglich (Postleitzahlen 79098 bis 79117).';
  END IF;
  IF char_length(v_addr) > 120 OR v_addr !~ '^[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß .''’-]{2,59} +[0-9]{1,3} ?[A-Za-z]?' THEN
    RAISE EXCEPTION 'Bitte gib die Adresse mit Straße und Hausnummer an, zum Beispiel „Schwarzwaldstraße 12“.';
  END IF;
  IF public.contains_private_contact(v_addr) THEN
    RAISE EXCEPTION 'Bitte keine Telefonnummern, E-Mail-Adressen oder Links in der Adresse.';
  END IF;
  INSERT INTO public.booking_addresses (user_id, listing_id, address, postal_code, district)
  VALUES (auth.uid(), p_listing_id, v_addr, p_postal_code, NULLIF(left(btrim(coalesce(p_district, '')), 40), ''))
  ON CONFLICT (user_id, listing_id) DO UPDATE
    SET address = EXCLUDED.address, postal_code = EXCLUDED.postal_code, district = EXCLUDED.district, updated_at = now();
END; $$;

-- 4c. Ein Auftrag aus einem Angebot: immer an der Adresse der Käuferseite, nie am Ort des Angebots.
CREATE OR REPLACE FUNCTION public.create_listing_gig(
  p_listing public.service_listings, p_buyer UUID, p_price INT, p_scheduled_at TIMESTAMPTZ, p_minutes INT, p_message TEXT
) RETURNS public.gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_addr public.booking_addresses%ROWTYPE;
  v_gig public.gigs%ROWTYPE;
  v_description TEXT := coalesce(p_listing.description, '');
BEGIN
  SELECT * INTO v_addr FROM public.booking_addresses WHERE user_id = p_buyer AND listing_id = p_listing.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'address_missing'; END IF;
  IF btrim(coalesce(p_message, '')) <> '' THEN
    v_description := v_description || E'\n\n---\nNachricht des Kunden:\n' || btrim(p_message);
  END IF;
  INSERT INTO public.gigs (
    customer_id, title, description, service_type, budget_cents, address, postal_code, district, scheduled_at,
    duration_minutes, status, assigned_helper_id, allowed_age_groups, source_listing_id
  ) VALUES (
    p_buyer, p_listing.title, NULLIF(v_description, ''), p_listing.service_type, p_price, v_addr.address,
    v_addr.postal_code, v_addr.district, p_scheduled_at, p_minutes, 'pending_helper', p_listing.helper_id,
    ARRAY['helper_youth', 'helper_adult', 'helper_pro'], p_listing.id
  ) RETURNING * INTO v_gig;
  -- Gebühren vorerst 0 (siehe platform-fees.ts)
  INSERT INTO public.escrow_transactions (gig_id, customer_id, helper_id, bid_cents, customer_fee_cents, helper_fee_cents, state)
  VALUES (v_gig.id, p_buyer, p_listing.helper_id, p_price, 0, 0, 'pending');
  DELETE FROM public.booking_addresses WHERE user_id = p_buyer AND listing_id = p_listing.id;
  RETURN v_gig;
END; $$;

-- Angebot verkauft: übrige Vorschläge ablehnen, gespeicherte Adressen löschen.
CREATE OR REPLACE FUNCTION public.close_listing_as_sold(p_listing_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.offers SET status = 'rejected', updated_at = now()
    WHERE listing_id = p_listing_id AND status IN ('pending', 'countered');
  UPDATE public.service_listings SET status = 'sold' WHERE id = p_listing_id;
  DELETE FROM public.booking_addresses WHERE listing_id = p_listing_id;
END; $$;

-- 4d. Buchen
DROP FUNCTION IF EXISTS public.purchase_with_schedule(UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT);
CREATE OR REPLACE FUNCTION public.purchase_with_schedule(
  p_listing_id UUID, p_scheduled_at TIMESTAMPTZ, p_scheduled_end TIMESTAMPTZ, p_message TEXT,
  p_address TEXT, p_postal_code TEXT, p_district TEXT DEFAULT NULL
) RETURNS public.gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

  PERFORM public.save_booking_address(p_listing_id, p_address, p_postal_code, p_district);
  -- Das Angebot bleibt buchbar: Doppelbuchungen verhindert die Terminprüfung oben.
  RETURN public.create_listing_gig(v_listing, auth.uid(), v_listing.price_cents, p_scheduled_at, v_minutes, p_message);
END; $$;

DROP FUNCTION IF EXISTS public.purchase_service_listing(UUID, BOOLEAN);
CREATE OR REPLACE FUNCTION public.purchase_service_listing(
  p_listing_id UUID, p_buy_now BOOLEAN, p_address TEXT, p_postal_code TEXT, p_district TEXT DEFAULT NULL
) RETURNS public.gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
    v_price := v_listing.buy_now_price_cents;
  ELSE
    IF v_listing.listing_type = 'auction' THEN RAISE EXCEPTION 'auctions_require_bid_or_buy_now'; END IF;
    v_price := v_listing.price_cents;
  END IF;
  IF v_price IS NULL THEN RAISE EXCEPTION 'listing_has_no_price'; END IF;
  PERFORM public.assert_can_book(auth.uid(), v_listing.helper_id);
  PERFORM public.save_booking_address(p_listing_id, p_address, p_postal_code, p_district);
  v_gig := public.create_listing_gig(v_listing, auth.uid(), v_price, NULL, 60, NULL);
  PERFORM public.close_listing_as_sold(p_listing_id);
  RETURN v_gig;
END; $$;

-- 4e. Auktion
DROP FUNCTION IF EXISTS public.place_auction_bid(UUID, INTEGER);
CREATE OR REPLACE FUNCTION public.place_auction_bid(
  p_listing_id UUID, p_amount_cents INTEGER, p_address TEXT, p_postal_code TEXT, p_district TEXT DEFAULT NULL
) RETURNS public.auction_bids LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_listing public.service_listings%ROWTYPE;
  v_min_bid INT;
  v_bid public.auction_bids%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_listing FROM public.service_listings WHERE id = p_listing_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'listing_not_found'; END IF;
  IF v_listing.listing_type <> 'auction' THEN RAISE EXCEPTION 'not_an_auction'; END IF;
  IF v_listing.status <> 'active' THEN RAISE EXCEPTION 'auction_not_active'; END IF;
  IF v_listing.auction_end_time IS NOT NULL AND v_listing.auction_end_time <= now() THEN RAISE EXCEPTION 'auction_ended'; END IF;
  IF v_listing.helper_id = auth.uid() THEN RAISE EXCEPTION 'cannot_bid_own_listing'; END IF;
  PERFORM public.assert_can_book(auth.uid(), v_listing.helper_id);

  v_min_bid := COALESCE(v_listing.current_price_cents, v_listing.start_price_cents, 0) + COALESCE(v_listing.min_bid_increment_cents, 50);
  IF p_amount_cents IS NULL OR p_amount_cents < v_min_bid THEN RAISE EXCEPTION 'bid_too_low:%', v_min_bid; END IF;
  IF p_amount_cents > public.max_gig_budget() THEN RAISE EXCEPTION 'amount_too_high'; END IF;

  PERFORM public.save_booking_address(p_listing_id, p_address, p_postal_code, p_district);
  INSERT INTO public.auction_bids (listing_id, bidder_id, amount_cents)
  VALUES (p_listing_id, auth.uid(), p_amount_cents) RETURNING * INTO v_bid;
  UPDATE public.service_listings SET current_price_cents = p_amount_cents WHERE id = p_listing_id;
  RETURN v_bid;
END; $$;

-- Gewinner ist das höchste Gebot einer Person, mit der die Buchung auch möglich ist. Ein gesperrtes Konto an der
-- Spitze blockierte die Auktion sonst für immer.
CREATE OR REPLACE FUNCTION public.end_auction_listing(p_listing_id UUID)
RETURNS TABLE(ended BOOLEAN, winner_id UUID, winning_bid_cents INTEGER, reserve_not_met BOOLEAN, gig_id UUID)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_listing public.service_listings%ROWTYPE;
  v_bid RECORD;
  v_gig public.gigs%ROWTYPE;
  v_below_reserve BOOLEAN := false;
BEGIN
  IF auth.uid() IS NULL AND current_setting('role', true) IN ('anon', 'authenticated') THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_listing FROM public.service_listings l WHERE l.id = p_listing_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'listing_not_found'; END IF;
  IF v_listing.listing_type <> 'auction' THEN RAISE EXCEPTION 'not_an_auction'; END IF;
  IF v_listing.status <> 'active' THEN
    RETURN QUERY SELECT false, NULL::UUID, NULL::INT, false, NULL::UUID;
    RETURN;
  END IF;
  IF v_listing.auction_end_time IS NULL OR v_listing.auction_end_time > now() THEN RAISE EXCEPTION 'auction_not_ended_yet'; END IF;

  FOR v_bid IN
    SELECT b.bidder_id, max(b.amount_cents) AS amount, min(b.created_at) AS first_at
    FROM public.auction_bids b WHERE b.listing_id = p_listing_id
    GROUP BY b.bidder_id ORDER BY 2 DESC, 3 ASC
  LOOP
    IF v_listing.reserve_price_cents IS NOT NULL AND v_bid.amount < v_listing.reserve_price_cents THEN
      v_below_reserve := true;
      EXIT;
    END IF;
    CONTINUE WHEN public.booking_block_reason(v_bid.bidder_id, v_listing.helper_id) IS NOT NULL;
    BEGIN
      v_gig := public.create_listing_gig(v_listing, v_bid.bidder_id, v_bid.amount, NULL, 60, NULL);
    EXCEPTION WHEN OTHERS THEN
      CONTINUE;
    END;
    PERFORM public.close_listing_as_sold(p_listing_id);
    RETURN QUERY SELECT true, v_bid.bidder_id, v_bid.amount, false, v_gig.id;
    RETURN;
  END LOOP;

  UPDATE public.service_listings SET status = 'expired' WHERE id = p_listing_id;
  DELETE FROM public.booking_addresses a WHERE a.listing_id = p_listing_id;
  RETURN QUERY SELECT true, NULL::UUID, NULL::INT, v_below_reserve, NULL::UUID;
END; $$;

-- 4f. Preisvorschläge: nur noch über Funktionen, jede Seite nur mit ihren eigenen Schritten.
DROP POLICY IF EXISTS "Customers create their own offers" ON public.offers;
DROP POLICY IF EXISTS "Offerers update their own offers" ON public.offers;
DROP POLICY IF EXISTS "Sellers update offers on their listings" ON public.offers;

CREATE OR REPLACE FUNCTION public.make_service_offer(
  p_listing_id UUID, p_amount_cents INTEGER, p_message TEXT, p_address TEXT, p_postal_code TEXT, p_district TEXT DEFAULT NULL
) RETURNS public.offers LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_listing public.service_listings%ROWTYPE;
  v_offer public.offers%ROWTYPE;
  v_message TEXT := NULLIF(left(btrim(coalesce(p_message, '')), 1000), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_listing FROM public.service_listings WHERE id = p_listing_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'listing_not_found'; END IF;
  IF v_listing.status <> 'active' THEN RAISE EXCEPTION 'listing_not_active'; END IF;
  IF v_listing.listing_type = 'auction' THEN RAISE EXCEPTION 'auctions_require_bid_or_buy_now'; END IF;
  IF p_amount_cents IS NULL THEN RAISE EXCEPTION 'amount_missing'; END IF;
  PERFORM public.assert_can_book(auth.uid(), v_listing.helper_id);
  IF public.contains_private_contact(coalesce(v_message, '')) THEN
    RAISE EXCEPTION 'Bitte keine Telefonnummern, E-Mail-Adressen oder Links in der Nachricht. Kontakt läuft über den Chat in GreenMatch.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.offers WHERE listing_id = p_listing_id AND offerer_id = auth.uid() AND status IN ('pending', 'countered')) THEN
    RAISE EXCEPTION 'offer_already_open';
  END IF;
  PERFORM public.save_booking_address(p_listing_id, p_address, p_postal_code, p_district);
  INSERT INTO public.offers (listing_id, offerer_id, amount_cents, message)
  VALUES (p_listing_id, auth.uid(), p_amount_cents, v_message) RETURNING * INTO v_offer;
  RETURN v_offer;
END; $$;

CREATE OR REPLACE FUNCTION public.counter_service_offer(p_offer_id UUID, p_amount_cents INTEGER)
RETURNS public.offers LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_offer public.offers%ROWTYPE;
  v_listing public.service_listings%ROWTYPE;
BEGIN
  SELECT * INTO v_offer FROM public.offers WHERE id = p_offer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'offer_not_found'; END IF;
  SELECT * INTO v_listing FROM public.service_listings WHERE id = v_offer.listing_id;
  IF auth.uid() IS NULL OR v_listing.helper_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF v_offer.status <> 'pending' THEN RAISE EXCEPTION 'offer_not_pending'; END IF;
  IF v_listing.status <> 'active' THEN RAISE EXCEPTION 'listing_not_active'; END IF;
  IF p_amount_cents IS NULL THEN RAISE EXCEPTION 'amount_missing'; END IF;
  UPDATE public.offers SET counter_amount_cents = p_amount_cents, status = 'countered', updated_at = now()
    WHERE id = p_offer_id RETURNING * INTO v_offer;
  RETURN v_offer;
END; $$;

-- Verkäufer nimmt den Vorschlag an, Käufer das Gegenangebot. Immer zu dem Betrag, den die Gegenseite genannt hat.
CREATE OR REPLACE FUNCTION public.accept_service_offer(p_offer_id UUID)
RETURNS public.gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_offer public.offers%ROWTYPE;
  v_listing public.service_listings%ROWTYPE;
  v_gig public.gigs%ROWTYPE;
BEGIN
  SELECT * INTO v_offer FROM public.offers WHERE id = p_offer_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'offer_not_found'; END IF;
  -- gleiche Reihenfolge der Sperren wie beim Kauf: erst Angebot, dann Vorschlag
  SELECT * INTO v_listing FROM public.service_listings WHERE id = v_offer.listing_id FOR UPDATE;
  SELECT * INTO v_offer FROM public.offers WHERE id = p_offer_id FOR UPDATE;
  IF auth.uid() IS NULL OR auth.uid() NOT IN (v_listing.helper_id, v_offer.offerer_id) THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF (auth.uid() = v_listing.helper_id AND v_offer.status <> 'pending')
     OR (auth.uid() = v_offer.offerer_id AND v_offer.status <> 'countered') THEN
    RAISE EXCEPTION 'offer_not_pending';
  END IF;
  IF v_listing.status <> 'active' THEN RAISE EXCEPTION 'listing_not_active'; END IF;
  PERFORM public.assert_can_book(v_offer.offerer_id, v_listing.helper_id);

  v_gig := public.create_listing_gig(
    v_listing, v_offer.offerer_id,
    CASE WHEN v_offer.status = 'countered' THEN coalesce(v_offer.counter_amount_cents, v_offer.amount_cents) ELSE v_offer.amount_cents END,
    NULL, 60, NULL);
  UPDATE public.offers SET status = 'accepted', updated_at = now() WHERE id = p_offer_id;
  PERFORM public.close_listing_as_sold(v_listing.id);
  RETURN v_gig;
END; $$;

-- Verkäufer lehnt ab, Käufer zieht zurück.
CREATE OR REPLACE FUNCTION public.close_service_offer(p_offer_id UUID)
RETURNS public.offers LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_offer public.offers%ROWTYPE;
  v_seller UUID;
BEGIN
  SELECT * INTO v_offer FROM public.offers WHERE id = p_offer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'offer_not_found'; END IF;
  SELECT helper_id INTO v_seller FROM public.service_listings WHERE id = v_offer.listing_id;
  IF auth.uid() IS NULL OR auth.uid() NOT IN (v_seller, v_offer.offerer_id) THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF v_offer.status NOT IN ('pending', 'countered') THEN RAISE EXCEPTION 'offer_not_pending'; END IF;
  UPDATE public.offers SET status = CASE WHEN auth.uid() = v_seller THEN 'rejected' ELSE 'withdrawn' END, updated_at = now()
    WHERE id = p_offer_id RETURNING * INTO v_offer;
  DELETE FROM public.booking_addresses WHERE user_id = v_offer.offerer_id AND listing_id = v_offer.listing_id;
  RETURN v_offer;
END; $$;

-- 4g. Eigene Angebote schreiben
CREATE OR REPLACE FUNCTION public.can_publish_listing()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_helper(auth.uid())
    AND NOT public.is_restricted(auth.uid(), 'jobs')
    AND (NOT public.verification_required() OR public.is_verified(auth.uid()));
$$;

CREATE OR REPLACE FUNCTION public.enforce_listing_content()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_text TEXT := concat_ws(' ', NEW.title, NEW.description, NEW.location);
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND v_text = concat_ws(' ', OLD.title, OLD.description, OLD.location) THEN RETURN NEW; END IF;
  IF public.contains_private_contact(v_text) THEN
    RAISE EXCEPTION 'Bitte keine Telefonnummern, E-Mail-Adressen oder Links im Angebot. Kontakt läuft über den Chat in GreenMatch.';
  END IF;
  IF public.contains_street_address(v_text) THEN
    RAISE EXCEPTION 'Bitte keine genaue Adresse im Angebot, ein Stadtteil oder „Freiburg und Umgebung“ reicht. Gearbeitet wird bei der Kundin oder dem Kunden.';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_enforce_listing_content ON public.service_listings;
CREATE TRIGGER trg_enforce_listing_content BEFORE INSERT OR UPDATE ON public.service_listings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_listing_content();

-- Läuft mit den Rechten des Aufrufers: Nur direkte Schreibzugriffe werden geprüft, nicht die Funktionen oben.
CREATE OR REPLACE FUNCTION public.guard_direct_listing_write()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_has_bids BOOLEAN;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF NEW.status NOT IN ('draft', 'active', 'cancelled') THEN
    RAISE EXCEPTION 'Dieser Status wird automatisch gesetzt.';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.current_price_cents := CASE WHEN NEW.listing_type = 'auction' THEN NEW.start_price_cents END;
  ELSE
    IF OLD.status = 'sold' THEN RAISE EXCEPTION 'Ein gebuchtes Angebot kann nicht mehr geändert werden.'; END IF;
    v_has_bids := EXISTS (SELECT 1 FROM public.auction_bids b WHERE b.listing_id = OLD.id);
    IF v_has_bids AND (to_jsonb(NEW) - 'photos' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'photos' - 'updated_at') THEN
      RAISE EXCEPTION 'Eine Auktion mit Geboten kann nicht mehr geändert werden.';
    END IF;
    IF NEW.listing_type = 'auction' AND NOT v_has_bids THEN NEW.current_price_cents := NEW.start_price_cents; END IF;
  END IF;
  IF NEW.status = 'active' AND NEW.listing_type = 'auction'
     AND (TG_OP = 'INSERT' OR OLD.status <> 'active' OR OLD.auction_end_time IS DISTINCT FROM NEW.auction_end_time)
     AND (NEW.auction_end_time IS NULL OR NEW.auction_end_time <= now()) THEN
    RAISE EXCEPTION 'Das Ende der Auktion muss in der Zukunft liegen.';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_aa_guard_direct_listing_write ON public.service_listings;
CREATE TRIGGER trg_aa_guard_direct_listing_write BEFORE INSERT OR UPDATE ON public.service_listings
  FOR EACH ROW EXECUTE FUNCTION public.guard_direct_listing_write();

-- ------------------------------------------------------------
-- 5. Bewertungen, Zahlungen, Rechnungen
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Participants insert escrow" ON public.escrow_transactions;
DROP POLICY IF EXISTS "Participants update escrow" ON public.escrow_transactions;
DROP POLICY IF EXISTS "Admins update escrow" ON public.escrow_transactions;
DROP POLICY IF EXISTS "Participants insert invoice" ON public.invoices;
DROP POLICY IF EXISTS "Helper writes own earnings" ON public.earnings_tracker;

-- Vorher stand hier "g.customer_id = g.customer_id" (immer wahr): Man konnte beliebige Personen bewerten.
DROP POLICY IF EXISTS "Helper reviews own completed gig's customer" ON public.reviews;
CREATE POLICY "Helper reviews own completed gig's customer" ON public.reviews
  FOR INSERT TO authenticated WITH CHECK (
    auth.uid() = helper_id AND direction = 'helper_to_customer'
    AND EXISTS (
      SELECT 1 FROM public.gigs g
      WHERE g.id = reviews.gig_id AND g.assigned_helper_id = auth.uid()
        AND g.customer_id = reviews.customer_id AND g.status = 'completed'
    )
  );
DROP POLICY IF EXISTS "Author can update own review" ON public.reviews;
CREATE POLICY "Author can update own review" ON public.reviews
  FOR UPDATE TO authenticated
  USING ((direction = 'customer_to_helper' AND auth.uid() = customer_id) OR (direction = 'helper_to_customer' AND auth.uid() = helper_id))
  WITH CHECK ((direction = 'customer_to_helper' AND auth.uid() = customer_id) OR (direction = 'helper_to_customer' AND auth.uid() = helper_id));

CREATE OR REPLACE FUNCTION public.enforce_review_content()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF public.contains_private_contact(coalesce(NEW.comment, '')) OR public.contains_street_address(NEW.comment) THEN
    RAISE EXCEPTION 'Bitte keine Kontaktdaten und keine Adresse in die Bewertung schreiben.';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_enforce_review_content ON public.reviews;
CREATE TRIGGER trg_enforce_review_content BEFORE INSERT OR UPDATE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.enforce_review_content();

-- ------------------------------------------------------------
-- 6. Schutz von Jugendlichen: Sichtbarkeit und Chat
-- ------------------------------------------------------------
-- Erwachsene sieht jeder Angemeldete. Jugendliche sehen nur: sie selbst, das Team, ihre Eltern, geprüfte
-- Auftraggeber ohne Sperre und offene schwere Meldung und wer schon einen Auftrag, ein Gebot oder Chat mit ihnen hat.
CREATE OR REPLACE FUNCTION public.can_view_person(p_target UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    auth.uid() = p_target
    OR NOT public.has_role(p_target, 'helper_youth')
    OR public.has_role(auth.uid(), 'admin')
    OR (public.has_role(auth.uid(), 'customer') AND public.is_verified(auth.uid())
        AND NOT public.is_restricted(auth.uid(), 'jobs') AND NOT public.has_open_severe_report(auth.uid()))
    OR EXISTS (SELECT 1 FROM public.guardian_links l WHERE l.child_id = p_target AND l.guardian_user_id = auth.uid() AND l.status = 'active')
    -- gesperrte Konten verlieren den Einblick auch dann, wenn es früher einen Kontakt gab
    OR (NOT public.is_restricted(auth.uid(), 'jobs') AND (
      EXISTS (SELECT 1 FROM public.gigs g WHERE g.customer_id = auth.uid() AND g.assigned_helper_id = p_target)
      OR EXISTS (SELECT 1 FROM public.negotiations n JOIN public.gigs g ON g.id = n.gig_id
                 WHERE n.helper_id = p_target AND g.customer_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.conversations c
                 WHERE c.participant_a = least(auth.uid(), p_target) AND c.participant_b = greatest(auth.uid(), p_target))
    ))
  );
$$;

DROP POLICY IF EXISTS "Any authenticated user can view profiles" ON public.profiles;
DROP POLICY IF EXISTS "People see permitted profiles" ON public.profiles;
CREATE POLICY "People see permitted profiles" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id OR public.can_view_person(id));
DROP POLICY IF EXISTS "Any authenticated user can view all roles" ON public.user_roles;
DROP POLICY IF EXISTS "People see permitted roles" ON public.user_roles;
CREATE POLICY "People see permitted roles" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.can_view_person(user_id));
DROP POLICY IF EXISTS "Any authenticated user can view reviews" ON public.reviews;
DROP POLICY IF EXISTS "People see permitted reviews" ON public.reviews;
CREATE POLICY "People see permitted reviews" ON public.reviews
  FOR SELECT TO authenticated USING (auth.uid() IN (customer_id, helper_id) OR public.can_view_person(helper_id));

DROP POLICY IF EXISTS "Anyone can view active listings, owners see all their own" ON public.service_listings;
DROP POLICY IF EXISTS "People see permitted active listings and own" ON public.service_listings;
CREATE POLICY "People see permitted active listings and own" ON public.service_listings
  FOR SELECT TO authenticated USING (helper_id = auth.uid() OR (status = 'active' AND public.can_view_person(helper_id)));
DROP POLICY IF EXISTS "Helpers create their own listings" ON public.service_listings;
CREATE POLICY "Helpers create their own listings" ON public.service_listings
  FOR INSERT TO authenticated WITH CHECK (
    helper_id = auth.uid() AND public.is_helper(auth.uid()) AND (status <> 'active' OR public.can_publish_listing()));
DROP POLICY IF EXISTS "Helpers update their own listings" ON public.service_listings;
CREATE POLICY "Helpers update their own listings" ON public.service_listings
  FOR UPDATE TO authenticated USING (helper_id = auth.uid())
  WITH CHECK (helper_id = auth.uid() AND (status <> 'active' OR public.can_publish_listing()));
DROP POLICY IF EXISTS "Helpers delete their own listings" ON public.service_listings;
CREATE POLICY "Helpers delete their own listings" ON public.service_listings
  FOR DELETE TO authenticated USING (
    helper_id = auth.uid() AND status <> 'sold'
    AND NOT EXISTS (SELECT 1 FROM public.auction_bids b WHERE b.listing_id = service_listings.id));

-- Chat mit Jugendlichen nur, wenn es einen gemeinsamen Auftrag gibt (oder gerade gab) oder ihr freigegebenes Gebot läuft.
CREATE OR REPLACE FUNCTION public.minor_contact_allowed(p_a UUID, p_b UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NOT (public.has_role(p_a, 'helper_youth') OR public.has_role(p_b, 'helper_youth'))
    OR public.has_role(p_a, 'admin') OR public.has_role(p_b, 'admin')
    OR EXISTS (
      SELECT 1 FROM public.gigs g
      WHERE ((g.customer_id = p_a AND g.assigned_helper_id = p_b) OR (g.customer_id = p_b AND g.assigned_helper_id = p_a))
        AND (g.status IN ('pending_helper', 'assigned', 'in_progress')
             OR (g.status = 'completed' AND g.updated_at > now() - interval '30 days'))
    )
    OR EXISTS (
      SELECT 1 FROM public.negotiations n JOIN public.gigs g ON g.id = n.gig_id
      WHERE ((g.customer_id = p_a AND n.helper_id = p_b) OR (g.customer_id = p_b AND n.helper_id = p_a))
        AND n.status IN ('pending', 'countered', 'accepted') AND g.status IN ('open', 'negotiating', 'pending_helper')
    );
$$;

CREATE OR REPLACE FUNCTION public.enforce_minor_chat_relation()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_a UUID;
  v_b UUID;
  v_body TEXT;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'conversations' THEN
    v_a := NEW.participant_a; v_b := NEW.participant_b;
  ELSE
    SELECT participant_a, participant_b INTO v_a, v_b FROM public.conversations WHERE id = NEW.conversation_id;
    v_body := NEW.body;
  END IF;
  IF NOT public.minor_contact_allowed(v_a, v_b) THEN
    RAISE EXCEPTION 'Zum Schutz von Jugendlichen ist der Chat nur bei einem gemeinsamen Auftrag möglich.';
  END IF;
  IF v_body IS NOT NULL
     AND (public.has_role(v_a, 'helper_youth') OR public.has_role(v_b, 'helper_youth'))
     AND (public.contains_street_address(v_body) OR v_body ~ '(^|\D)79\d{3}(\D|$)')
     AND NOT EXISTS (
       SELECT 1 FROM public.gigs g
       WHERE ((g.customer_id = v_a AND g.assigned_helper_id = v_b) OR (g.customer_id = v_b AND g.assigned_helper_id = v_a))
         AND g.status IN ('assigned', 'in_progress')
     ) THEN
    RAISE EXCEPTION 'Bitte nenne hier noch keine genaue Adresse. Sie wird nach der Annahme des Auftrags automatisch angezeigt.';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_enforce_minor_chat_relation ON public.conversations;
CREATE TRIGGER trg_enforce_minor_chat_relation BEFORE INSERT ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_minor_chat_relation();
DROP TRIGGER IF EXISTS trg_enforce_minor_chat_relation ON public.messages;
CREATE TRIGGER trg_enforce_minor_chat_relation BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_minor_chat_relation();

-- Profil löschen und neu anlegen hob eine Sperre auf. Profile entstehen nur noch bei der Registrierung.
DROP POLICY IF EXISTS "Users can delete own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins delete any profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins update any profile" ON public.profiles;

-- ------------------------------------------------------------
-- 7. Meldungen und Nachweise
-- ------------------------------------------------------------
ALTER TABLE public.user_reports ADD COLUMN IF NOT EXISTS automatic_hold BOOLEAN;
UPDATE public.user_reports SET automatic_hold = (severity = 'severe') WHERE automatic_hold IS NULL;
ALTER TABLE public.user_reports ALTER COLUMN automatic_hold SET DEFAULT false;
ALTER TABLE public.user_reports ALTER COLUMN automatic_hold SET NOT NULL;
COMMENT ON COLUMN public.user_reports.automatic_hold IS
  'Schwere Meldung einer beteiligten Person: stoppt Kontakte und Aufträge mit Jugendlichen bis zur Prüfung.';

-- Löscht die meldende Person ihr Konto, bleibt die Meldung bestehen.
ALTER TABLE public.user_reports ALTER COLUMN reporter_id DROP NOT NULL;
ALTER TABLE public.user_reports DROP CONSTRAINT IF EXISTS user_reports_reporter_id_fkey;
ALTER TABLE public.user_reports ADD CONSTRAINT user_reports_reporter_id_fkey
  FOREIGN KEY (reporter_id) REFERENCES auth.users(id) ON DELETE SET NULL;

-- Hatten beide wirklich miteinander zu tun? Bewusst so eng, dass man sich die Beziehung nicht allein herstellen kann.
CREATE OR REPLACE FUNCTION public.has_real_contact(p_reporter UUID, p_reported UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
      SELECT 1 FROM public.gigs g
      WHERE (g.assigned_helper_id = p_reporter AND g.customer_id = p_reported)
         OR (g.customer_id = p_reporter AND g.assigned_helper_id = p_reported
             AND (g.status IN ('assigned', 'in_progress', 'completed') OR (g.status = 'cancelled' AND g.cancelled_by = p_reported)))
    )
    OR EXISTS (
      SELECT 1 FROM public.negotiations n JOIN public.gigs g ON g.id = n.gig_id
      WHERE (n.helper_id = p_reported AND g.customer_id = p_reporter)
         OR (n.helper_id = p_reporter AND g.customer_id = p_reported AND n.status IN ('countered', 'accepted'))
    )
    OR EXISTS (
      SELECT 1 FROM public.conversations c JOIN public.messages m ON m.conversation_id = c.id
      WHERE c.participant_a = least(p_reporter, p_reported) AND c.participant_b = greatest(p_reporter, p_reported)
        AND m.sender_id = p_reported
    );
$$;

CREATE OR REPLACE FUNCTION public.classify_user_report()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_recent INT;
BEGIN
  -- Automatische Meldungen der Datenbank und Einträge des Servers behalten ihren Schweregrad.
  IF auth.uid() IS NULL OR NEW.reporter_id IS DISTINCT FROM auth.uid() THEN
    NEW.automatic_hold := NEW.severity = 'severe';
    RETURN NEW;
  END IF;
  SELECT count(*) INTO v_recent FROM public.user_reports
    WHERE reporter_id = auth.uid() AND created_at > now() - interval '24 hours';
  IF v_recent >= 10 THEN
    RAISE EXCEPTION 'Du hast heute schon sehr viele Meldungen abgeschickt. Bitte wende dich direkt an das GreenMatch-Team. Bei Gefahr: Notruf 112.';
  END IF;
  -- dieselbe Liste wie SEVERE_REPORT_REASONS in src/lib/safety.functions.ts
  NEW.severity := CASE WHEN NEW.reason IN ('sexualized_contact', 'pressure_or_threat', 'dangerous_activity', 'forbidden_activity', 'other_safety_risk')
                       THEN 'severe' ELSE 'normal' END;
  NEW.automatic_hold := NEW.severity = 'severe' AND public.is_verified(auth.uid()) AND (
    public.has_real_contact(auth.uid(), NEW.reported_user_id)
    OR EXISTS (
      SELECT 1 FROM public.guardian_links l
      WHERE l.guardian_user_id = auth.uid() AND l.status = 'active'
        AND (public.has_real_contact(l.child_id, NEW.reported_user_id) OR public.has_real_contact(NEW.reported_user_id, l.child_id))
    )
  );
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_classify_user_report ON public.user_reports;
CREATE TRIGGER trg_classify_user_report BEFORE INSERT ON public.user_reports
  FOR EACH ROW EXECUTE FUNCTION public.classify_user_report();

CREATE OR REPLACE FUNCTION public.has_open_severe_report(_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_reports r
    WHERE r.reported_user_id = _user_id
      AND r.severity = 'severe' AND r.automatic_hold
      AND r.status IN ('open', 'escalated')
      AND (r.reporter_id IS NULL OR public.is_verified(r.reporter_id))
  );
$$;

CREATE OR REPLACE FUNCTION public.archive_safety_evidence()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'user_reports' THEN
    INSERT INTO public.legal_evidence_archive (subject_user_id, related_user_id, gig_id, kind, declared_at, details)
    VALUES (OLD.reported_user_id, OLD.reporter_id, OLD.gig_id, 'user_report', OLD.created_at, jsonb_strip_nulls(jsonb_build_object(
      'reason', OLD.reason, 'severity', OLD.severity, 'status', OLD.status, 'details', OLD.details, 'resolutionNote', OLD.resolution_note)));
  ELSIF TG_TABLE_NAME = 'account_restrictions' THEN
    INSERT INTO public.legal_evidence_archive (subject_user_id, kind, declared_at, details)
    VALUES (OLD.user_id, 'account_restriction', OLD.created_at, jsonb_strip_nulls(jsonb_build_object(
      'restriction', OLD.kind, 'reason', OLD.reason, 'source', OLD.source, 'liftedAt', OLD.lifted_at)));
  ELSE
    INSERT INTO public.legal_evidence_archive (subject_user_id, kind, declared_at) VALUES (OLD.user_id, 'contact_attempt', OLD.created_at);
  END IF;
  RETURN OLD;
END; $$;
DROP TRIGGER IF EXISTS trg_archive_user_reports ON public.user_reports;
CREATE TRIGGER trg_archive_user_reports AFTER DELETE ON public.user_reports
  FOR EACH ROW EXECUTE FUNCTION public.archive_safety_evidence();
DROP TRIGGER IF EXISTS trg_archive_account_restrictions ON public.account_restrictions;
CREATE TRIGGER trg_archive_account_restrictions AFTER DELETE ON public.account_restrictions
  FOR EACH ROW EXECUTE FUNCTION public.archive_safety_evidence();
DROP TRIGGER IF EXISTS trg_archive_contact_attempts ON public.contact_attempts;
CREATE TRIGGER trg_archive_contact_attempts AFTER DELETE ON public.contact_attempts
  FOR EACH ROW EXECUTE FUNCTION public.archive_safety_evidence();

-- ------------------------------------------------------------
-- 8. Rechte: alles entziehen, dann einzeln vergeben
-- (service_role = Server der App behält alles)
-- ------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
-- REVOKE auf die Tabelle entfernt auch frühere Spaltenrechte. Neue Tabellen sind ab jetzt zunächst zu.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- Nur lesen (welche Zeilen, entscheidet jeweils die Policy)
GRANT SELECT ON
  public.account_deletion_log, public.account_restrictions, public.admin_audit_log, public.admin_settings, public.auction_bids,
  public.booking_addresses, public.conversation_reads, public.conversations, public.earnings_tracker, public.escrow_transactions,
  public.favorites, public.gig_locations, public.gig_safety_confirmations, public.gigs, public.guardian_links,
  public.guardian_standing_approvals, public.helper_recurring_blocks, public.invoices, public.job_consents, public.messages,
  public.negotiations, public.notifications, public.offers, public.profile_private, public.reviews, public.service_listings,
  public.user_blocks, public.user_consents, public.user_report_events, public.user_reports, public.user_roles,
  public.verification_requests, public.verification_results, public.youth_offer_approvals
TO authenticated;
-- Profile ohne PLZ, USt-Nummer, Einstellungen, Sperr- und Prüfvermerke. Das eigene Profil liest die App über den Server.
GRANT SELECT (id, display_name, city, language, trust_score, business_name, verified_at, available_today, bio, created_at,
  updated_at, hourly_rate_cents, categories, profile_image_url, vacation_mode, vacation_return_date) ON public.profiles TO authenticated;

GRANT UPDATE (display_name, city, postal_code, language, business_name, ust_id, available_today, bio, hourly_rate_cents,
  categories, profile_image_url, vacation_mode, vacation_return_date, notification_prefs) ON public.profiles TO authenticated;
GRANT UPDATE ON public.admin_settings TO authenticated;
GRANT INSERT, UPDATE ON public.conversation_reads, public.profile_private TO authenticated;
GRANT INSERT (participant_a, participant_b, gig_id, listing_id, subject) ON public.conversations TO authenticated;
GRANT INSERT (conversation_id, sender_id, body) ON public.messages TO authenticated;
GRANT INSERT, DELETE ON public.favorites, public.user_blocks TO authenticated;
GRANT INSERT ON public.gig_safety_confirmations, public.user_consents TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.helper_recurring_blocks TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;
GRANT INSERT (customer_id, title, description, service_type, budget_cents, address, postal_code, district, scheduled_at,
  duration_minutes, allowed_age_groups, status, assigned_helper_id, source_listing_id) ON public.gigs TO authenticated;
GRANT INSERT (gig_id, helper_id, bid_cents, message, status) ON public.negotiations TO authenticated;
GRANT INSERT (gig_id, customer_id, helper_id, rating, comment, direction), UPDATE (rating, comment) ON public.reviews TO authenticated;
GRANT INSERT (id, helper_id, title, description, service_type, listing_type, price_cents, start_price_cents, current_price_cents,
  reserve_price_cents, buy_now_price_cents, auction_end_time, min_bid_increment_cents, location, postal_code, photos, status),
  UPDATE (title, description, service_type, price_cents, start_price_cents, reserve_price_cents, buy_now_price_cents,
  auction_end_time, min_bid_increment_cents, location, postal_code, photos, status), DELETE ON public.service_listings TO authenticated;
GRANT INSERT (reporter_id, reported_user_id, gig_id, context_child_id, reason, details, severity, message_id, attachments)
  ON public.user_reports TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

DO $$
DECLARE f RECORD;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.sig);
  END LOOP;
END $$;

GRANT EXECUTE ON FUNCTION public.get_public_settings() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION
  -- in Policies und Triggern gebraucht
  public.has_role(UUID, public.app_role), public.is_helper(UUID), public.can_view_gig_location(UUID), public.can_view_person(UUID),
  public.can_place_bid(UUID), public.can_publish_listing(), public.has_own_bid(UUID), public.strip_unsafe_chars(TEXT, INTEGER),
  -- Aktionen der App
  public.accept_service_offer(UUID), public.cancel_gig(UUID, TEXT), public.close_service_offer(UUID),
  public.complete_gig_and_release(UUID), public.counter_service_offer(UUID, INTEGER), public.end_auction_listing(UUID),
  public.log_admin_action(TEXT, TEXT, UUID, JSONB), public.make_service_offer(UUID, INTEGER, TEXT, TEXT, TEXT, TEXT),
  public.place_auction_bid(UUID, INTEGER, TEXT, TEXT, TEXT), public.propose_gig_date(UUID, TIMESTAMPTZ),
  public.purchase_service_listing(UUID, BOOLEAN, TEXT, TEXT, TEXT),
  public.purchase_with_schedule(UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT), public.respond_to_booking(UUID, BOOLEAN)
TO authenticated;
