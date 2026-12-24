// Arbeitstage für Jugendliche (gemeinsam für Browser und Server).
//
// Rechtlicher Hintergrund: § 17 und § 18 JArbSchG verbieten die Beschäftigung an Sonntagen und gesetzlichen Feiertagen.
// Für Kinder ab 13 und vollzeitschulpflichtige Jugendliche gilt das über § 5 Abs. 3 JArbSchG entsprechend.
// GreenMatch vermittelt nur in Freiburg, deshalb gelten die Feiertage in Baden-Württemberg.
// Die Datenbank prüft dasselbe (20261224000000_legal_protection.sql) - beide Stellen gemeinsam pflegen.

/** Ostersonntag (gregorianischer Kalender) als UTC-Datum. */
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

const FIXED_HOLIDAYS: Record<string, string> = {
  "01-01": "Neujahr",
  "01-06": "Heilige Drei Könige",
  "05-01": "Tag der Arbeit",
  "10-03": "Tag der Deutschen Einheit",
  "11-01": "Allerheiligen",
  "12-25": "1. Weihnachtstag",
  "12-26": "2. Weihnachtstag",
};

const EASTER_HOLIDAYS: [number, string][] = [
  [-2, "Karfreitag"],
  [1, "Ostermontag"],
  [39, "Christi Himmelfahrt"],
  [50, "Pfingstmontag"],
  [60, "Fronleichnam"],
];

/** Name des gesetzlichen Feiertags in Baden-Württemberg für ein Datum "YYYY-MM-DD", sonst null. */
export function publicHolidayBW(dateKey: string): string | null {
  const fixed = FIXED_HOLIDAYS[dateKey.slice(5)];
  if (fixed) return fixed;
  const easter = easterSunday(Number(dateKey.slice(0, 4)));
  for (const [offset, name] of EASTER_HOLIDAYS) {
    const d = new Date(easter.getTime() + offset * 86_400_000);
    if (d.toISOString().slice(0, 10) === dateKey) return name;
  }
  return null;
}

/** Warum dürfen Jugendliche an diesem Tag (deutsche Ortszeit) nicht arbeiten? null = erlaubt. */
export function youthRestDayProblem(dateKey: string): string | null {
  if (new Date(`${dateKey}T12:00:00Z`).getUTCDay() === 0) return "Jugendliche dürfen sonntags nicht arbeiten.";
  const holiday = publicHolidayBW(dateKey);
  return holiday ? `Jugendliche dürfen an gesetzlichen Feiertagen nicht arbeiten (${holiday}).` : null;
}
