-- ============================================================
-- Zweiter Sicherheits-Durchgang (26.12.2026)
-- Voraussetzung: alle früheren Migrationen bis 20261225173604_reschedule_proposals.sql.
-- Vor der passenden App-Version einspielen (die App braucht user_blocks.locked und respond_to_booking mit Termin).
--
--   1. Aufträge anlegen: gleiche Prüfungen wie in der App, auch bei direktem Zugriff
--   2. Termine: keine Doppelbelegung, keine heimliche Änderung kurz vor der Zusage
--   3. Freigaben der Eltern erlöschen, wenn der Auftrag die Person wechselt
--   4. Stornieren, Abschließen, Angebot wieder freigeben
--   5. Kontaktdaten in Profil und Gebot, fremde Bildadressen
--   6. Blockierungen durch Eltern
--   7. Wer was lesen darf
-- ============================================================
DO $$ BEGIN
  IF to_regclass('public.gig_reschedule_proposals') IS NULL THEN
    RAISE EXCEPTION 'Bitte zuerst alle früheren Migrationen einspielen (es fehlt mindestens 20261225173604_reschedule_proposals.sql).';
  END IF;
END $$;

-- ------------------------------------------------------------
-- 1. Aufträge anlegen
-- ------------------------------------------------------------
-- Eine negative oder riesige Dauer legte den Kalender eines Helfers lahm und umging die 2-Stunden-Grenze für Jugendliche.
ALTER TABLE public.gigs DROP CONSTRAINT IF EXISTS gigs_duration_range;
ALTER TABLE public.gigs ADD CONSTRAINT gigs_duration_range CHECK (duration_minutes BETWEEN 1 AND 720);
ALTER TABLE public.gigs DROP CONSTRAINT IF EXISTS gigs_text_length;
ALTER TABLE public.gigs ADD CONSTRAINT gigs_text_length CHECK (
  char_length(title) <= 200 AND char_length(coalesce(description, '')) <= 10000 AND char_length(coalesce(district, '')) <= 40
);

CREATE OR REPLACE FUNCTION public.guard_gig_insert()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;

  IF public.has_role(NEW.customer_id, 'helper_youth') THEN
    RAISE EXCEPTION 'Mit einem Jugend-Konto kannst du keine Aufträge vergeben.';
  END IF;
  -- Titel stehen in Mails und Benachrichtigungen.
  IF NEW.title ~ '[<>]' THEN
    RAISE EXCEPTION 'Der Titel darf keine spitzen Klammern enthalten.';
  END IF;
  IF public.contains_private_contact(coalesce(NEW.district, '')) OR public.contains_street_address(NEW.district) THEN
    RAISE EXCEPTION 'Bitte wähle den Stadtteil aus der Liste.';
  END IF;
  IF NEW.scheduled_at < now() THEN RAISE EXCEPTION 'date_in_past'; END IF;
  IF NEW.scheduled_at > now() + interval '366 days' THEN RAISE EXCEPTION 'date_too_far'; END IF;

  IF NEW.source_listing_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.service_listings l WHERE l.id = NEW.source_listing_id AND l.helper_id = NEW.assigned_helper_id
  ) THEN
    RAISE EXCEPTION 'listing_not_found';
  END IF;

  IF NEW.assigned_helper_id IS NOT NULL THEN
    IF NOT public.is_helper(NEW.assigned_helper_id) THEN RAISE EXCEPTION 'helper_not_bookable'; END IF;
    -- Sperre, Blockierung, Verifizierung, bei Jugendlichen auch: Eltern-Konto aktiv, nicht pausiert, zugestimmt
    PERFORM public.assert_can_book(NEW.customer_id, NEW.assigned_helper_id);
    IF EXISTS (
      SELECT 1 FROM public.guardian_links l
      WHERE l.child_id = NEW.assigned_helper_id AND l.guardian_user_id = NEW.customer_id AND l.status = 'active'
    ) THEN
      -- Sonst gäbe dieselbe Person den Auftrag in Auftrag und als Elternteil frei.
      RAISE EXCEPTION 'Eltern können ihr eigenes Kind nicht über GreenMatch beauftragen.';
    END IF;
    IF public.contains_street_address(concat_ws(' ', NEW.title, NEW.description)) THEN
      RAISE EXCEPTION 'Bitte keine genaue Adresse in Titel oder Beschreibung. Sie wird nach der Annahme automatisch angezeigt.';
    END IF;
    -- Zwei gleichzeitige Anfragen derselben Person nacheinander zählen
    PERFORM pg_advisory_xact_lock(hashtextextended('gig_request:' || NEW.customer_id::text, 0));
    IF (SELECT count(*) FROM public.gigs
        WHERE customer_id = NEW.customer_id AND assigned_helper_id IS NOT NULL
          AND created_at > now() - interval '1 hour') >= 20 THEN
      RAISE EXCEPTION 'too_many_requests';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.guard_gig_insert() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_ab_guard_gig_insert ON public.gigs;
CREATE TRIGGER trg_ab_guard_gig_insert BEFORE INSERT ON public.gigs
  FOR EACH ROW EXECUTE FUNCTION public.guard_gig_insert();

-- Kunde und Helfer in einem Konto: bisher nur in der App verhindert
CREATE UNIQUE INDEX IF NOT EXISTS user_roles_one_app_role ON public.user_roles (user_id) WHERE role <> 'admin';

-- ------------------------------------------------------------
-- 2. Termine
-- ------------------------------------------------------------
-- Kein zweiter Auftrag zur selben Zeit (30 Minuten Puffer), egal über welchen Weg der Termin entsteht.
-- Die Sperre je Helfer lässt gleichzeitige Zusagen nacheinander laufen.
CREATE OR REPLACE FUNCTION public.enforce_helper_slot()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') OR NEW.assigned_helper_id IS NULL
     OR NEW.status NOT IN ('pending_helper', 'assigned') OR NEW.scheduled_at IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.scheduled_at < now() + interval '2 hours' THEN RAISE EXCEPTION 'scheduled_too_soon'; END IF;
  ELSIF NEW.scheduled_at IS NOT DISTINCT FROM OLD.scheduled_at AND NEW.status = OLD.status
     AND NEW.assigned_helper_id IS NOT DISTINCT FROM OLD.assigned_helper_id THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.assigned_helper_id::text, 0));
  IF EXISTS (
    SELECT 1 FROM public.gigs g
    WHERE g.assigned_helper_id = NEW.assigned_helper_id AND g.id <> NEW.id
      -- Neue Anfragen meiden auch Termine, die noch auf Antwort warten. Bei einer Zusage zählen nur feste Termine.
      AND (g.status IN ('assigned', 'in_progress') OR (g.status = 'pending_helper' AND TG_OP = 'INSERT'))
      AND g.scheduled_at - interval '30 minutes' < NEW.scheduled_at + make_interval(mins => coalesce(NEW.duration_minutes, 60))
      AND NEW.scheduled_at < g.scheduled_at + make_interval(mins => coalesce(g.duration_minutes, 60) + 30)
  ) THEN
    RAISE EXCEPTION 'helper_not_available';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.enforce_helper_slot() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_enforce_helper_slot ON public.gigs;
CREATE TRIGGER trg_enforce_helper_slot BEFORE INSERT OR UPDATE ON public.gigs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_helper_slot();

-- Termin vorschlagen: mit Vorlauf wie beim Buchen und nicht mehr nach Sperre oder Blockierung.
CREATE OR REPLACE FUNCTION public.propose_gig_date(p_gig_id UUID, p_scheduled_at TIMESTAMPTZ)
RETURNS public.gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_gig public.gigs%ROWTYPE;
BEGIN
  SELECT * INTO v_gig FROM public.gigs WHERE id = p_gig_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'gig_not_found'; END IF;
  IF auth.uid() IS NULL OR auth.uid() <> v_gig.customer_id THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF public.is_restricted(v_gig.customer_id, 'jobs') THEN RAISE EXCEPTION 'account_restricted'; END IF;
  IF v_gig.assigned_helper_id IS NOT NULL AND public.users_blocked(v_gig.customer_id, v_gig.assigned_helper_id) THEN
    RAISE EXCEPTION 'reschedule_not_possible';
  END IF;
  IF p_scheduled_at IS NULL OR p_scheduled_at < now() THEN RAISE EXCEPTION 'date_in_past'; END IF;
  IF p_scheduled_at < now() + interval '2 hours' THEN RAISE EXCEPTION 'scheduled_too_soon'; END IF;
  IF p_scheduled_at > now() + interval '366 days' THEN RAISE EXCEPTION 'date_too_far'; END IF;
  IF NOT (v_gig.status IN ('open', 'negotiating', 'pending_helper')
          OR (v_gig.status = 'assigned' AND v_gig.scheduled_at IS NULL)) THEN
    RAISE EXCEPTION 'gig_already_accepted';
  END IF;
  UPDATE public.gigs SET scheduled_at = p_scheduled_at WHERE id = p_gig_id RETURNING * INTO v_gig;
  RETURN v_gig;
END; $$;

-- Zusagen gilt nur für den Termin, den der Helfer vor sich sieht. Der Rest der Funktion ist unverändert.
DROP FUNCTION IF EXISTS public.respond_to_booking(UUID, BOOLEAN);
CREATE OR REPLACE FUNCTION public.respond_to_booking(
  p_gig_id UUID, p_accept BOOLEAN, p_expected_scheduled_at TIMESTAMPTZ DEFAULT NULL
) RETURNS public.gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_gig public.gigs%ROWTYPE;
  v_from_bid BOOLEAN;
BEGIN
  SELECT * INTO v_gig FROM public.gigs WHERE id = p_gig_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'gig_not_found'; END IF;
  IF auth.uid() IS NULL OR v_gig.assigned_helper_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF v_gig.status NOT IN ('pending_helper', 'assigned') THEN RAISE EXCEPTION 'gig_not_pending_helper'; END IF;

  IF p_accept THEN
    IF p_expected_scheduled_at IS NOT NULL AND p_expected_scheduled_at IS DISTINCT FROM v_gig.scheduled_at THEN
      RAISE EXCEPTION 'date_changed';
    END IF;
    IF v_gig.status = 'pending_helper' THEN
      IF v_gig.scheduled_at < now() THEN RAISE EXCEPTION 'date_in_past'; END IF;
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
REVOKE ALL ON FUNCTION public.respond_to_booking(UUID, BOOLEAN, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_booking(UUID, BOOLEAN, TIMESTAMPTZ) TO authenticated, service_role;

-- ------------------------------------------------------------
-- 3. Freigaben der Eltern
-- ------------------------------------------------------------
-- Gibt das Kind den Auftrag ab, erlischt die Freigabe. Vorher blieb sie gültig: Der Kunde konnte danach den Termin
-- ändern, und bei erneuter Vergabe an dasselbe Kind galt die alte Freigabe für den neuen Termin.
CREATE OR REPLACE FUNCTION public.cancel_approval_on_unassign()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.verification_requests SET status = 'cancelled', decided_at = now()
    WHERE kind = 'job_approval' AND gig_id = NEW.id AND user_id = OLD.assigned_helper_id
      AND status IN ('approved', 'pending');
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.cancel_approval_on_unassign() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_cancel_approval_on_unassign ON public.gigs;
CREATE TRIGGER trg_cancel_approval_on_unassign AFTER UPDATE ON public.gigs
  FOR EACH ROW WHEN (OLD.assigned_helper_id IS NOT NULL AND OLD.assigned_helper_id IS DISTINCT FROM NEW.assigned_helper_id)
  EXECUTE FUNCTION public.cancel_approval_on_unassign();

-- ------------------------------------------------------------
-- 4. Stornieren, Abschließen, Angebot wieder freigeben
-- ------------------------------------------------------------
-- Ein verkauftes Angebot wird nur wieder frei, wenn kein anderer Auftrag daran hängt. Die frühere Suche über den Titel
-- traf auch fremde Buchungen und entfällt.
CREATE OR REPLACE FUNCTION public.release_source_listing(p_gig public.gigs)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_listing public.service_listings%ROWTYPE;
BEGIN
  IF p_gig.source_listing_id IS NULL THEN RETURN; END IF;
  SELECT * INTO v_listing FROM public.service_listings l
    WHERE l.id = p_gig.source_listing_id AND l.helper_id = p_gig.assigned_helper_id AND l.status = 'sold'
      AND NOT EXISTS (
        SELECT 1 FROM public.gigs o
        WHERE o.source_listing_id = l.id AND o.id <> p_gig.id
          AND o.status IN ('pending_helper', 'assigned', 'in_progress', 'completed')
      )
    FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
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

-- Wie bisher, aber Kontaktdaten im Grund werden nicht weitergegeben. Kein Abbruch: Absagen muss immer gehen.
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
  IF public.contains_private_contact(v_reason) OR public.contains_street_address(v_reason) THEN
    v_reason := CASE WHEN v_reason LIKE 'Sicherheitsabbruch%' THEN 'Sicherheitsabbruch: ' ELSE '' END
      || 'Text entfernt, weil er Kontaktdaten enthielt.';
  END IF;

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

-- Abschließen (und danach bewerten) erst, wenn der Termin begonnen hat.
CREATE OR REPLACE FUNCTION public.block_early_completion()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') AND OLD.scheduled_at > now() THEN
    RAISE EXCEPTION 'Der Termin hat noch nicht begonnen. Du kannst den Auftrag danach abschließen.';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.block_early_completion() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_block_early_completion ON public.gigs;
CREATE TRIGGER trg_block_early_completion BEFORE UPDATE ON public.gigs
  FOR EACH ROW WHEN (NEW.status = 'completed' AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.block_early_completion();

-- ------------------------------------------------------------
-- 5. Texte und Bilder
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_profile_content()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_text TEXT := concat_ws(' ', NEW.bio, NEW.business_name);
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF v_text = concat_ws(' ', OLD.bio, OLD.business_name) THEN RETURN NEW; END IF;
  IF public.contains_private_contact(coalesce(NEW.bio, '')) OR public.contains_private_contact(coalesce(NEW.business_name, ''))
     OR public.contains_street_address(NEW.bio) THEN
    RAISE EXCEPTION 'Bitte keine Telefonnummern, E-Mail-Adressen, Links oder Adressen ins Profil schreiben. Kontakt läuft über den Chat in GreenMatch.';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.enforce_profile_content() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_enforce_profile_content ON public.profiles;
CREATE TRIGGER trg_enforce_profile_content BEFORE UPDATE OF bio, business_name ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_content();

CREATE OR REPLACE FUNCTION public.enforce_bid_content()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF public.contains_private_contact(coalesce(NEW.message, '')) OR public.contains_street_address(NEW.message) THEN
    RAISE EXCEPTION 'Bitte keine Kontaktdaten und keine Adresse in die Nachricht zum Gebot schreiben.';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.enforce_bid_content() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_enforce_bid_content ON public.negotiations;
CREATE TRIGGER trg_enforce_bid_content BEFORE INSERT ON public.negotiations
  FOR EACH ROW EXECUTE FUNCTION public.enforce_bid_content();

-- Fotos nur aus dem eigenen Ordner im Speicher dieses Projekts. Fremde Bildadressen verraten, wer ein Angebot ansieht,
-- und lassen sich nach der Freigabe durch die Eltern austauschen. Zieht das Projekt um, hier die Adresse anpassen.
CREATE OR REPLACE FUNCTION public.enforce_listing_photos()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.photos IS NOT DISTINCT FROM OLD.photos THEN RETURN NEW; END IF;
  IF coalesce(cardinality(NEW.photos), 0) > 12 OR EXISTS (
    SELECT 1 FROM unnest(NEW.photos) AS p(url)
    WHERE p.url IS NULL OR p.url !~ ('^https://ntmxryfntvobwtjvwysg\.supabase\.co/storage/v1/object/public/listing-photos/'
      || NEW.helper_id::text || '/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$')
  ) THEN
    RAISE EXCEPTION 'Bitte lade Fotos direkt bei GreenMatch hoch. Bilder von anderen Seiten sind nicht möglich.';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.enforce_listing_photos() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_enforce_listing_photos ON public.service_listings;
CREATE TRIGGER trg_enforce_listing_photos BEFORE INSERT OR UPDATE ON public.service_listings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_listing_photos();

-- Der Betreff eines Chats wurde nie benutzt, nahm aber ungeprüften Text an.
REVOKE INSERT (subject) ON public.conversations FROM authenticated;

-- ------------------------------------------------------------
-- 6. Blockierungen durch Eltern oder nach einer schweren Meldung
-- ------------------------------------------------------------
ALTER TABLE public.user_blocks ADD COLUMN IF NOT EXISTS locked BOOLEAN NOT NULL DEFAULT false;
COMMENT ON COLUMN public.user_blocks.locked IS 'Von den Eltern oder automatisch gesetzt: Das Kind kann sie nicht selbst aufheben.';
REVOKE INSERT ON public.user_blocks FROM authenticated;
GRANT INSERT (blocker_id, blocked_id) ON public.user_blocks TO authenticated;
DROP POLICY IF EXISTS "Owner removes own blocks" ON public.user_blocks;
CREATE POLICY "Owner removes own blocks" ON public.user_blocks
  FOR DELETE TO authenticated USING (auth.uid() = blocker_id AND NOT locked);

-- ------------------------------------------------------------
-- 7. Wer was lesen darf
-- ------------------------------------------------------------
-- Interne Notizen des Teams (Sperrgrund, Ergebnis einer Meldung) liest nur der Server.
REVOKE SELECT ON public.account_restrictions, public.user_reports FROM authenticated;
GRANT SELECT (id, user_id, kind, created_at, lifted_at) ON public.account_restrictions TO authenticated;
GRANT SELECT (id, reporter_id, reported_user_id, gig_id, context_child_id, reason, details, severity, status, created_at)
  ON public.user_reports TO authenticated;

-- Zeitpunkte von Einwilligungen setzt die Datenbank, nicht der Browser.
REVOKE INSERT ON public.user_consents, public.gig_safety_confirmations FROM authenticated;
GRANT INSERT (user_id, kind, text_version) ON public.user_consents TO authenticated;
GRANT INSERT (gig_id, user_id, text_version) ON public.gig_safety_confirmations TO authenticated;

-- Gebote einer Auktion: eigene, sonst nur bei Angeboten, die man selbst sehen darf
DROP POLICY IF EXISTS "Anyone can view bid history" ON public.auction_bids;
DROP POLICY IF EXISTS "Bid history of visible listings" ON public.auction_bids;
CREATE POLICY "Bid history of visible listings" ON public.auction_bids
  FOR SELECT TO authenticated USING (
    bidder_id = auth.uid() OR EXISTS (SELECT 1 FROM public.service_listings l WHERE l.id = listing_id)
  );

-- Angebotsfotos: Jeder konnte alle Ordner auflisten (samt Konto-Kennungen, auch von Jugendlichen und Entwürfen).
-- Die Bilder selbst bleiben über ihre Adresse sichtbar.
DROP POLICY IF EXISTS "Jeder kann Angebotsfotos ansehen" ON storage.objects;
DROP POLICY IF EXISTS "Eigene Angebotsfotos auflisten" ON storage.objects;
CREATE POLICY "Eigene Angebotsfotos auflisten" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'listing-photos' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Lesestand von Chats: In der echten Datenbank galt eine lockerere Regel als in den Migrationen.
DROP POLICY IF EXISTS "Users manage own read state" ON public.conversation_reads;
DROP POLICY IF EXISTS "Participants manage own read state" ON public.conversation_reads;
CREATE POLICY "Participants manage own read state" ON public.conversation_reads FOR ALL TO authenticated
  USING (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id
    AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())))
  WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id
    AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())));

-- Rolle fremder Personen: Nutzer bekommen nur noch für sich selbst eine Antwort. Funktionen der Datenbank und der Server
-- fragen weiter für alle (sie laufen nicht mit der Rolle "authenticated").
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
CREATE OR REPLACE FUNCTION private.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;
REVOKE ALL ON FUNCTION private.has_role(UUID, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.has_role(UUID, public.app_role) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT (current_user NOT IN ('anon', 'authenticated') OR _user_id = auth.uid()) AND private.has_role(_user_id, _role);
$$;

-- Jugendliche erscheinen für fremde Kunden erst mit gültiger Zustimmung der Eltern (vorher schon ab der Registrierung).
CREATE OR REPLACE FUNCTION public.can_view_person(p_target UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    auth.uid() = p_target
    OR NOT public.has_role(p_target, 'helper_youth')
    OR public.has_role(auth.uid(), 'admin')
    OR (public.has_role(auth.uid(), 'customer') AND public.is_verified(auth.uid())
        AND NOT public.is_restricted(auth.uid(), 'jobs') AND NOT public.has_open_severe_report(auth.uid())
        AND public.has_guardian_consent(p_target))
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
