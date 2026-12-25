-- Termin verschieben: Eine Seite schlägt einen neuen Termin vor, die andere nimmt an oder lehnt ab.
-- Voraussetzung: alle früheren Migrationen (bis 20261225000000_security_lockdown.sql).
--
-- Der alte Termin gilt, bis die andere Seite zustimmt. Geschrieben wird ausschließlich über die drei Funktionen unten.
-- Die bestehenden Auslöser auf public.gigs (Jugendschutz, Sperrzeiten, Elternfreigabe) gelten unverändert: Bei
-- Jugendlichen erlischt durch den neuen Termin die Freigabe, und die Eltern müssen erneut zustimmen.

CREATE TABLE IF NOT EXISTS public.gig_reschedule_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gig_id UUID NOT NULL REFERENCES public.gigs(id) ON DELETE CASCADE,
  proposed_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  old_scheduled_at TIMESTAMPTZ,
  new_scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ
);

-- Je Auftrag höchstens ein offener Vorschlag
CREATE UNIQUE INDEX IF NOT EXISTS gig_reschedule_one_pending
  ON public.gig_reschedule_proposals (gig_id) WHERE status = 'pending';

ALTER TABLE public.gig_reschedule_proposals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gig_reschedule_proposals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.gig_reschedule_proposals TO authenticated;
GRANT ALL ON public.gig_reschedule_proposals TO service_role;

DROP POLICY IF EXISTS "Participants read reschedule proposals" ON public.gig_reschedule_proposals;
CREATE POLICY "Participants read reschedule proposals" ON public.gig_reschedule_proposals
  FOR SELECT TO authenticated
  USING (auth.uid() IN (proposed_by, recipient_id) OR public.has_role(auth.uid(), 'admin'));

-- Gemeinsame Prüfung beim Vorschlagen und beim Annehmen.
CREATE OR REPLACE FUNCTION public.assert_reschedulable(p_gig public.gigs, p_when TIMESTAMPTZ)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_minutes INT := COALESCE(p_gig.duration_minutes, 60);
BEGIN
  IF p_gig.assigned_helper_id IS NULL OR p_gig.status NOT IN ('pending_helper', 'assigned') THEN
    RAISE EXCEPTION 'reschedule_not_possible';
  END IF;
  IF public.users_blocked(p_gig.customer_id, p_gig.assigned_helper_id)
     OR public.is_restricted(p_gig.customer_id, 'jobs')
     OR public.is_restricted(p_gig.assigned_helper_id, 'jobs') THEN
    RAISE EXCEPTION 'reschedule_not_possible';
  END IF;
  IF p_when IS NULL OR p_when < now() + interval '2 hours' THEN
    RAISE EXCEPTION 'scheduled_too_soon';
  END IF;
  IF p_when > now() + interval '365 days' THEN
    RAISE EXCEPTION 'reschedule_not_possible';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_gig.assigned_helper_id AND p.vacation_mode
      AND (p.vacation_return_date IS NULL OR p_when < p.vacation_return_date::timestamptz)
  ) THEN
    RAISE EXCEPTION 'helper_not_available';
  END IF;
  -- Kein anderer Termin des Helfers zu dieser Zeit (30 Minuten Puffer für die Anfahrt, wie beim Buchen).
  IF EXISTS (
    SELECT 1 FROM public.gigs g
    WHERE g.assigned_helper_id = p_gig.assigned_helper_id
      AND g.id <> p_gig.id
      AND g.status IN ('pending_helper', 'assigned', 'in_progress')
      AND g.scheduled_at IS NOT NULL
      AND tstzrange(
            g.scheduled_at - interval '30 minutes',
            g.scheduled_at + make_interval(mins => COALESCE(g.duration_minutes, 60)) + interval '30 minutes'
          ) && tstzrange(p_when, p_when + make_interval(mins => v_minutes))
  ) THEN
    RAISE EXCEPTION 'helper_not_available';
  END IF;
END; $$;
REVOKE ALL ON FUNCTION public.assert_reschedulable(public.gigs, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.propose_reschedule(p_gig_id UUID, p_scheduled_at TIMESTAMPTZ)
RETURNS public.gig_reschedule_proposals LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_gig public.gigs%ROWTYPE;
  v_row public.gig_reschedule_proposals%ROWTYPE;
  v_other UUID;
BEGIN
  SELECT * INTO v_gig FROM public.gigs WHERE id = p_gig_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'gig_not_found'; END IF;
  IF auth.uid() IS NULL
     OR (auth.uid() <> v_gig.customer_id AND auth.uid() IS DISTINCT FROM v_gig.assigned_helper_id) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  PERFORM public.assert_reschedulable(v_gig, p_scheduled_at);
  IF p_scheduled_at IS NOT DISTINCT FROM v_gig.scheduled_at THEN RAISE EXCEPTION 'same_date'; END IF;

  -- Probelauf: alle Regeln des Auftrags jetzt schon anwenden und sofort wieder zurücknehmen. So wird nichts
  -- vorgeschlagen, was die andere Seite später gar nicht annehmen könnte.
  BEGIN
    UPDATE public.gigs SET scheduled_at = p_scheduled_at WHERE id = p_gig_id;
    RAISE EXCEPTION 'reschedule_dry_run';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'reschedule_dry_run' THEN RAISE; END IF;
  END;

  -- Offenen Vorschlag ersetzen: den eigenen zurückziehen, auf den der anderen Seite antwortet man mit einem neuen.
  UPDATE public.gig_reschedule_proposals
    SET status = CASE WHEN proposed_by = auth.uid() THEN 'withdrawn' ELSE 'declined' END, decided_at = now()
    WHERE gig_id = p_gig_id AND status = 'pending';

  v_other := CASE WHEN auth.uid() = v_gig.customer_id THEN v_gig.assigned_helper_id ELSE v_gig.customer_id END;
  INSERT INTO public.gig_reschedule_proposals (gig_id, proposed_by, recipient_id, old_scheduled_at, new_scheduled_at)
  VALUES (p_gig_id, auth.uid(), v_other, v_gig.scheduled_at, p_scheduled_at)
  RETURNING * INTO v_row;
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.respond_reschedule(p_proposal_id UUID, p_accept BOOLEAN)
RETURNS public.gig_reschedule_proposals LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_gig public.gigs%ROWTYPE;
  v_row public.gig_reschedule_proposals%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM public.gig_reschedule_proposals WHERE id = p_proposal_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'proposal_outdated'; END IF;
  IF auth.uid() IS DISTINCT FROM v_row.recipient_id THEN RAISE EXCEPTION 'not_authorized'; END IF;
  -- Erst den Auftrag sperren, dann den Vorschlag neu lesen (gleiche Reihenfolge wie beim Vorschlagen).
  SELECT * INTO v_gig FROM public.gigs WHERE id = v_row.gig_id FOR UPDATE;
  SELECT * INTO v_row FROM public.gig_reschedule_proposals WHERE id = p_proposal_id FOR UPDATE;
  IF v_row.status <> 'pending' THEN RAISE EXCEPTION 'proposal_outdated'; END IF;

  IF p_accept THEN
    PERFORM public.assert_reschedulable(v_gig, v_row.new_scheduled_at);
  END IF;
  -- Vor der Änderung am Auftrag entscheiden: Sonst würde der Auslöser unten den Vorschlag zurückziehen.
  UPDATE public.gig_reschedule_proposals
    SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'declined' END, decided_at = now()
    WHERE id = p_proposal_id RETURNING * INTO v_row;

  IF p_accept THEN
    UPDATE public.gigs SET scheduled_at = v_row.new_scheduled_at WHERE id = v_gig.id RETURNING * INTO v_gig;
    -- War der Auftrag noch nicht zugesagt, sind sich jetzt beide einig. Jugendliche sagen erst nach der
    -- Freigabe der Eltern zu (wie bisher über respond_to_booking).
    IF v_gig.status = 'pending_helper' AND NOT public.has_role(v_gig.assigned_helper_id, 'helper_youth') THEN
      UPDATE public.gigs SET status = 'assigned' WHERE id = v_gig.id;
    END IF;
  END IF;
  RETURN v_row;
END; $$;

CREATE OR REPLACE FUNCTION public.withdraw_reschedule(p_proposal_id UUID)
RETURNS public.gig_reschedule_proposals LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_row public.gig_reschedule_proposals%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM public.gig_reschedule_proposals WHERE id = p_proposal_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'proposal_outdated'; END IF;
  IF auth.uid() IS DISTINCT FROM v_row.proposed_by THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF v_row.status <> 'pending' THEN RAISE EXCEPTION 'proposal_outdated'; END IF;
  UPDATE public.gig_reschedule_proposals SET status = 'withdrawn', decided_at = now()
    WHERE id = p_proposal_id RETURNING * INTO v_row;
  RETURN v_row;
END; $$;

REVOKE ALL ON FUNCTION public.propose_reschedule(UUID, TIMESTAMPTZ) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_reschedule(UUID, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.withdraw_reschedule(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.propose_reschedule(UUID, TIMESTAMPTZ) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_reschedule(UUID, BOOLEAN) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.withdraw_reschedule(UUID) TO authenticated, service_role;

-- Ändert sich der Auftrag auf anderem Weg (abgesagt, fertig, anderer Helfer, neuer Termin), ist der Vorschlag überholt.
CREATE OR REPLACE FUNCTION public.expire_reschedule_proposals()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.scheduled_at IS DISTINCT FROM NEW.scheduled_at
     OR OLD.assigned_helper_id IS DISTINCT FROM NEW.assigned_helper_id
     OR NEW.status NOT IN ('pending_helper', 'assigned') THEN
    UPDATE public.gig_reschedule_proposals SET status = 'withdrawn', decided_at = now()
      WHERE gig_id = NEW.id AND status = 'pending';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.expire_reschedule_proposals() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_expire_reschedule_proposals ON public.gigs;
CREATE TRIGGER trg_expire_reschedule_proposals AFTER UPDATE ON public.gigs
  FOR EACH ROW EXECUTE FUNCTION public.expire_reschedule_proposals();
