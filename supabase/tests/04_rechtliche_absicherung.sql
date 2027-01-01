-- Jugendschutz (Maschinen, Sonn-/Feiertage, 5-Tage-Woche), Beweissicherung nach Kontolöschung, Benachrichtigung bei Auto-Sperre
\set ON_ERROR_STOP on
\set c '00000000-0000-0000-0000-0000000000c1'
\set y14 '00000000-0000-0000-0000-000000000014'
\set y16 '00000000-0000-0000-0000-000000000016'
\set g '00000000-0000-0000-0000-0000000000e1'
INSERT INTO auth.users (id, email) VALUES (:'c','c@test.de'), (:'y14','y14@test.de'), (:'y16','y16@test.de'), (:'g','g@test.de');
INSERT INTO public.profiles (id, display_name) VALUES (:'c','C'),(:'y14','Y14'),(:'y16','Y16'),(:'g','G') ON CONFLICT DO NOTHING;
INSERT INTO public.user_roles (user_id, role) VALUES (:'c','customer'),(:'y14','helper_youth'),(:'y16','helper_youth') ON CONFLICT DO NOTHING;
INSERT INTO public.profile_private (id, birthdate) VALUES (:'y14','2013-02-01'),(:'y16','2010-06-01')
  ON CONFLICT (id) DO UPDATE SET birthdate = EXCLUDED.birthdate;

INSERT INTO public.verification_results (user_id, status, method, live_checked_at) VALUES (:'c','verified','x',now());

CREATE FUNCTION pg_temp.try(_helper uuid, _type text, _title text, _at timestamptz) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO public.gigs (customer_id, assigned_helper_id, title, description, service_type, budget_cents, status, scheduled_at, duration_minutes)
  VALUES ('00000000-0000-0000-0000-0000000000c1', _helper, _title, 'Garten', _type, 2000, 'pending_helper', _at, 60);
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN RETURN SQLERRM;
END $$;
CREATE FUNCTION pg_temp.expect(_name text, _got text, _pattern text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF _got ~ _pattern THEN RAISE NOTICE 'PASS: %', _name; ELSE RAISE NOTICE 'FAIL: % -> %', _name, _got; END IF;
END $$;

-- 2027-04-13 ist ein Dienstag. Alles läuft ohne auth.uid(), also wie der Server.
SELECT pg_temp.expect('14: Laub harken geht', pg_temp.try(:'y14','laub','Laub harken','2027-04-13 13:00+02'), '^ok$');
SELECT pg_temp.expect('14: Rasenmähen gesperrt', pg_temp.try(:'y14','rasenmähen','Rasen','2027-04-13 14:00+02'), 'erst ab 16');
SELECT pg_temp.expect('16: Rasenmähen geht', pg_temp.try(:'y16','rasenmähen','Rasen','2027-04-13 14:00+02'), '^ok$');
SELECT pg_temp.expect('14: Akku-Heckenschere gesperrt', pg_temp.try(:'y14','heckenschnitt','Akku-Heckenschere','2027-04-14 14:00+02'), 'erst ab 16');
SELECT pg_temp.expect('14: Hecke mit Handschere geht', pg_temp.try(:'y14','heckenschnitt','Hecke mit Handschere, ohne Leiter','2027-04-14 14:00+02'), '^ok$');
SELECT pg_temp.expect('16: Häcksler bei Laub gesperrt', pg_temp.try(:'y16','laub','Laub und Häcksler','2027-04-14 14:00+02'), 'gefährliches Gerät');
SELECT pg_temp.expect('16: Unkrautvernichter gesperrt', pg_temp.try(:'y16','unkraut','Unkrautvernichter sprühen','2027-04-14 14:00+02'), 'chemisches Mittel');
SELECT pg_temp.expect('Vormittag an Schultagen gesperrt', pg_temp.try(:'y16','laub','Laub','2027-04-14 12:59+02'), 'erst ab 13:00');
SELECT pg_temp.expect('Vormittag in den Ferien geht', pg_temp.try(:'y16','laub','Laub','2027-04-01 10:00+02'), '^ok$');
SELECT pg_temp.expect('Sonntag gesperrt', pg_temp.try(:'y16','laub','Laub','2027-04-18 14:00+02'), 'sonntags');
SELECT pg_temp.expect('Himmelfahrt 2027 gesperrt', pg_temp.try(:'y16','laub','Laub','2027-05-06 14:00+02'), 'Feiertagen');
SELECT pg_temp.expect('Heilige Drei Könige gesperrt', pg_temp.try(:'y16','laub','Laub','2027-01-06 12:00+01'), 'Feiertagen');

INSERT INTO public.gigs (customer_id, assigned_helper_id, title, description, service_type, budget_cents, status, scheduled_at, duration_minutes)
SELECT :'c', :'y16', 'Laub', 'x', 'laub', 1000, 'assigned', (d::date + time '14:00') AT TIME ZONE 'Europe/Berlin', 60
FROM generate_series('2027-06-07'::date, '2027-06-11'::date, interval '1 day') d;
SELECT pg_temp.expect('6. Tag der Woche gesperrt', pg_temp.try(:'y16','laub','Laub','2027-06-12 14:00+02'), 'höchstens an 5 Tagen');

-- Beweissicherung
INSERT INTO public.user_consents (user_id, kind, text_version) VALUES (:'g', 'terms_of_use', 'test-v1');
INSERT INTO public.job_consents (guardian_user_id, child_id, gig_id, result, consent_text_version, job_snapshot)
SELECT :'g', :'y16', id, 'approved', 'job-v1', '{"serviceType":"laub","address":"Geheimweg 1","customerName":"Max"}'::jsonb FROM public.gigs WHERE assigned_helper_id = :'y16' LIMIT 1;
DELETE FROM auth.users WHERE id = :'g';
SELECT pg_temp.expect('Zustimmungen überleben die Kontolöschung', (SELECT string_agg(kind, ',' ORDER BY kind) FROM public.legal_evidence_archive WHERE subject_user_id = :'g'), '^job_approved,terms_of_use$');
SELECT pg_temp.expect('Archiv enthält weder Name noch Adresse', (SELECT string_agg(details::text, '') FROM public.legal_evidence_archive), '^((?!Geheimweg|Max).)*$');
SELECT pg_temp.expect('Aufbewahrung bis Ende des 3. Jahres', (SELECT min(delete_after)::text FROM public.legal_evidence_archive), '^' || (EXTRACT(YEAR FROM now())::int + 3) || '-12-31$');
UPDATE public.legal_evidence_archive SET delete_after = current_date - 1 WHERE kind = 'terms_of_use';
SELECT pg_temp.expect('Abgelaufene Nachweise werden gelöscht', (public.purge_expired_legal_data()->>'evidence'), '^1$');

SET ROLE authenticated;
DO $$ BEGIN
  PERFORM 1 FROM public.legal_evidence_archive; RAISE NOTICE 'FAIL: Archiv für Nutzer lesbar';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: Archiv ist für Nutzer gesperrt'; END $$;
RESET ROLE;

-- Automatische Sperre informiert die Person
INSERT INTO public.account_restrictions (user_id, kind, source) VALUES (:'c', 'communication_ban', 'auto');
SELECT pg_temp.expect('Auto-Sperre wird mitgeteilt', (SELECT count(*)::text FROM public.notifications WHERE user_id = :'c' AND body LIKE '%widersprechen%'), '^1$');
