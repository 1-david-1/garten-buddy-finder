-- Gebot annehmen in einem Schritt, und kein zugesagter Auftrag ohne Helfer. VOR dem Veröffentlichen der neuen App ausführen.

-- 1. Gebot oder Gegenangebot annehmen: alles oder nichts.
-- Läuft mit dem Zugang der annehmenden Person. Dadurch greifen dieselben Regeln wie bei der späteren Zusage des Helfers
-- (Terminkonflikt, Zeitgrenzen für Jugendliche, Sperren). Vorher fielen sie erst auf, wenn die anderen Gebote schon abgelehnt waren.
CREATE OR REPLACE FUNCTION public.accept_negotiation(p_negotiation_id UUID, p_expected_cents INT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_n public.negotiations%ROWTYPE;
  v_gig public.gigs%ROWTYPE;
  v_cents INT;
  v_answers UUID;
  v_code TEXT;
BEGIN
  SELECT * INTO v_n FROM public.negotiations WHERE id = p_negotiation_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_authorized'; END IF;
  -- Erst den Auftrag sperren, dann das Gebot: dieselbe Reihenfolge wie beim Absagen und Stornieren
  SELECT * INTO v_gig FROM public.gigs WHERE id = v_n.gig_id FOR UPDATE;
  SELECT * INTO v_n FROM public.negotiations WHERE id = p_negotiation_id FOR UPDATE;

  IF auth.uid() IS NULL OR auth.uid() NOT IN (v_gig.customer_id, v_n.helper_id) THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF v_n.status NOT IN ('pending', 'countered') THEN RAISE EXCEPTION 'negotiation_changed'; END IF;
  -- Auf ein Gebot antwortet der Kunde, auf ein Gegenangebot der Helfer.
  v_answers := CASE WHEN v_n.status = 'pending' THEN v_gig.customer_id ELSE v_n.helper_id END;
  IF auth.uid() <> v_answers THEN RAISE EXCEPTION 'not_authorized'; END IF;
  v_cents := CASE WHEN v_n.status = 'pending' THEN v_n.bid_cents ELSE v_n.counter_bid_cents END;
  IF v_cents IS NULL OR v_cents IS DISTINCT FROM p_expected_cents THEN RAISE EXCEPTION 'negotiation_changed'; END IF;
  IF v_gig.status NOT IN ('open', 'negotiating') THEN RAISE EXCEPTION 'gig_no_longer_open'; END IF;
  IF v_gig.scheduled_at < now() THEN RAISE EXCEPTION 'date_in_past'; END IF;

  v_code := public.booking_block_reason(v_gig.customer_id, v_n.helper_id);
  IF v_code IS NOT NULL THEN
    -- Der Helfer erfährt nicht, ob der Kunde ihn blockiert hat oder gesperrt ist.
    IF auth.uid() = v_n.helper_id THEN
      RAISE EXCEPTION 'Diese Verhandlung ist zurzeit nicht möglich. Bei Fragen hilft dir das GreenMatch-Team.';
    END IF;
    RAISE EXCEPTION '%', v_code;
  END IF;

  UPDATE public.negotiations SET status = 'accepted' WHERE id = v_n.id;
  UPDATE public.gigs SET assigned_helper_id = v_n.helper_id, status = 'pending_helper', budget_cents = v_cents WHERE id = v_gig.id;
  -- Gebühren vorerst 0 (siehe platform-fees.ts)
  DELETE FROM public.escrow_transactions WHERE gig_id = v_gig.id AND state = 'pending';
  INSERT INTO public.escrow_transactions (gig_id, customer_id, helper_id, bid_cents, customer_fee_cents, helper_fee_cents, state)
  VALUES (v_gig.id, v_gig.customer_id, v_n.helper_id, v_cents, 0, 0, 'pending');
  UPDATE public.negotiations SET status = 'declined'
    WHERE gig_id = v_gig.id AND id <> v_n.id AND status IN ('pending', 'countered');
  -- Zeitpunkt dieser Transaktion: Daran erkennt der Server, welche Gebote gerade beendet wurden.
  RETURN jsonb_build_object('acceptedAt', now());
END;
$$;
REVOKE ALL ON FUNCTION public.accept_negotiation(UUID, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_negotiation(UUID, INT) TO authenticated, service_role;

-- 2. Verschwindet das Konto des Helfers, setzt die Datenbank assigned_helper_id auf leer. Der Auftrag blieb dabei „zugesagt“.
-- Die App löst Aufträge vorher selbst und sagt dem Kunden Bescheid; das hier fängt alle anderen Wege ab (z. B. Löschen im Dashboard).
CREATE OR REPLACE FUNCTION public.cancel_gig_without_helper()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.status := 'cancelled';
  NEW.cancelled_at := now();
  NEW.cancellation_reason := 'Der Helfer steht zurzeit nicht zur Verfügung.';
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.cancel_gig_without_helper() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_cancel_gig_without_helper ON public.gigs;
CREATE TRIGGER trg_cancel_gig_without_helper BEFORE UPDATE OF assigned_helper_id ON public.gigs
  FOR EACH ROW WHEN (OLD.assigned_helper_id IS NOT NULL AND NEW.assigned_helper_id IS NULL
                     AND NEW.status IN ('pending_helper', 'assigned', 'in_progress'))
  EXECUTE FUNCTION public.cancel_gig_without_helper();

-- 3. Altfälle: Aufträge, deren Helfer schon gelöscht ist. Mehrfach ausführbar.
UPDATE public.gigs
SET status = 'cancelled', cancelled_at = now(), cancellation_reason = 'Der Helfer steht zurzeit nicht zur Verfügung.'
WHERE assigned_helper_id IS NULL AND status IN ('pending_helper', 'assigned', 'in_progress');
