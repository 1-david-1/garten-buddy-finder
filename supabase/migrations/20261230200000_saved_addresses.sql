-- Gespeicherte Adresse der Auftraggeber: füllt neue Aufträge aus (lib/saved-address.functions.ts).
-- Eine Adresse pro Konto, getrennt vom öffentlichen Profil. Nur der Server der App greift zu, jeweils für die
-- angemeldete Person. Wird das Konto gelöscht, verschwindet die Adresse mit.
-- Solange diese Migration fehlt, bietet die App das Speichern nicht an.

CREATE TABLE IF NOT EXISTS public.saved_addresses (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  address TEXT NOT NULL CHECK (char_length(address) BETWEEN 1 AND 250),
  postal_code TEXT NOT NULL CHECK (postal_code ~ '^79[0-9]{3}$'),
  district TEXT NOT NULL CHECK (char_length(district) BETWEEN 1 AND 60),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.saved_addresses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.saved_addresses FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.saved_addresses TO service_role;

NOTIFY pgrst, 'reload schema';
