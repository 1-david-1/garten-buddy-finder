-- ============================================================
-- Dritter Sicherheits-Durchgang (26.12.2026)
-- Voraussetzung: 20261226180321_security_followup.sql. Vor der passenden App-Version einspielen.
-- ============================================================
DO $$ BEGIN
  IF to_regprocedure('public.guard_gig_insert()') IS NULL THEN
    RAISE EXCEPTION 'Bitte zuerst 20261226180321_security_followup.sql einspielen.';
  END IF;
END $$;

-- ------------------------------------------------------------
-- 1. Verwaiste Dateien für den Löschlauf (src/lib/server/retention.server.ts)
-- ------------------------------------------------------------
-- Ausweiskopien ohne offene Anfrage nach 2 Tagen, Angebotsfotos, die in keinem Angebot (mehr) stehen, nach 2 Tagen. Gelöscht wird über die
-- Speicher-Schnittstelle, diese Funktion nennt nur die Namen. Höchstens 500 je Lauf, der Rest folgt beim nächsten.
CREATE OR REPLACE FUNCTION public.orphaned_files()
RETURNS TABLE (bucket_id TEXT, name TEXT) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT o.bucket_id, o.name FROM storage.objects o
  WHERE o.created_at < now() - interval '2 days'
    AND (
      (o.bucket_id = 'verification-docs' AND NOT EXISTS (
        SELECT 1 FROM public.verification_requests r
        CROSS JOIN LATERAL jsonb_each_text(
          CASE WHEN jsonb_typeof(r.documents -> 'files') = 'object' THEN r.documents -> 'files' ELSE '{}'::jsonb END
        ) AS f(slot, path)
        WHERE r.status = 'pending' AND f.path = o.name
      ))
      OR (o.bucket_id = 'listing-photos' AND NOT EXISTS (
        SELECT 1 FROM public.service_listings l, unnest(l.photos) AS u(url)
        WHERE l.helper_id::text = split_part(o.name, '/', 1) AND right(u.url, length(o.name) + 1) = '/' || o.name
      ))
    )
  ORDER BY o.created_at LIMIT 500;
$$;
REVOKE ALL ON FUNCTION public.orphaned_files() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.orphaned_files() TO service_role;

-- ------------------------------------------------------------
-- 2. Angebotsfotos und Uploads
-- ------------------------------------------------------------
-- Die Freigabe der Eltern gilt für die Adresse eines Fotos. Ein Foto, das in einem Angebot steht, darf deshalb weder gelöscht und
-- unter gleichem Namen neu hochgeladen noch nachgereicht werden. Nicht mehr benutzte Fotos räumt der Löschlauf weg.
CREATE OR REPLACE FUNCTION private.listing_photo_in_use(p_name TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.service_listings l, unnest(l.photos) AS u(url)
    WHERE l.helper_id = auth.uid() AND right(u.url, length(p_name) + 1) = '/' || p_name
  );
$$;
-- Höchstzahl gespeicherter Dateien je Konto, sonst ließe sich der Speicher beliebig füllen.
CREATE OR REPLACE FUNCTION private.upload_allowed(p_bucket TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT count(*) < CASE p_bucket WHEN 'listing-photos' THEN 300 ELSE 60 END
  FROM storage.objects o WHERE o.bucket_id = p_bucket AND o.name LIKE auth.uid()::text || '/%';
$$;
REVOKE ALL ON FUNCTION private.listing_photo_in_use(TEXT), private.upload_allowed(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.listing_photo_in_use(TEXT), private.upload_allowed(TEXT) TO authenticated, service_role;
DROP POLICY IF EXISTS "Benutzte Angebotsfotos nicht löschen" ON storage.objects;
CREATE POLICY "Benutzte Angebotsfotos nicht löschen" ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
  USING (bucket_id <> 'listing-photos' OR NOT private.listing_photo_in_use(name));
DROP POLICY IF EXISTS "Hochladen nur neu und begrenzt" ON storage.objects;
CREATE POLICY "Hochladen nur neu und begrenzt" ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (private.upload_allowed(bucket_id)
    -- genau <Konto>/<Ordner>/<Datei>: Tiefer liegende Dateien fände die Löschung des Kontos nicht
    AND name ~ '^[^/]+/[^/]+/[^/]+$'
    AND (bucket_id <> 'listing-photos' OR NOT private.listing_photo_in_use(name)));

-- ------------------------------------------------------------
-- 3. Feste Werte und Höchstlängen
-- ------------------------------------------------------------
-- Die Tätigkeit war freier Text. „Baumpflege“ mit großem B galt dadurch nicht als verboten für Jugendliche, und auch eine
-- Telefonnummer ging durch. Dieselben Werte wie in src/lib/service-types.ts. Leer nur bei Angeboten (Entwurf).
ALTER TABLE public.gigs DROP CONSTRAINT IF EXISTS gigs_service_type_known;
ALTER TABLE public.gigs ADD CONSTRAINT gigs_service_type_known CHECK (service_type IN ('rasenmähen', 'heckenschnitt', 'unkraut', 'blumenbeete', 'laub', 'baumpflege', 'gartendesign', 'bewässerung', 'sonstiges'));
ALTER TABLE public.service_listings DROP CONSTRAINT IF EXISTS service_listings_service_type_known;
ALTER TABLE public.service_listings ADD CONSTRAINT service_listings_service_type_known CHECK (
  service_type IN ('rasenmähen', 'heckenschnitt', 'unkraut', 'blumenbeete', 'laub', 'baumpflege', 'gartendesign', 'bewässerung', 'sonstiges') OR (service_type = '' AND status <> 'active'));
ALTER TABLE public.service_listings DROP CONSTRAINT IF EXISTS service_listings_text_length;
ALTER TABLE public.service_listings ADD CONSTRAINT service_listings_text_length CHECK (
  char_length(title) <= 150 AND char_length(coalesce(description, '')) <= 5000 AND char_length(coalesce(location, '')) <= 250);
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_bio_length;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_bio_length CHECK (char_length(coalesce(bio, '')) <= 5000);
ALTER TABLE public.negotiations DROP CONSTRAINT IF EXISTS negotiations_message_length;
ALTER TABLE public.negotiations ADD CONSTRAINT negotiations_message_length CHECK (char_length(coalesce(message, '')) <= 5000);
ALTER TABLE public.reviews DROP CONSTRAINT IF EXISTS reviews_comment_length;
ALTER TABLE public.reviews ADD CONSTRAINT reviews_comment_length CHECK (char_length(coalesce(comment, '')) <= 2000);

-- ------------------------------------------------------------
-- 4. Kontaktdaten erkennen (gleiche Logik wie src/lib/contact-detection.ts, gemeinsam pflegen)
-- ------------------------------------------------------------
-- Neu: „0176 12 34 56 78“, „null eins sieben…“, „max at gmail punkt com“, „snap: …“ und weitere unsichtbare Zeichen.
CREATE OR REPLACE FUNCTION public.normalize_contact_text(_text text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT translate(
    lower(regexp_replace(normalize(_text, NFKC), '[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u034F\u180E\u20E3\uFE0F\uFEFF\u00AD]', '', 'g')),
    U&'\0430\0435\043E\0440\0441\0443\0445\0456\0458\0455\03BF',
    'aeopcyxijso'
  )
$$;
CREATE OR REPLACE FUNCTION public.contains_private_contact(_text text)
RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT
    n ~ '[a-z0-9._%+-]+\s*(@|\(at\)|\[at\])\s*[a-z0-9.-]+\s*(\.|\(dot\)|\[dot\])\s*[a-z]{2,}'
    OR n ~ '(https?://|www\.)\S+'
    OR n ~ '(\+|\m00)\d[\d\s/()-]{7,}\d'
    OR n ~ '\m0\d{2,4}[\s/-]?\d{3,}[\s/-]?\d{2,}'
    OR n ~ '\d{9,}'
    -- einzelne Ziffern mit Trennzeichen: "0 1 7 6 1 2 3 4 5"
    OR n ~ '(\d[\s.*_-]){8,}\d'
    -- Messenger / soziale Netzwerke, auch mit Leetspeak und Trennzeichen (w h a t s a p p, 1nstagram)
    OR n ~ '(^|[^a-z])(w[\s._*-]?h[\s._*-]?[a4@][\s._*-]?[t7][\s._*-]?[s5$][\s._*-]?[a4@][\s._*-]?p[\s._*-]?p|[t7][\s._*-]?[e3][\s._*-]?l[\s._*-]?[e3][\s._*-]?g[\s._*-]?r[\s._*-]?[a4@][\s._*-]?m|[s5$][\s._*-]?[i1!|][\s._*-]?g[\s._*-]?n[\s._*-]?[a4@][\s._*-]?l|[s5$][\s._*-]?n[\s._*-]?[a4@][\s._*-]?p[\s._*-]?c[\s._*-]?h[\s._*-]?[a4@][\s._*-]?[t7]|[i1!|][\s._*-]?n[\s._*-]?[s5$][\s._*-]?[t7][\s._*-]?[a4@][\s._*-]?g[\s._*-]?r[\s._*-]?[a4@][\s._*-]?m|[i1!|][\s._*-]?n[\s._*-]?[s5$][\s._*-]?[t7][\s._*-]?[a4@]|[t7][\s._*-]?[i1!|][\s._*-]?k[\s._*-]?[t7][\s._*-]?[o0][\s._*-]?k|d[\s._*-]?[i1!|][\s._*-]?[s5$][\s._*-]?c[\s._*-]?[o0][\s._*-]?r[\s._*-]?d|f[\s._*-]?[a4@][\s._*-]?c[\s._*-]?[e3][\s._*-]?b[\s._*-]?[o0][\s._*-]?[o0][\s._*-]?k|m[\s._*-]?[e3][\s._*-]?[s5$][\s._*-]?[s5$][\s._*-]?[e3][\s._*-]?n[\s._*-]?g[\s._*-]?[e3][\s._*-]?r)($|[^a-z])'
    -- ausgeschriebene Ziffern: "null eins sieben sechs ..." (mindestens 6 in Folge)
    OR n ~ '(^|[^a-zäöüß])((null|eins|ein|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zero|one|two|three|four|five|six|seven|eight|nine|oh)[\s,.\-]+){5,}(null|eins|ein|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zero|one|two|three|four|five|six|seven|eight|nine|oh)($|[^a-zäöüß])'
    -- Handynummer mit beliebigen Trennzeichen
    OR n ~ '(^|[^0-9])0\s?1\s?[567]\d([\s./()–-]{0,3}\d){6,}'
    -- Festnetz in Zweier- oder Dreiergruppen (Uhrzeiten wie 0800-1000 nicht)
    OR n ~ '(^|[^0-9.,:])0[2-9]\d{2,3}[\s/)–-]{1,3}\d{2,3}([\s/-]?\d{2,3}){2,3}($|[^0-9.:,])'
    -- null, dann mindestens 7 weitere Ziffern, auch gemischt oder zusammengeschrieben
    OR n ~ '(^|[^a-zäöüß])(null|zero)[\s,.-]*((null|eins|zwei|zwo|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zero|one|two|three|four|five|six|seven|eight|nine|\d)[\s,.-]*){7,}'
    -- bekannte Mail-Anbieter ohne @
    OR n ~ '(^|[^a-z])(gmail|googlemail|gmx|outlook|hotmail|icloud|yahoo|posteo|t-online|web)\s*(\.|\(?(punkt|dot)\)?)\s*(com|de|net|ch|at)($|[^a-z])'
    OR n ~ '(^|[^a-z])(gmail|googlemail|gmx|hotmail|icloud)\s+(com|de|net)($|[^a-z])'
    -- Messenger, die oben fehlen
    OR n ~ 'whats?\s?app?|threema|instagramm|telegramm\s*[:@]|(^|[^a-z])snap($|[^a-z])|(^|[^a-z])(ig|tg)\s*[:@]|(^|[^a-z])t\.me/'
  FROM (SELECT public.normalize_contact_text(_text) AS n) s
$$;

-- Profil: jetzt auch Name und Ort, jedes Feld für sich. Vorher ließ sich eine Nummer in den Ort schreiben oder über den Firmennamen
-- in die Beschreibung schieben. Läuft nach dem Säubern der Zeichen (trg_profiles_sanitize_text), deshalb der Name mit „y“.
CREATE OR REPLACE FUNCTION public.enforce_profile_content()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF (NEW.bio IS DISTINCT FROM OLD.bio AND (public.contains_private_contact(NEW.bio) OR public.contains_street_address(NEW.bio)))
     OR (NEW.business_name IS DISTINCT FROM OLD.business_name AND public.contains_private_contact(NEW.business_name))
     OR (NEW.display_name IS DISTINCT FROM OLD.display_name AND public.contains_private_contact(NEW.display_name))
     OR (NEW.city IS DISTINCT FROM OLD.city AND (public.contains_private_contact(NEW.city) OR public.contains_street_address(NEW.city))) THEN
    RAISE EXCEPTION 'Bitte keine Telefonnummern, E-Mail-Adressen, Links oder Adressen ins Profil schreiben. Kontakt läuft über den Chat in GreenMatch.';
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_enforce_profile_content ON public.profiles;
DROP TRIGGER IF EXISTS trg_y_enforce_profile_content ON public.profiles;
CREATE TRIGGER trg_y_enforce_profile_content BEFORE INSERT OR UPDATE OF bio, business_name, display_name, city ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_content();

-- Name bei der Registrierung: kommt ungeprüft aus dem Browser.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_name TEXT := COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1));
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

-- Preisvorschlag: auch keine genaue Adresse (wie im Chat und bei Geboten).
CREATE OR REPLACE FUNCTION public.make_service_offer(p_listing_id uuid, p_amount_cents integer, p_message text, p_address text, p_postal_code text, p_district text DEFAULT NULL::text)
RETURNS offers LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  IF public.contains_street_address(v_message) THEN
    RAISE EXCEPTION 'Bitte nenne hier noch keine genaue Adresse. Sie wird nach der Annahme des Auftrags automatisch angezeigt.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.offers WHERE listing_id = p_listing_id AND offerer_id = auth.uid() AND status IN ('pending', 'countered')) THEN
    RAISE EXCEPTION 'offer_already_open';
  END IF;
  PERFORM public.save_booking_address(p_listing_id, p_address, p_postal_code, p_district);
  INSERT INTO public.offers (listing_id, offerer_id, amount_cents, message)
  VALUES (p_listing_id, auth.uid(), p_amount_cents, v_message) RETURNING * INTO v_offer;
  RETURN v_offer;
END;
$$;

-- Titel und Text getrennt prüfen: „… am Gartenweg“ und „3 Beete …“ ist keine Adresse.
CREATE OR REPLACE FUNCTION public.guard_gig_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
    IF public.contains_street_address(concat_ws(' | ', NEW.title, NEW.description)) THEN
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
END;
$$;
CREATE OR REPLACE FUNCTION public.enforce_listing_content()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_text TEXT := concat_ws(' ', NEW.title, NEW.description, NEW.location);
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND v_text = concat_ws(' ', OLD.title, OLD.description, OLD.location) THEN RETURN NEW; END IF;
  IF public.contains_private_contact(v_text) THEN
    RAISE EXCEPTION 'Bitte keine Telefonnummern, E-Mail-Adressen oder Links im Angebot. Kontakt läuft über den Chat in GreenMatch.';
  END IF;
  IF public.contains_street_address(concat_ws(' | ', NEW.title, NEW.description, NEW.location)) THEN
    RAISE EXCEPTION 'Bitte keine genaue Adresse im Angebot, ein Stadtteil oder „Freiburg und Umgebung“ reicht. Gearbeitet wird bei der Kundin oder dem Kunden.';
  END IF;
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------
-- 5. Jugendschutz
-- ------------------------------------------------------------
-- Gefährliche Arbeiten: zusammengesetzte Wörter („Stehleiter“), „Baum fällen“, zerlegte Umlaute und fremde Buchstaben.
-- Dieselben Muster wie in src/lib/hedge-rules.ts.
CREATE OR REPLACE FUNCTION public.enforce_youth_activity_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  IF lower(btrim(NEW.service_type)) = 'baumpflege' THEN
    RAISE EXCEPTION 'Diese Tätigkeit ist für Jugendliche nicht möglich: Baumpflege (Klettern, Sägen, Arbeiten in der Höhe) wird Jugendlichen nicht vermittelt.';
  END IF;

  -- "ohne Leiter", "kein Häcksler": das unmittelbar verneinte Wort zählt nicht
  v_text := regexp_replace(
    public.normalize_contact_text(coalesce(NEW.title, '') || ' ' || coalesce(NEW.description, '')),
    '\m(ohne|keine?n?)\M\s+\S+', ' ', 'g');

  IF v_text ~ '(kettens(ä|ae|a)ge|motors(ä|ae|a)ge|baums(ä|ae|a)ge|h(ä|ae|a)cksler|hochentaster|stangenheckenschere|stangenschere|teleskop|benzin|\mleiter\M|ger(ü|ue|u)st|hubarbeitsb(ü|ue)hne|\msteiger\M|bagger|r(ü|ue|u)ttelplatte|motorhacke|trennschleifer|winkelschleifer|motorsense|freischneider|laubbl(ä|ae|a)ser|laubsauger|rasentraktor|aufsitzm(ä|ae|a)her|pflanzenschutzmittel|unkrautvernichter|herbizid|pestizid|insektizid|glyphosat)'
     OR v_text ~ '(^|[^a-zäöüß])((steh|tritt|anlege|schiebe|klapp|haushalts|obst|alu)?leitern?)($|[^a-zäöüß])|(ketten|motor|kreis|baum)[\s-]*s(ä|ae)ge|(baum|bäume)\s+(\S+\s+){0,2}f(ä|ae)llen|baumf(ä|ae)ll|(dach|regen)rinnen?\s+(\S+\s+){0,2}(reinigen|säubern|sauber|putzen)|unkrautvernicht|roundup' THEN
    RAISE EXCEPTION 'Für Jugendliche nicht möglich: In Titel oder Beschreibung steht ein gefährliches Gerät, eine Leiter oder ein Gerüst oder ein chemisches Mittel.';
  END IF;

  v_day := (coalesce(NEW.scheduled_at, now()) AT TIME ZONE 'Europe/Berlin')::date;

  -- Maschinen erst ab 16 (Alter am Einsatztag; ohne Geburtsdatum gilt die Person als zu jung)
  SELECT birthdate INTO v_birthdate FROM public.profile_private WHERE id = NEW.assigned_helper_id;
  v_too_young := v_birthdate IS NULL
    OR (v_birthdate + make_interval(years => public.youth_machine_min_age()))::date > v_day;
  IF v_too_young AND lower(btrim(NEW.service_type)) = 'rasenmähen' THEN
    RAISE EXCEPTION 'Rasenmähen ist erst ab % Jahren möglich, weil Rasenmäher Maschinen sind. Das gilt auch mit Zustimmung der Eltern.', public.youth_machine_min_age();
  END IF;
  IF v_too_young AND (v_text ~ '(akku|elektro|elektrisch|motor|rasenm(ä|ae|a)her|rasentrimmer|vertikutierer)'
     OR v_text ~ 'rasen\s+(\S+\s+){0,2}m(ä|ae)hen|(^|[^a-zäöüß])m(ä|ae)her($|[^a-zäöüß])') THEN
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

-- Schwere Meldung: Die Sperre bleibt, bis das Team entschieden hat. Vorher fiel sie weg, sobald das meldende Kind selbst nicht mehr als
-- geprüft galt, zum Beispiel weil die Eltern nach dem Vorfall die Verknüpfung beendeten.
CREATE OR REPLACE FUNCTION public.has_open_severe_report(_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_reports r
    WHERE r.reported_user_id = _user_id AND r.severity = 'severe' AND r.automatic_hold AND r.status IN ('open', 'escalated')
  );
$$;
-- Auch wer erst absagt und dann meldet, hatte Kontakt: Eine Freigabe-Anfrage an die Eltern gibt es nur nach einer Buchung oder Zusage.
CREATE OR REPLACE FUNCTION public.has_real_contact(p_reporter uuid, p_reported uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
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
      SELECT 1 FROM public.verification_requests v JOIN public.gigs g ON g.id = v.gig_id
      WHERE v.kind = 'job_approval' AND v.user_id = p_reporter AND g.customer_id = p_reported
    )
    OR EXISTS (
      SELECT 1 FROM public.conversations c JOIN public.messages m ON m.conversation_id = c.id
      WHERE c.participant_a = least(p_reporter, p_reported) AND c.participant_b = greatest(p_reporter, p_reported)
        AND m.sender_id = p_reported
    );
$$;
CREATE OR REPLACE FUNCTION public.classify_user_report()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  NEW.automatic_hold := NEW.severity = 'severe' AND (
    public.is_verified(auth.uid())
    -- Jugendliche behalten den Schutz auch, wenn ihr Konto gerade neu geprüft werden muss
    OR (public.has_role(auth.uid(), 'helper_youth') AND EXISTS (
      SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.verified_at IS NOT NULL AND p.suspended_at IS NULL))
  ) AND (
    public.has_real_contact(auth.uid(), NEW.reported_user_id)
    OR EXISTS (
      SELECT 1 FROM public.guardian_links l
      WHERE l.guardian_user_id = auth.uid() AND l.status IN ('active', 'revoked')
        AND (public.has_real_contact(l.child_id, NEW.reported_user_id) OR public.has_real_contact(NEW.reported_user_id, l.child_id))
    )
  );
  RETURN NEW;
END;
$$;

-- Ist das Eltern-Konto gesperrt, gilt seine Zustimmung nicht mehr.
CREATE OR REPLACE FUNCTION public.has_guardian_consent(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    public.is_verified(_user_id)
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = _user_id AND p.verification_method = 'guardian_consent'
    )
    AND NOT public.is_restricted(_user_id, 'jobs')
    AND EXISTS (
      SELECT 1 FROM public.user_consents c
      WHERE c.user_id = _user_id AND c.kind = 'helper_safety_info'
    )
    AND EXISTS (
      SELECT 1 FROM public.guardian_links g
      WHERE g.child_id = _user_id
        AND g.status = 'active'
        AND g.guardian_user_id IS NOT NULL
        AND g.consent_given_at IS NOT NULL
        AND g.paused_at IS NULL
        AND public.is_verified(g.guardian_user_id)
        AND NOT public.is_restricted(g.guardian_user_id, 'jobs')
    );
$$;

-- Chat nur, solange ein Eltern-Konto verknüpft ist. Eine Pause sperrt den Chat nicht, sie betrifft neue Aufträge und Gebote.
CREATE OR REPLACE FUNCTION public.enforce_minor_chat_relation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  IF NOT public.has_role(v_a, 'admin') AND NOT public.has_role(v_b, 'admin') AND EXISTS (
    SELECT 1 FROM unnest(ARRAY[v_a, v_b]) AS u(id)
    WHERE public.has_role(u.id, 'helper_youth') AND NOT EXISTS (
      SELECT 1 FROM public.guardian_links l WHERE l.child_id = u.id AND l.status = 'active' AND l.guardian_user_id IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Dieser Chat ist zurzeit nicht möglich, weil kein Eltern-Konto verknüpft ist.';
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
END;
$$;

-- Bewertungstexte waren für gesperrte oder blockierte Kunden ein offener Kanal zu Jugendlichen. Sterne bleiben möglich.
CREATE OR REPLACE FUNCTION public.enforce_review_content()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_other UUID := CASE WHEN auth.uid() = NEW.customer_id THEN NEW.helper_id ELSE NEW.customer_id END;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
  IF public.is_restricted(auth.uid(), 'communication') THEN
    RAISE EXCEPTION 'Dein Konto ist derzeit eingeschränkt. Du kannst keine Bewertungen schreiben oder ändern.';
  END IF;
  IF public.contains_private_contact(coalesce(NEW.comment, '')) OR public.contains_street_address(NEW.comment) THEN
    RAISE EXCEPTION 'Bitte keine Kontaktdaten und keine Adresse in die Bewertung schreiben.';
  END IF;
  IF btrim(coalesce(NEW.comment, '')) <> '' AND (TG_OP = 'INSERT' OR NEW.comment IS DISTINCT FROM OLD.comment)
     AND public.has_role(v_other, 'helper_youth')
     AND (public.users_blocked(auth.uid(), v_other) OR public.has_open_severe_report(auth.uid())) THEN
    RAISE EXCEPTION 'Zum Schutz von Jugendlichen ist hier nur eine Bewertung mit Sternen möglich, ohne Text.';
  END IF;
  RETURN NEW;
END; $$;

-- Löschen die Eltern ihr Konto, endet die Verknüpfung. Vorher blieb sie ohne Elternteil „aktiv“, und das Kind konnte niemanden mehr einladen.
CREATE OR REPLACE FUNCTION public.end_link_without_guardian()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.status := 'revoked';
  NEW.ended_at := now();
  UPDATE public.profiles SET reverification_required_at = now() WHERE id = NEW.child_id;
  UPDATE public.verification_requests SET status = 'cancelled', decided_at = now()
    WHERE user_id = NEW.child_id AND kind = 'job_approval' AND status = 'pending';
  UPDATE public.youth_offer_approvals SET status = 'cancelled', decided_at = now()
    WHERE child_id = NEW.child_id AND status = 'pending';
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.end_link_without_guardian() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_end_link_without_guardian ON public.guardian_links;
CREATE TRIGGER trg_end_link_without_guardian BEFORE UPDATE ON public.guardian_links
  FOR EACH ROW WHEN (NEW.status = 'active' AND NEW.guardian_user_id IS NULL AND OLD.guardian_user_id IS NOT NULL)
  EXECUTE FUNCTION public.end_link_without_guardian();
UPDATE public.guardian_links SET status = 'revoked', ended_at = now() WHERE status = 'active' AND guardian_user_id IS NULL;

-- Mit 18 endet auch der Einblick der Eltern.
CREATE OR REPLACE FUNCTION public.sync_youth_to_adult(_user_id uuid DEFAULT NULL::uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r RECORD;
  v_count INT := 0;
BEGIN
  FOR r IN
    SELECT ur.user_id
    FROM public.user_roles ur
    JOIN public.profile_private pp ON pp.id = ur.user_id
    WHERE ur.role = 'helper_youth'
      AND pp.birthdate IS NOT NULL
      AND pp.birthdate <= (current_date - interval '18 years')::date
      AND (_user_id IS NULL OR ur.user_id = _user_id)
  LOOP
    DELETE FROM public.user_roles WHERE user_id = r.user_id AND role = 'helper_youth';
    IF NOT EXISTS (
      SELECT 1 FROM public.user_roles WHERE user_id = r.user_id AND role = 'helper_adult'
    ) THEN
      INSERT INTO public.user_roles (user_id, role) VALUES (r.user_id, 'helper_adult');
    END IF;

    UPDATE public.guardian_links
      SET status = CASE status WHEN 'invited' THEN 'cancelled' ELSE 'revoked' END, ended_at = now()
      WHERE child_id = r.user_id AND status IN ('invited', 'active');
    UPDATE public.profiles SET reverification_required_at = now() WHERE id = r.user_id;
    UPDATE public.verification_results SET status = 'reverification_required' WHERE user_id = r.user_id;

    INSERT INTO public.notifications (user_id, category, title, body, link)
    VALUES (
      r.user_id,
      'system',
      'Du bist jetzt volljährig',
      'Dein Konto wurde auf „Erwachsener Helfer“ umgestellt. Bitte verifiziere dich einmal neu mit deinem Ausweis, damit du weiter Aufträge annehmen kannst.',
      '/profile'
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;
UPDATE public.guardian_links l
  SET status = CASE l.status WHEN 'invited' THEN 'cancelled' ELSE 'revoked' END, ended_at = now()
  WHERE l.status IN ('invited', 'active')
    AND NOT private.has_role(l.child_id, 'helper_youth')
    AND EXISTS (SELECT 1 FROM public.profile_private p
                WHERE p.id = l.child_id AND p.birthdate <= (current_date - interval '18 years')::date);

-- ------------------------------------------------------------
-- 6. Sperren
-- ------------------------------------------------------------
-- Auch wer „nur“ für Aufträge oder Nachrichten gesperrt war, kam nach Löschen des Kontos mit demselben Ausweis wieder herein.
CREATE OR REPLACE FUNCTION public.sync_fingerprint_block()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.identity_fingerprints f
     SET blocked = EXISTS (
       SELECT 1 FROM public.account_restrictions r
       WHERE r.user_id = NEW.user_id AND r.lifted_at IS NULL AND r.kind IN ('account', 'permanent', 'job_ban', 'communication_ban'))
   WHERE f.user_id = NEW.user_id;
  RETURN NEW;
END;
$$;
UPDATE public.identity_fingerprints f SET blocked = true
  WHERE NOT f.blocked AND EXISTS (
    SELECT 1 FROM public.account_restrictions r WHERE r.user_id = f.user_id AND r.lifted_at IS NULL AND r.kind IN ('account', 'permanent', 'job_ban', 'communication_ban'));

-- Ein gesperrtes Admin-Konto verliert seine Admin-Rechte.
CREATE OR REPLACE FUNCTION private.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
    AND (_role <> 'admin' OR NOT (
      EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _user_id AND p.suspended_at IS NOT NULL)
      OR EXISTS (SELECT 1 FROM public.account_restrictions r
                 WHERE r.user_id = _user_id AND r.lifted_at IS NULL AND r.kind IN ('account', 'permanent'))));
$$;

-- Ein Helfer darf auch dann ablehnen, wenn der Kunde inzwischen gesperrt ist.
CREATE OR REPLACE FUNCTION public.enforce_gig_safety_rules()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_transition BOOLEAN;
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN
    RETURN NEW;
  END IF;

  -- Erstellen / Veröffentlichen
  IF TG_OP = 'INSERT' OR (NEW.status = 'open' AND OLD.status IS DISTINCT FROM 'open' AND auth.uid() = NEW.customer_id) THEN
    IF public.is_restricted(NEW.customer_id, 'jobs') THEN
      RAISE EXCEPTION 'Dein Konto ist derzeit eingeschränkt. Du kannst keine Aufträge veröffentlichen.';
    END IF;
    IF public.verification_required() AND NOT public.is_verified(NEW.customer_id) THEN
      RAISE EXCEPTION 'Bitte schließe zuerst deine Verifizierung ab, bevor du Aufträge erstellst oder veröffentlichst.';
    END IF;
  END IF;

  IF NEW.assigned_helper_id IS NULL
     OR NEW.status NOT IN ('pending_helper', 'assigned', 'in_progress') THEN
    RETURN NEW;
  END IF;

  v_transition := TG_OP = 'INSERT'
    OR OLD.assigned_helper_id IS DISTINCT FROM NEW.assigned_helper_id
    OR OLD.status IS DISTINCT FROM NEW.status;

  IF v_transition THEN
    IF public.users_blocked(NEW.customer_id, NEW.assigned_helper_id) THEN
      RAISE EXCEPTION 'Dieser Auftrag ist nicht möglich: Einer von euch hat den anderen blockiert.';
    END IF;
    IF public.is_restricted(NEW.assigned_helper_id, 'jobs') THEN
      RAISE EXCEPTION 'Dieses Helfer-Konto ist derzeit eingeschränkt.';
    END IF;
    IF public.is_restricted(NEW.customer_id, 'jobs') THEN
      RAISE EXCEPTION 'Dein Konto ist derzeit eingeschränkt.';
    END IF;
    IF public.verification_required() THEN
      IF NOT public.is_verified(NEW.assigned_helper_id) THEN
        RAISE EXCEPTION 'Der Helfer hat die Verifizierung noch nicht abgeschlossen.';
      END IF;
      IF NOT public.is_verified(NEW.customer_id) THEN
        RAISE EXCEPTION 'Der Auftraggeber hat die Verifizierung noch nicht abgeschlossen.';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------
-- 7. Wer sieht was
-- ------------------------------------------------------------
-- Blockierte Kunden sehen das jugendliche Profil nicht mehr. Eine unbekannte Kennung ergibt jetzt „nein“ statt „ja“.
CREATE OR REPLACE FUNCTION public.can_view_person(p_target UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    auth.uid() = p_target
    OR public.has_role(auth.uid(), 'admin')
    OR (NOT public.has_role(p_target, 'helper_youth') AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_target))
    OR EXISTS (SELECT 1 FROM public.guardian_links l WHERE l.child_id = p_target AND l.guardian_user_id = auth.uid() AND l.status = 'active')
    -- ab hier Jugendliche: gesperrte und blockierte Konten verlieren den Einblick, auch wenn es früher einen Kontakt gab
    OR (NOT public.is_restricted(auth.uid(), 'jobs') AND NOT public.users_blocked(auth.uid(), p_target) AND (
      (public.has_role(auth.uid(), 'customer') AND public.is_verified(auth.uid())
        AND NOT public.has_open_severe_report(auth.uid()) AND public.has_guardian_consent(p_target))
      OR EXISTS (SELECT 1 FROM public.gigs g WHERE g.customer_id = auth.uid() AND g.assigned_helper_id = p_target)
      OR EXISTS (SELECT 1 FROM public.negotiations n JOIN public.gigs g ON g.id = n.gig_id
                 WHERE n.helper_id = p_target AND g.customer_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.conversations c
                 WHERE c.participant_a = least(auth.uid(), p_target) AND c.participant_b = greatest(auth.uid(), p_target))
    ))
  );
$$;
-- Wer Admin ist, geht andere nichts an.
DROP POLICY IF EXISTS "People see permitted roles" ON public.user_roles;
CREATE POLICY "People see permitted roles" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id OR (role <> 'admin' AND public.can_view_person(user_id)));
-- Vergebene Aufträge sehen nur noch die Beteiligten: Unterlegene Bieter erfuhren sonst, welcher Jugendliche wann in welchem Stadtteil
-- arbeitet. Gesperrte Helfer sehen keine offenen Aufträge mehr.
CREATE OR REPLACE FUNCTION private.can_browse_gigs()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_helper(auth.uid()) AND NOT public.is_restricted(auth.uid(), 'jobs');
$$;
REVOKE ALL ON FUNCTION private.can_browse_gigs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.can_browse_gigs() TO authenticated, service_role;
DROP POLICY IF EXISTS "Helpers can view open gigs" ON public.gigs;
CREATE POLICY "Helpers can view open gigs" ON public.gigs
  FOR SELECT TO authenticated USING (status IN ('open', 'negotiating') AND (SELECT private.can_browse_gigs()));
DROP FUNCTION IF EXISTS public.has_own_bid(UUID);

-- ------------------------------------------------------------
-- 8. Buchen, Zusagen, Auktionen
-- ------------------------------------------------------------
-- Der Preis, den die Kundin beim Klick gesehen hat, geht mit. Hat der Helfer ihn inzwischen geändert, wird nicht gebucht.
DROP FUNCTION IF EXISTS public.purchase_service_listing(UUID, BOOLEAN, TEXT, TEXT, TEXT);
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
REVOKE ALL ON FUNCTION public.purchase_service_listing(UUID, BOOLEAN, TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_service_listing(UUID, BOOLEAN, TEXT, TEXT, TEXT, INTEGER) TO authenticated, service_role;
DROP FUNCTION IF EXISTS public.purchase_with_schedule(UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT);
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

  PERFORM public.save_booking_address(p_listing_id, p_address, p_postal_code, p_district);
  -- Das Angebot bleibt buchbar: Doppelbuchungen verhindert die Terminprüfung oben.
  RETURN public.create_listing_gig(v_listing, auth.uid(), v_listing.price_cents, p_scheduled_at, v_minutes, p_message);
END;
$$;
REVOKE ALL ON FUNCTION public.purchase_with_schedule(UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_with_schedule(UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT, INTEGER) TO authenticated, service_role;

-- Eine Zusage lässt sich bis zum Termin zurücknehmen, danach nicht mehr einfach so. Wer eine zugesagte Direktbuchung absagt, steht
-- jetzt dabei. Vorher verschwand der Auftrag ohne Urheber, auch noch Tage nach dem Termin.
CREATE OR REPLACE FUNCTION public.respond_to_booking(p_gig_id uuid, p_accept boolean, p_expected_scheduled_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
RETURNS gigs LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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

  IF v_gig.status = 'assigned' AND v_gig.scheduled_at <= now() THEN RAISE EXCEPTION 'appointment_started'; END IF;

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
    UPDATE public.gigs SET status = 'cancelled',
        cancelled_by = CASE WHEN v_gig.status = 'assigned' THEN auth.uid() END,
        cancelled_at = CASE WHEN v_gig.status = 'assigned' THEN now() END,
        cancellation_reason = CASE WHEN v_gig.status = 'assigned' THEN 'Der Helfer hat nach der Zusage abgesagt.' END
      WHERE id = p_gig_id RETURNING * INTO v_gig;
    PERFORM public.release_source_listing(v_gig);
  END IF;
  DELETE FROM public.escrow_transactions WHERE gig_id = p_gig_id AND state = 'pending';
  RETURN v_gig;
END;
$$;

-- Wer das Höchstgebot hält und den Helfer blockiert, verhilft damit nicht mehr einem niedrigeren Gebot zum Sieg.
CREATE OR REPLACE FUNCTION public.end_auction_listing(p_listing_id uuid)
RETURNS TABLE(ended boolean, winner_id uuid, winning_bid_cents integer, reserve_not_met boolean, gig_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
    EXIT WHEN EXISTS (
      SELECT 1 FROM public.user_blocks u WHERE u.blocker_id = v_bid.bidder_id AND u.blocked_id = v_listing.helper_id);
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
END;
$$;

-- Die Schnittstelle kennt danach die neuen Parameter
NOTIFY pgrst, 'reload schema';
