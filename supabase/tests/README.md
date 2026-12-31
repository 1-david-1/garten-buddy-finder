# SQL-Tests für die Migrationen

Diese Tests spielen die komplette Migrationskette in eine **lokale Wegwerf-Datenbank** ein und prüfen mit echten
Rollen (`anon`, `authenticated`) und echter Zeilen-Zugriffsregel (RLS), was Nutzer sehen und tun dürfen. Die Supabase-Teile
(`auth`, `storage`, Rollen) werden in `stubs.sql` nachgebildet.

```bash
# lokaler PostgreSQL-Server nötig (15 oder neuer), Superuser-Zugang über PG*-Variablen
bash supabase/tests/run.sh
```

Dieselben Dateien laufen auch ohne PostgreSQL-Server bei jedem `npm test` mit (`src/lib/__tests__/sql-files.test.ts`,
Datenbank PGlite). Die Angriffe auf die Rechte (Auftrag übernehmen, eigenes Gebot annehmen, Chat mit Jugendlichen, Sperre
umgehen …) stehen in `src/lib/__tests__/db-security.test.ts`.

| Datei | Prüft |
|---|---|
| `01_adressschutz.sql` | Adresse eines Auftrags nur für Auftraggeber, zugewiesenen Helfer (erst nach Annahme) und Admin |
| `02_stundenplan.sql` | Sperrzeiten der Helfer: wer sie sieht, und dass Buchungen in gesperrten Zeiten abgelehnt werden |
| `03_zahlung_freigeben.sql` | Auftrag abschließen und Zahlung freigeben in einem Schritt (Berechtigung, Wiederholung, Klärung) |
| `04_rechtliche_absicherung.sql` | Jugendschutz (Maschinen, Ruhetage, 5-Tage-Woche), Nachweise nach Kontolöschung, Mitteilung bei automatischer Sperre |
| `05_haftung_und_identitaet.sql` | Geprüfter Name und Geburtsdatum bleiben fest, Fingerabdruck gesperrter Personen, persönlicher Abgleich, Kontaktsperre bei offener schwerer Meldung |
| `contact_detection_parity.sql` | Kontaktdaten-Erkennung der Datenbank mit denselben Beispielen wie in der App (läuft bei `npm test` mit) |
| `guardian_email_lock.mjs` | Sperre der Eltern-E-Mail, nur von Hand (Aufruf steht in der Datei) |

Die Tests laufen nicht gegen die echte Supabase-Datenbank und ändern dort nichts.
