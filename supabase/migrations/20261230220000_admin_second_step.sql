-- Zweiter Anmeldeschritt für Admins: Admin-Rechte gelten nur noch mit Code aus der Authenticator-App (Claim aal = aal2).
-- Erst einspielen, wenn die neue App veröffentlicht ist und alle Admins den Schritt eingerichtet haben.
-- Ablauf und Hilfe bei verlorenem Handy: docs/anmeldung/LIESMICH.md

-- Bricht ab, solange ein Admin ohne eingerichtetes Gerät übrig ist, damit sich niemand aussperrt.
DO $$
DECLARE v_missing TEXT;
BEGIN
  SELECT string_agg(coalesce(u.email, u.id::text), ', ' ORDER BY u.email) INTO v_missing
  FROM auth.users u
  WHERE private.has_role(u.id, 'admin')
    AND NOT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = u.id AND f.status::text = 'verified');
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Abgebrochen, nichts geändert. Diese Admins haben den zweiten Anmeldeschritt noch nicht eingerichtet: %. Anleitung: docs/anmeldung/LIESMICH.md', v_missing;
  END IF;
END;
$$;

-- Alle Policies und Funktionen fragen hier nach der Admin-Rolle. Die Stufe steht nur in der eigenen Anmeldung, deshalb gilt
-- die Bedingung nur für die angemeldete Person selbst. Der Server der App (ohne auth.uid()) prüft sie in admin-middleware.ts.
-- coalesce: Fehlt der Claim, muss false herauskommen. NULL würde "IF NOT has_role(...)" passieren lassen.
CREATE OR REPLACE FUNCTION private.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
    AND (_role <> 'admin' OR (
      (_user_id IS DISTINCT FROM auth.uid() OR coalesce(auth.jwt()->>'aal', '') = 'aal2')
      -- Ein gesperrtes Admin-Konto verliert seine Admin-Rechte.
      AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _user_id AND p.suspended_at IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM public.account_restrictions r
                      WHERE r.user_id = _user_id AND r.lifted_at IS NULL AND r.kind IN ('account', 'permanent'))));
$$;
