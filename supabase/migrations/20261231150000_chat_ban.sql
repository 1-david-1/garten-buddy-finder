-- Zu oft Kontaktdaten im Chat zwischen Erwachsenen: Ab der 10. Nachricht mit Telefonnummer, E-Mail, Messenger oder Link an dieselbe
-- Person sind dieser Chat und alle Chats mit Jugendlichen gesperrt (Sperrart chat_ban). Andere Chats mit Erwachsenen laufen weiter.
-- In Chats mit Jugendlichen bleibt es dabei: nicht zugestellt, nach 3 Versuchen in 24 Stunden für alle Chats gesperrt und gemeldet.

-- 1. Neue Sperrart, mit dem Chat, in dem es passiert ist
ALTER TABLE public.account_restrictions
  ADD COLUMN IF NOT EXISTS conversation_id UUID REFERENCES public.conversations(id) ON DELETE SET NULL;
ALTER TABLE public.account_restrictions DROP CONSTRAINT IF EXISTS account_restrictions_kind_check;
ALTER TABLE public.account_restrictions ADD CONSTRAINT account_restrictions_kind_check CHECK (kind IN (
  'review_hold', 'job_ban', 'communication_ban', 'youth_profile', 'account', 'permanent',
  'chat_ban'  -- ein Chat und alle Chats mit Jugendlichen
));

-- 2. Versuche: Bisher standen hier nur die aus Chats mit Jugendlichen. Beide Arten werden getrennt gezählt.
ALTER TABLE public.contact_attempts ADD COLUMN IF NOT EXISTS youth BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX IF NOT EXISTS contact_attempts_conversation_idx ON public.contact_attempts (conversation_id, user_id);
-- Ins Beweisarchiv gehören weiterhin nur die Versuche bei Jugendlichen.
DROP TRIGGER IF EXISTS trg_archive_contact_attempts ON public.contact_attempts;
CREATE TRIGGER trg_archive_contact_attempts AFTER DELETE ON public.contact_attempts
  FOR EACH ROW WHEN (OLD.youth) EXECUTE FUNCTION public.archive_safety_evidence();

-- 3. Sperrt eine chat_ban das Schreiben zwischen diesen beiden? 'chat' = genau hier, 'youth' = Chat mit einem Jugendlichen, NULL = frei.
--    Gezählt und gesperrt wird je Person gegenüber, denn zwei Leute können je Auftrag einen eigenen Chat haben.
CREATE OR REPLACE FUNCTION public.chat_ban_reason(_user_id UUID, _a UUID, _b UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.account_restrictions r JOIN public.conversations c ON c.id = r.conversation_id
      WHERE r.user_id = _user_id AND r.kind = 'chat_ban' AND r.lifted_at IS NULL
        AND c.participant_a = _a AND c.participant_b = _b
    ) THEN 'chat'
    WHEN (public.has_role(_a, 'helper_youth') OR public.has_role(_b, 'helper_youth')) AND EXISTS (
      SELECT 1 FROM public.account_restrictions r
      WHERE r.user_id = _user_id AND r.kind = 'chat_ban' AND r.lifted_at IS NULL
    ) THEN 'youth'
  END;
$$;
REVOKE ALL ON FUNCTION public.chat_ban_reason(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;

-- Nachrichten mit Kontaktdaten zwischen zwei Erwachsenen. Nach dem Aufheben einer Sperre beginnt die Zählung neu.
CREATE OR REPLACE FUNCTION public.adult_contact_count(_user_id UUID, _a UUID, _b UUID)
RETURNS INTEGER LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*)::int
  FROM public.contact_attempts x JOIN public.conversations c ON c.id = x.conversation_id
  WHERE x.user_id = _user_id AND NOT x.youth AND c.participant_a = _a AND c.participant_b = _b
    AND x.created_at > coalesce((
      SELECT max(r.lifted_at) FROM public.account_restrictions r JOIN public.conversations rc ON rc.id = r.conversation_id
      WHERE r.user_id = _user_id AND r.kind = 'chat_ban' AND rc.participant_a = _a AND rc.participant_b = _b
    ), '-infinity'::timestamptz);
$$;
REVOKE ALL ON FUNCTION public.adult_contact_count(UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;

-- 4. Nachrichten
CREATE OR REPLACE FUNCTION public.enforce_message_safety_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_a UUID;
  v_b UUID;
  v_youth BOOLEAN;
  v_attempts INT;
  v_ban TEXT;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  SELECT participant_a, participant_b INTO v_a, v_b
  FROM public.conversations WHERE id = NEW.conversation_id;

  IF public.users_blocked(v_a, v_b) THEN
    RAISE EXCEPTION 'Nachricht nicht möglich: Einer von euch hat den anderen blockiert.';
  END IF;
  IF public.is_restricted(NEW.sender_id, 'communication') THEN
    RAISE EXCEPTION 'Dein Konto ist derzeit eingeschränkt. Du kannst keine Nachrichten senden.';
  END IF;
  v_ban := public.chat_ban_reason(NEW.sender_id, v_a, v_b);
  IF v_ban = 'chat' THEN
    RAISE EXCEPTION 'Du kannst in diesem Chat nicht mehr schreiben, weil du hier zu oft Kontaktdaten geschickt hast.';
  ELSIF v_ban = 'youth' THEN
    RAISE EXCEPTION 'Du kannst Jugendlichen derzeit nicht schreiben, weil du in einem anderen Chat zu oft Kontaktdaten geschickt hast.';
  END IF;
  IF public.verification_required() AND NOT public.is_verified(NEW.sender_id) THEN
    RAISE EXCEPTION 'Bitte schließe zuerst deine Verifizierung ab, bevor du Nachrichten sendest.';
  END IF;

  IF NOT public.contains_private_contact(NEW.body) THEN
    RETURN NEW;
  END IF;

  v_youth := public.has_role(v_a, 'helper_youth') OR public.has_role(v_b, 'helper_youth');
  INSERT INTO public.contact_attempts (user_id, conversation_id, youth)
  VALUES (NEW.sender_id, NEW.conversation_id, v_youth);

  IF v_youth THEN
    SELECT count(*) INTO v_attempts FROM public.contact_attempts
    WHERE user_id = NEW.sender_id AND youth AND created_at > now() - interval '24 hours';

    IF v_attempts >= 3 AND NOT EXISTS (
      SELECT 1 FROM public.account_restrictions
      WHERE user_id = NEW.sender_id AND kind = 'communication_ban' AND lifted_at IS NULL
    ) THEN
      INSERT INTO public.account_restrictions (user_id, kind, reason, source)
      VALUES (NEW.sender_id, 'communication_ban',
              'Automatisch: wiederholter Versuch, private Kontaktdaten auszutauschen oder die Plattformkommunikation zu umgehen.',
              'auto');
      INSERT INTO public.user_reports (reporter_id, reported_user_id, reason, severity, details)
      SELECT CASE WHEN NEW.sender_id = v_a THEN v_b ELSE v_a END, NEW.sender_id,
             'off_platform_contact', 'severe',
             'Automatische Meldung: mehrfacher Versuch, in einem Chat mit einer minderjährigen Person private Kontaktdaten auszutauschen.';
    END IF;

    -- Kein RAISE: das würde das Protokoll (Versuche, Sperre, Meldung) zurückrollen.
    -- Die Nachricht wird stattdessen verworfen; die App zeigt eine verständliche Meldung.
    RETURN NULL;
  END IF;

  -- Unter Erwachsenen kommt die Nachricht an. Mit der 10. ist danach Schluss.
  IF public.adult_contact_count(NEW.sender_id, v_a, v_b) >= 10 THEN
    INSERT INTO public.account_restrictions (user_id, kind, conversation_id, reason, source)
    VALUES (NEW.sender_id, 'chat_ban', NEW.conversation_id,
            'Automatisch: zehnmal private Kontaktdaten im selben Chat zwischen Erwachsenen.', 'auto');
    -- Über diese Meldung prüft das Team den Fall und kann die Sperre aufheben.
    INSERT INTO public.user_reports (reporter_id, reported_user_id, reason, severity, details)
    VALUES (CASE WHEN NEW.sender_id = v_a THEN v_b ELSE v_a END, NEW.sender_id, 'off_platform_contact', 'normal',
            'Automatische Meldung: zehnmal private Kontaktdaten im selben Chat zwischen Erwachsenen. Gesperrt sind dieser Chat und alle Chats mit Jugendlichen.');
  END IF;
  RETURN NEW;
END;
$$;

-- 5. Neue Chats mit Jugendlichen
CREATE OR REPLACE FUNCTION public.enforce_conversation_safety_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;
  IF public.users_blocked(NEW.participant_a, NEW.participant_b) THEN
    RAISE EXCEPTION 'Nachricht nicht möglich: Einer von euch hat den anderen blockiert.';
  END IF;
  IF public.is_restricted(auth.uid(), 'communication') THEN
    RAISE EXCEPTION 'Dein Konto ist derzeit eingeschränkt. Du kannst keine neuen Kontakte aufnehmen.';
  END IF;
  IF public.chat_ban_reason(auth.uid(), NEW.participant_a, NEW.participant_b) = 'youth' THEN
    RAISE EXCEPTION 'Du kannst Jugendlichen derzeit nicht schreiben, weil du in einem anderen Chat zu oft Kontaktdaten geschickt hast.';
  END IF;
  IF public.verification_required() AND NOT public.is_verified(auth.uid()) THEN
    RAISE EXCEPTION 'Bitte schließe zuerst deine Verifizierung ab, bevor du Nachrichten sendest.';
  END IF;
  -- Keine neuen Kontakte zu Minderjährigen, wenn man selbst eingeschränkt ist (oben) -
  -- und Jugendliche selbst dürfen nur mit aktivem Eltern-Konto Kontakt aufnehmen.
  IF public.has_role(auth.uid(), 'helper_youth') AND NOT public.has_guardian_consent(auth.uid()) THEN
    RAISE EXCEPTION 'Dein Profil ist noch nicht freigeschaltet. Es fehlen Eltern-Konto oder Einwilligung.';
  END IF;
  RETURN NEW;
END;
$$;

-- 6. Begründung und Widerspruchsweg (Art. 17 DSA)
CREATE OR REPLACE FUNCTION public.notify_auto_restriction()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.kind = 'chat_ban' THEN
    INSERT INTO public.notifications (user_id, category, title, body, link)
    VALUES (NEW.user_id, 'system', 'Ein Chat ist für dich gesperrt',
      'Unser System hat automatisch eine Sperre gesetzt, weil du in einem Chat zehnmal private Kontaktdaten geschickt hast. Du kannst in diesem Chat und in Chats mit Jugendlichen nicht mehr schreiben. Das regelt Abschnitt 10 der Nutzungsbedingungen. Ein Mensch aus unserem Team prüft den Fall. Du kannst innerhalb von 6 Monaten kostenlos widersprechen.',
      '/nutzungsbedingungen#widerspruch');
    RETURN NEW;
  END IF;
  INSERT INTO public.notifications (user_id, category, title, body, link)
  VALUES (NEW.user_id, 'system', 'Du kannst vorerst keine Nachrichten senden',
    'Unser System hat automatisch eine Nachrichtensperre gesetzt, weil in einem Chat mit einer minderjährigen Person mehrfach private Kontaktdaten standen. Das verstößt gegen Abschnitt 7 der Nutzungsbedingungen. Ein Mensch aus unserem Team prüft den Fall. Du kannst innerhalb von 6 Monaten kostenlos widersprechen.',
    '/nutzungsbedingungen#widerspruch');
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notify_auto_restriction ON public.account_restrictions;
CREATE TRIGGER trg_notify_auto_restriction
  AFTER INSERT ON public.account_restrictions
  FOR EACH ROW WHEN (NEW.source = 'auto' AND NEW.kind IN ('communication_ban', 'chat_ban'))
  EXECUTE FUNCTION public.notify_auto_restriction();

-- 7. Stand für die Anzeige im Chat: gesperrt (chat/youth) oder wie viele Nachrichten mit Kontaktdaten noch gehen (nur bei den letzten drei).
CREATE OR REPLACE FUNCTION public.my_chat_contact_state(p_conversation_id UUID)
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_a UUID;
  v_b UUID;
  v_ban TEXT;
  v_left INT;
BEGIN
  SELECT participant_a, participant_b INTO v_a, v_b FROM public.conversations
  WHERE id = p_conversation_id AND auth.uid() IN (participant_a, participant_b);
  IF FOUND THEN
    v_ban := public.chat_ban_reason(auth.uid(), v_a, v_b);
    IF v_ban IS NULL THEN
      v_left := 10 - public.adult_contact_count(auth.uid(), v_a, v_b);
    END IF;
  END IF;
  RETURN jsonb_build_object('locked', v_ban, 'left', CASE WHEN v_left <= 3 THEN v_left END);
END;
$$;
REVOKE ALL ON FUNCTION public.my_chat_contact_state(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_chat_contact_state(UUID) TO authenticated, service_role;
