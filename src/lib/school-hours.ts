// Schulzeit bei Jugendlichen (gemeinsam für Browser und Server).
//
// § 5 Abs. 3 JArbSchG: nicht vor und nicht während des Schulunterrichts. Den echten Stundenplan kennt die App nicht, deshalb:
//   - Vormittag (bis 13:00 Uhr) an Schultagen: gesperrt, auch mit Zustimmung der Eltern.
//   - Nachmittag, Montag bis Donnerstag: mögliche Schulzeit. Die Eltern werden gefragt, auch bei einer Dauerfreigabe (abschaltbar).
//     Unter 16 endet der Unterricht spätestens um 16:00 Uhr, ab 16 (Kursstufe) um 17:40 Uhr.
//   - Freitagnachmittag, Samstag, Schulferien: keine zusätzliche Frage.
// Die Datenbank sperrt den Vormittag ebenfalls (20270101100000_youth_school_hours.sql) - beide Stellen gemeinsam pflegen.

import { berlinDateKey, berlinParts } from "@/lib/berlin-time";
import { ageOn } from "@/lib/hedge-rules";
import { publicHolidayBW } from "@/lib/youth-calendar";

/** Minuten seit Mitternacht, deutsche Ortszeit */
export const SCHOOL_MORNING_END = 13 * 60;
export const SCHOOL_END_UNDER_16 = 16 * 60;
export const SCHOOL_END_FROM_16 = 17 * 60 + 40;

/**
 * Schulferien in Baden-Württemberg, erster und letzter Tag. Quelle: km.baden-wuerttemberg.de/de/service/ferien (Stand 01.01.2027).
 * Bewegliche Ferientage legt jede Schule selbst fest, sie gelten hier als Schultage. Nach dem letzten Eintrag gilt jeder Werktag
 * als Schultag: Neue Termine hier UND in public.is_school_holiday_bw() ergänzen.
 */
export const SCHOOL_HOLIDAYS_BW: readonly (readonly [string, string])[] = [
  ["2026-10-26", "2026-10-31"],
  ["2026-12-23", "2027-01-09"],
  ["2027-03-25", "2027-03-25"],
  ["2027-03-30", "2027-04-03"],
  ["2027-05-18", "2027-05-29"],
  ["2027-07-29", "2027-09-11"],
  ["2027-11-02", "2027-11-06"],
  ["2027-12-23", "2028-01-08"],
  ["2028-04-13", "2028-04-13"],
  ["2028-04-18", "2028-04-22"],
  ["2028-06-06", "2028-06-17"],
  ["2028-07-27", "2028-09-09"],
  ["2028-10-30", "2028-11-03"],
  ["2028-12-23", "2029-01-05"],
  ["2029-03-26", "2029-04-07"],
  ["2029-05-22", "2029-06-01"],
  ["2029-07-26", "2029-09-08"],
  ["2029-10-29", "2029-11-02"],
  ["2029-12-22", "2030-01-05"],
  ["2030-04-15", "2030-04-26"],
  ["2030-06-11", "2030-06-21"],
  ["2030-07-25", "2030-09-07"],
];

/** Montag bis Freitag, kein Feiertag, keine Schulferien ("YYYY-MM-DD"). */
export function isSchoolDay(dateKey: string): boolean {
  const weekday = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
  if (weekday === 0 || weekday === 6 || publicHolidayBW(dateKey)) return false;
  return !SCHOOL_HOLIDAYS_BW.some(([from, to]) => dateKey >= from && dateKey <= to);
}

function startMinutes(start: Date): number {
  const p = berlinParts(start);
  return p.hour * 60 + p.minute;
}

export const SCHOOL_MORNING_MESSAGE = "An Schultagen können Jugendliche erst ab 13:00 Uhr arbeiten.";

/** Beginnt der Termin an einem Schultag vor 13:00 Uhr? Dann Grund, sonst null. */
export function schoolMorningProblem(start: Date): string | null {
  return isSchoolDay(berlinDateKey(start)) && startMinutes(start) < SCHOOL_MORNING_END ? SCHOOL_MORNING_MESSAGE : null;
}

/**
 * Fällt der Termin in die mögliche Schulzeit am Nachmittag? Es zählt jede Überschneidung, also der Beginn.
 * Alter am Einsatztag; ohne Geburtsdatum gilt das längere Zeitfenster (lieber einmal zu viel fragen).
 */
export function inPossibleSchoolTime(start: Date, birthdate: string | null | undefined): boolean {
  const key = berlinDateKey(start);
  if (!isSchoolDay(key) || berlinParts(start).isoWeekday === 5) return false;
  const age = ageOn(birthdate, key);
  return startMinutes(start) < (age !== null && age < 16 ? SCHOOL_END_UNDER_16 : SCHOOL_END_FROM_16);
}
