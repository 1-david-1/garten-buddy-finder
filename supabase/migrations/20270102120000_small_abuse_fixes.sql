-- Vier kleinere Funde aus dem simulierten Angriff vom 2.1.2027.

-- 1) Nachrichten: Das Tempolimit (30 je Minute) stand nur in der App. Direkt an der Datenbank ging beliebig viel.
CREATE INDEX IF NOT EXISTS messages_sender_created_idx ON public.messages (sender_id, created_at);

CREATE OR REPLACE FUNCTION public.limit_message_rate()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  -- Gleichzeitige Nachrichten derselben Person nacheinander zählen
  PERFORM pg_advisory_xact_lock(hashtextextended('message_rate:' || NEW.sender_id::text, 0));
  IF (SELECT count(*) FROM public.messages
      WHERE sender_id = NEW.sender_id AND created_at > now() - interval '1 minute') >= 30 THEN
    RAISE EXCEPTION 'Du sendest sehr schnell. Bitte warte einen Moment.';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.limit_message_rate() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_aa_limit_message_rate ON public.messages;
CREATE TRIGGER trg_aa_limit_message_rate BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.limit_message_rate();

-- 2) Auktionen: Höchstgebot abgeben, dann den Helfer blockieren, und die Auktion endete ohne Verkauf. Den Zweiten sofort gewinnen zu
--    lassen wäre auch falsch: Ein Scheingebot könnte so andere abschrecken und einem Komplizen den Zuschlag zum kleinen Preis sichern.
--    Deshalb: Die Gebote verschwinden, der Preis gilt wieder ohne sie, und alle haben noch mindestens 24 Stunden zum Bieten.
--    Wer so zurückzieht, kann in dieser Auktion nicht mehr bieten (sonst ließe sie sich endlos verlängern).
CREATE TABLE IF NOT EXISTS public.auction_withdrawals (
  listing_id UUID NOT NULL REFERENCES public.service_listings(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (listing_id, user_id)
);
ALTER TABLE public.auction_withdrawals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auction_withdrawals FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.auction_withdrawals TO service_role;
COMMENT ON TABLE public.auction_withdrawals IS 'Wer den Helfer während einer Auktion blockiert hat. Diese Person kann dort nicht mehr bieten.';

CREATE OR REPLACE FUNCTION public.withdraw_bids_on_block()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_listing public.service_listings%ROWTYPE;
  v_top UUID;
BEGIN
  FOR v_listing IN
    SELECT * FROM public.service_listings l
    WHERE l.helper_id = NEW.blocked_id AND l.listing_type = 'auction' AND l.status = 'active'
      AND EXISTS (SELECT 1 FROM public.auction_bids b WHERE b.listing_id = l.id AND b.bidder_id = NEW.blocker_id)
    ORDER BY l.id FOR UPDATE
  LOOP
    SELECT b.bidder_id INTO v_top FROM public.auction_bids b
      WHERE b.listing_id = v_listing.id ORDER BY b.amount_cents DESC, b.created_at ASC LIMIT 1;
    DELETE FROM public.auction_bids b WHERE b.listing_id = v_listing.id AND b.bidder_id = NEW.blocker_id;
    DELETE FROM public.booking_addresses a WHERE a.listing_id = v_listing.id AND a.user_id = NEW.blocker_id;
    INSERT INTO public.auction_withdrawals (listing_id, user_id) VALUES (v_listing.id, NEW.blocker_id) ON CONFLICT DO NOTHING;
    IF v_top = NEW.blocker_id THEN
      UPDATE public.service_listings l
        SET current_price_cents = coalesce(
              (SELECT max(b.amount_cents) FROM public.auction_bids b WHERE b.listing_id = l.id), l.start_price_cents),
            auction_end_time = greatest(l.auction_end_time, now() + interval '24 hours')
        WHERE l.id = v_listing.id;
      INSERT INTO public.notifications (user_id, category, title, body, link)
      VALUES (v_listing.helper_id, 'bid_updates', 'Das höchste Gebot wurde zurückgezogen',
        'Der Preis deiner Auktion wurde angepasst. Sie läuft noch mindestens 24 Stunden, damit andere bieten können.',
        '/service-listings/' || v_listing.id);
    END IF;
  END LOOP;
  RETURN NULL;
END; $$;
REVOKE ALL ON FUNCTION public.withdraw_bids_on_block() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_withdraw_bids_on_block ON public.user_blocks;
CREATE TRIGGER trg_withdraw_bids_on_block AFTER INSERT ON public.user_blocks
  FOR EACH ROW EXECUTE FUNCTION public.withdraw_bids_on_block();

CREATE OR REPLACE FUNCTION public.block_bid_after_withdrawal()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.auction_withdrawals w WHERE w.listing_id = NEW.listing_id AND w.user_id = NEW.bidder_id) THEN
    RAISE EXCEPTION 'bid_withdrawn';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.block_bid_after_withdrawal() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_block_bid_after_withdrawal ON public.auction_bids;
CREATE TRIGGER trg_block_bid_after_withdrawal BEFORE INSERT ON public.auction_bids
  FOR EACH ROW EXECUTE FUNCTION public.block_bid_after_withdrawal();

-- Die Verlängerung oben ist keine Änderung durch das Kind: Die Freigabe der Eltern für das Angebot bleibt bestehen.
CREATE OR REPLACE FUNCTION public.enforce_youth_listing_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Service-Role / direkte DB-Verbindung und Admins sind ausgenommen.
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF NOT public.has_role(NEW.helper_id, 'helper_youth') THEN
    RETURN NEW;
  END IF;

  -- Nur eigene Änderungen: Direkt ändern darf allein der Besitzer, alles andere kommt aus geprüften Funktionen
  -- (zum Beispiel die Verlängerung einer Auktion durch withdraw_bids_on_block).
  IF TG_OP = 'UPDATE' AND auth.uid() = NEW.helper_id AND (
       OLD.title IS DISTINCT FROM NEW.title
       OR OLD.description IS DISTINCT FROM NEW.description
       OR OLD.service_type IS DISTINCT FROM NEW.service_type
       OR OLD.listing_type IS DISTINCT FROM NEW.listing_type
       OR OLD.price_cents IS DISTINCT FROM NEW.price_cents
       OR OLD.start_price_cents IS DISTINCT FROM NEW.start_price_cents
       OR OLD.reserve_price_cents IS DISTINCT FROM NEW.reserve_price_cents
       OR OLD.buy_now_price_cents IS DISTINCT FROM NEW.buy_now_price_cents
       OR OLD.auction_end_time IS DISTINCT FROM NEW.auction_end_time
       OR OLD.location IS DISTINCT FROM NEW.location
       OR OLD.postal_code IS DISTINCT FROM NEW.postal_code
       OR OLD.photos IS DISTINCT FROM NEW.photos
     ) THEN
    UPDATE public.youth_offer_approvals
      SET status = 'cancelled', decided_at = now()
      WHERE kind = 'listing' AND listing_id = NEW.id AND status IN ('pending', 'approved');
    IF NEW.status = 'active' THEN
      NEW.status := 'draft';
    END IF;
  END IF;

  IF NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'active') THEN
    IF NOT public.has_guardian_consent(NEW.helper_id) THEN
      RAISE EXCEPTION 'Für Jugendliche ist zuerst die Zustimmung der Eltern zum Konto nötig.';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.youth_offer_approvals a
      WHERE a.kind = 'listing'
        AND a.listing_id = NEW.id
        AND a.child_id = NEW.helper_id
        AND a.status = 'approved'
    ) THEN
      RAISE EXCEPTION 'Für Jugendliche ist die Freigabe der Eltern für dieses Angebot nötig.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 3) Mindestschritt: negativ gespeichert, ließ er den Preis sinken, sogar unter 0.
UPDATE public.service_listings SET min_bid_increment_cents = 50
  WHERE min_bid_increment_cents NOT BETWEEN 1 AND 5000000;
ALTER TABLE public.service_listings DROP CONSTRAINT IF EXISTS service_listings_min_bid_increment;
ALTER TABLE public.service_listings ADD CONSTRAINT service_listings_min_bid_increment
  CHECK (min_bid_increment_cents BETWEEN 1 AND 5000000);

-- 4) Abschluss ohne Termin: Zwei Konten konnten einen Auftrag sofort abschließen und sich gegenseitig bewerten.
CREATE OR REPLACE FUNCTION public.block_early_completion()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  -- Nur bei „zugesagt“: Dort lässt sich ein Termin nachtragen. Ein schon begonnener Auftrag ohne Termin hinge sonst fest.
  IF OLD.scheduled_at IS NULL AND OLD.status = 'assigned' THEN
    RAISE EXCEPTION 'Bitte trage zuerst einen Termin ein. Sobald er begonnen hat, kannst du den Auftrag abschließen.';
  END IF;
  IF OLD.scheduled_at > now() THEN
    RAISE EXCEPTION 'Der Termin hat noch nicht begonnen. Du kannst den Auftrag danach abschließen.';
  END IF;
  RETURN NEW;
END; $$;
