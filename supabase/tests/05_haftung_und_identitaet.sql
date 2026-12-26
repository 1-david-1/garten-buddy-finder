-- Feste Identität, Doppelkonten, persönlicher Abgleich, Kontaktstopp nach schwerer Meldung
\set ON_ERROR_STOP on
\set c '00000000-0000-0000-0000-0000000000c1'
\set y '00000000-0000-0000-0000-000000000016'
\set r '00000000-0000-0000-0000-0000000000a1'
\set adm '00000000-0000-0000-0000-0000000000ad'
INSERT INTO auth.users (id, email) VALUES (:'c','c@t.de'),(:'y','y@t.de'),(:'r','r@t.de'),(:'adm','a@t.de');
INSERT INTO public.profiles (id, display_name) VALUES (:'c','Carla Kunde'),(:'y','Yann Jung'),(:'r','Rita Melder'),(:'adm','Admin') ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name;
INSERT INTO public.user_roles (user_id, role) VALUES (:'c','customer'),(:'y','helper_youth'),(:'r','customer'),(:'adm','admin') ON CONFLICT DO NOTHING;
INSERT INTO public.profile_private (id, birthdate) VALUES (:'y','2010-06-01'),(:'c','1980-01-01') ON CONFLICT (id) DO UPDATE SET birthdate = EXCLUDED.birthdate;
UPDATE public.profiles SET verified_at = now(), verification_method = 'admin_review' WHERE id IN (:'c', :'r');
UPDATE public.profiles SET verified_at = now(), verification_method = 'guardian_consent' WHERE id = :'y';
INSERT INTO public.verification_results (user_id, status, method) VALUES (:'c','verified','x'),(:'y','verified','x');

CREATE FUNCTION pg_temp.expect(_name text, _got text, _pattern text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF _got ~ _pattern THEN RAISE NOTICE 'PASS: %', _name; ELSE RAISE NOTICE 'FAIL: % -> %', _name, _got; END IF; END $$;
CREATE FUNCTION pg_temp.run(_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE _sql; RETURN 'ok'; EXCEPTION WHEN OTHERS THEN RETURN SQLERRM; END $$;
CREATE FUNCTION pg_temp.book(_day int) RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.run(format($q$INSERT INTO public.gigs (customer_id, assigned_helper_id, title, description, service_type, budget_cents, status, scheduled_at, duration_minutes)
  VALUES ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000016','Laub','x','laub',1000,'pending_helper','2027-04-%s 12:00+02',60)$q$, _day)) $$;

-- Neue Funktionen sind seit 20261225 nicht mehr automatisch für alle freigegeben
GRANT EXECUTE ON FUNCTION pg_temp.expect(text, text, text), pg_temp.run(text) TO authenticated;

-- Persönlicher Abgleich
SELECT pg_temp.expect('Jugend-Auftrag ohne persönlichen Abgleich gesperrt', pg_temp.book(13), 'persönlich');
UPDATE public.verification_results SET live_checked_at = now() WHERE user_id = :'c';
SELECT pg_temp.expect('mit persönlichem Abgleich möglich', pg_temp.book(13), '^ok$');

-- Identität ist fest (als angemeldete Nutzer mit RLS)
SELECT set_config('request.jwt.claim.sub', :'y', false);
SET ROLE authenticated;
SELECT pg_temp.expect('geprüfter Jugendlicher kann sich nicht älter machen',
  pg_temp.run($$UPDATE public.profile_private SET birthdate = '2000-01-01' WHERE id = auth.uid()$$), 'schon geprüft');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', :'c', false);
SET ROLE authenticated;
UPDATE public.profiles SET display_name = 'carla  kunde' WHERE id = :'c';
SELECT pg_temp.expect('andere Schreibweise behält das Häkchen', (SELECT (verified_at IS NOT NULL)::text FROM public.profiles WHERE id = :'c'), 'true');
UPDATE public.profiles SET bio = 'Hallo' WHERE id = :'c';
SELECT pg_temp.expect('andere Profiländerung behält das Häkchen', (SELECT (verified_at IS NOT NULL)::text FROM public.profiles WHERE id = :'c'), 'true');
UPDATE public.profiles SET display_name = 'Jemand Anderes' WHERE id = :'c';
SELECT pg_temp.expect('neuer Name verliert das Häkchen', (SELECT (verified_at IS NULL)::text FROM public.profiles WHERE id = :'c'), 'true');
SELECT pg_temp.expect('Nutzer sieht keine Prüfcodes', pg_temp.run('SELECT 1 FROM public.id_check_codes'), 'permission denied');
SELECT pg_temp.expect('Nutzer sieht keine Fingerabdrücke', pg_temp.run('SELECT 1 FROM public.identity_fingerprints'), 'permission denied');
SELECT pg_temp.expect('Nutzer kann Meldestatus anderer nicht abfragen', pg_temp.run('SELECT public.has_open_severe_report(auth.uid())'), 'permission denied');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT pg_temp.expect('persönlicher Abgleich verfällt mit dem neuen Namen', (SELECT status || coalesce(live_checked_at::text, '-') FROM public.verification_results WHERE user_id = :'c'), '^reverification_required-$');
UPDATE public.profiles SET display_name = 'Carla Kunde', verified_at = now() WHERE id = :'c';
UPDATE public.verification_results SET status = 'verified', live_checked_at = now() WHERE user_id = :'c';

-- Schwere Meldung
INSERT INTO public.conversations (id, participant_a, participant_b)
  VALUES ('00000000-0000-0000-0000-00000000cafe', LEAST(:'c'::uuid, :'y'::uuid), GREATEST(:'c'::uuid, :'y'::uuid));
SELECT pg_temp.expect('Chat geht vor der Meldung', pg_temp.run($$INSERT INTO public.messages (conversation_id, sender_id, body) VALUES ('00000000-0000-0000-0000-00000000cafe','00000000-0000-0000-0000-0000000000c1','Hallo')$$), '^ok$');
INSERT INTO public.user_reports (reporter_id, reported_user_id, reason, severity, status) VALUES (:'r', :'c', 'other', 'severe', 'escalated');
SELECT pg_temp.expect('nach schwerer Meldung kein Jugend-Auftrag', pg_temp.book(15), 'zurzeit nicht möglich');
SELECT pg_temp.expect('nach schwerer Meldung kein Chat mit Jugendlichen', pg_temp.run($$INSERT INTO public.messages (conversation_id, sender_id, body) VALUES ('00000000-0000-0000-0000-00000000cafe','00000000-0000-0000-0000-0000000000c1','Hallo?')$$), 'angehalten');
UPDATE public.user_reports SET status = 'dismissed';
SELECT pg_temp.expect('unbegründete Meldung hebt den Stopp auf', pg_temp.book(15), '^ok$');
UPDATE public.profiles SET verified_at = NULL WHERE id = :'r';
UPDATE public.user_reports SET status = 'open';
SELECT pg_temp.expect('der Stopp bleibt, auch wenn das meldende Konto später neu geprüft werden muss', pg_temp.book(16), 'zurzeit nicht möglich');

-- Fingerabdruck
INSERT INTO public.identity_fingerprints (user_id, fingerprint) VALUES (:'c','fp-c'),(:'r','fp-r');
INSERT INTO public.account_restrictions (user_id, kind) VALUES (:'c', 'permanent');
DELETE FROM auth.users WHERE id IN (:'c', :'r');
SELECT pg_temp.expect('nur die gesperrte Person bleibt erkennbar', (SELECT string_agg(fingerprint || blocked, ',') FROM public.identity_fingerprints WHERE delete_after IS NOT NULL OR true), '^fp-ctrue$');

-- Schalter
CREATE OR REPLACE FUNCTION public.youth_jobs_enabled() RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$ SELECT false $$;
INSERT INTO public.verification_results (user_id, status, method, live_checked_at) VALUES (:'adm','verified','x',now());
SELECT pg_temp.expect('Jugend-Schalter aus', pg_temp.run($$INSERT INTO public.gigs (customer_id, assigned_helper_id, title, description, service_type, budget_cents, status, scheduled_at, duration_minutes) VALUES ('00000000-0000-0000-0000-0000000000ad','00000000-0000-0000-0000-000000000016','Laub','x','laub',1000,'pending_helper','2027-04-20 12:00+02',60)$$), 'zurzeit nicht möglich');
