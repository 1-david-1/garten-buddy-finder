-- Rückmeldungen zur App (components/feedback-prompt.tsx): eine kurze Frage nach ein paar erledigten Aufträgen.
-- Bewusst ohne Nutzer-ID und nur mit dem Tag statt der Uhrzeit: Für Verbesserungen zählt, WAS jemand sagt, nicht wer.
-- Solange diese Migration fehlt, stellt die App die Frage nicht. Löschung nach 12 Monaten: lib/server/retention.server.ts

CREATE TABLE IF NOT EXISTS public.app_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mood TEXT NOT NULL CHECK (mood IN ('good', 'ok', 'bad')),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) BETWEEN 1 AND 500),
  side TEXT NOT NULL CHECK (side IN ('customer', 'helper')),
  created_on DATE NOT NULL DEFAULT current_date
);
CREATE INDEX IF NOT EXISTS app_feedback_created_on_idx ON public.app_feedback (created_on);

ALTER TABLE public.app_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_feedback FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.app_feedback TO service_role;

-- Schreiben kann nur der Server der App (mit Mengenbegrenzung), lesen nur das Team.
GRANT SELECT ON public.app_feedback TO authenticated;
DROP POLICY IF EXISTS "Admins read app feedback" ON public.app_feedback;
CREATE POLICY "Admins read app feedback" ON public.app_feedback
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

NOTIFY pgrst, 'reload schema';
