import { berlinDateKey } from "@/lib/berlin-time";

/**
 * Ist der Helfer heute im Urlaub? Am Rückkehrtag ist er wieder da. Der Schalter in der Datenbank bleibt stehen, bis der Helfer die App
 * öffnet, deshalb zählt immer auch das Datum.
 */
export function onVacation(
  p: { vacation_mode: boolean | null; vacation_return_date: string | null },
  now: Date = new Date(),
): boolean {
  if (!p.vacation_mode) return false;
  return !p.vacation_return_date || p.vacation_return_date.slice(0, 10) > berlinDateKey(now);
}
