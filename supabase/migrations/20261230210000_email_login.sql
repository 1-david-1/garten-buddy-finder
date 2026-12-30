-- Anmeldung per E-Mail-Link und Code (lib/email-login.functions.ts).
-- Gespeichert werden nur Prüfsummen von Link, Browser-Schlüssel und Code. Zugriff hat allein der Server der App.
-- Solange diese Migration fehlt, bietet die Anmeldeseite den Weg nicht an.

CREATE TABLE IF NOT EXISTS public.email_logins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  link_hash TEXT NOT NULL UNIQUE,
  device_hash TEXT NOT NULL,
  code_hash TEXT,
  attempts SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + interval '10 minutes',
  used_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS email_logins_device_idx ON public.email_logins (device_hash);
CREATE INDEX IF NOT EXISTS email_logins_user_idx ON public.email_logins (user_id);
CREATE INDEX IF NOT EXISTS email_logins_expires_idx ON public.email_logins (expires_at);

ALTER TABLE public.email_logins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_logins FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.email_logins TO service_role;

-- Bestätigte Adresse, nicht ausgeschaltet, kein Admin. Unbestätigt ist wichtig: Sonst könnte jemand vorab ein Konto mit
-- fremder Adresse und eigenem Passwort anlegen und warten, bis die echte Person es per Link freischaltet.
CREATE OR REPLACE FUNCTION public.email_login_allowed(_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = _user_id
      AND u.email_confirmed_at IS NOT NULL
      AND coalesce(u.raw_user_meta_data->>'email_login', 'on') <> 'off'
      AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = u.id AND r.role::text = 'admin')
  );
$$;

-- Merkt eine Anmeldung vor. NULL: Für diese Adresse geht keine Mail raus.
CREATE OR REPLACE FUNCTION public.start_email_login(_email TEXT, _link_hash TEXT, _device_hash TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user UUID;
BEGIN
  DELETE FROM public.email_logins WHERE expires_at < now() - interval '1 day';
  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower(_email) AND public.email_login_allowed(id) LIMIT 1;
  IF v_user IS NULL THEN RETURN NULL; END IF;
  INSERT INTO public.email_logins (user_id, link_hash, device_hash) VALUES (v_user, _link_hash, _device_hash);
  RETURN v_user;
END;
$$;

-- Knopf auf der Link-Seite. Gleicher Browser: Konto-ID, der Link ist verbraucht. Sonst gilt ab jetzt der neue Code.
CREATE OR REPLACE FUNCTION public.open_email_login(_link_hash TEXT, _device_hash TEXT, _code_hash TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v public.email_logins;
BEGIN
  SELECT * INTO v FROM public.email_logins
    WHERE link_hash = _link_hash AND used_at IS NULL AND expires_at > now() AND attempts < 5
    FOR UPDATE;
  IF NOT FOUND OR NOT public.email_login_allowed(v.user_id) THEN
    RETURN jsonb_build_object('result', 'invalid');
  END IF;
  IF v.device_hash = _device_hash THEN
    UPDATE public.email_logins SET used_at = now(), code_hash = NULL WHERE id = v.id;
    RETURN jsonb_build_object('result', 'login', 'user_id', v.user_id);
  END IF;
  UPDATE public.email_logins SET code_hash = _code_hash WHERE id = v.id;
  RETURN jsonb_build_object('result', 'code');
END;
$$;

-- Code dort einlösen, wo die Anmeldung begonnen hat. Jeder Versuch zählt für alle offenen Codes dieses Browsers.
CREATE OR REPLACE FUNCTION public.redeem_email_login_code(_device_hash TEXT, _code_hash TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE r RECORD; v_user UUID;
BEGIN
  FOR r IN
    UPDATE public.email_logins SET attempts = attempts + 1
    WHERE device_hash = _device_hash AND code_hash IS NOT NULL
      AND used_at IS NULL AND expires_at > now() AND attempts < 5
    RETURNING id, user_id, code_hash
  LOOP
    IF v_user IS NULL AND r.code_hash = _code_hash AND public.email_login_allowed(r.user_id) THEN
      UPDATE public.email_logins SET used_at = now(), code_hash = NULL WHERE id = r.id;
      v_user := r.user_id;
    END IF;
  END LOOP;
  RETURN v_user;
END;
$$;

REVOKE ALL ON FUNCTION public.email_login_allowed(UUID), public.start_email_login(TEXT, TEXT, TEXT),
  public.open_email_login(TEXT, TEXT, TEXT), public.redeem_email_login_code(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_login_allowed(UUID), public.start_email_login(TEXT, TEXT, TEXT),
  public.open_email_login(TEXT, TEXT, TEXT), public.redeem_email_login_code(TEXT, TEXT) TO service_role;

NOTIFY pgrst, 'reload schema';
