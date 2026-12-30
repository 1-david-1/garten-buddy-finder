import { berlinDateKey, berlinParts, berlinWallTimeToDate } from "@/lib/berlin-time";
import { daytimeAt, sunHeight, type Daytime } from "@/lib/daytime";
import { publicHolidayBW } from "@/lib/youth-calendar";

/*
 * Wie hell es in Freiburg zu einer bestimmten Zeit ist, und was das für einen Termin heißt. Der Stand der Sonne ist gerechnet und
 * stimmt. Das Wetter kennt niemand, deshalb ist der Himmel immer klar.
 */

type Color = [r: number, g: number, b: number];
export type Light = {
  phase: "day" | "low" | "dusk" | "night";
  /** Welche Bilder gezeigt werden */
  time: Daytime;
  /** Damit wird jede Farbe im Garten malgenommen */
  tint: Color;
  /** Himmel oben und am Horizont */
  sky: [top: Color, low: Color];
  /** Wiese in der Ferne */
  field: Color;
  /** Damit wird der Wald mit den Nachbarhäusern malgenommen. Von ihm gibt es nur ein Bild vom Tag. */
  around: Color;
  /** Schein der tiefen Sonne am Horizont */
  glow: number;
};

const LIGHTS: Record<Light["phase"], Light> = {
  day: {
    phase: "day",
    time: "day",
    tint: [1, 1, 1],
    sky: [
      [0.36, 0.62, 0.86],
      [0.86, 0.93, 0.95],
    ],
    field: [0.36, 0.47, 0.25],
    around: [1, 1, 1],
    glow: 0,
  },
  low: {
    phase: "low",
    time: "day",
    tint: [1.06, 0.86, 0.62],
    sky: [
      [0.42, 0.56, 0.74],
      [0.98, 0.84, 0.64],
    ],
    field: [0.42, 0.42, 0.2],
    around: [1.08, 0.84, 0.58],
    glow: 0.3,
  },
  dusk: {
    phase: "dusk",
    time: "day",
    tint: [0.5, 0.46, 0.6],
    sky: [
      [0.2, 0.25, 0.44],
      [0.82, 0.58, 0.54],
    ],
    field: [0.2, 0.22, 0.18],
    around: [0.4, 0.38, 0.54],
    glow: 0.18,
  },
  night: {
    phase: "night",
    time: "night",
    tint: [0.92, 0.94, 1.02],
    sky: [
      [0.03, 0.06, 0.12],
      [0.12, 0.19, 0.25],
    ],
    field: [0.05, 0.09, 0.08],
    around: [0.07, 0.11, 0.17],
    glow: 0,
  },
};

export function lightAt(date: Date): Light {
  const height = sunHeight(date);
  if (daytimeAt(date) === "night") return LIGHTS.night;
  return height < -0.8 ? LIGHTS.dusk : height < 9 ? LIGHTS.low : LIGHTS.day;
}

/** Sonnenuntergang in Freiburg an diesem deutschen Kalendertag */
export function sunset(date: Date): Date {
  const { year, month, day } = berlinParts(date);
  let up = berlinWallTimeToDate(year, month, day, 13, 0).getTime();
  let down = berlinWallTimeToDate(year, month, day, 23, 30).getTime();
  while (down - up > 30_000) {
    const middle = (up + down) / 2;
    // Mit der Lichtbrechung verschwindet der obere Rand bei -0,83 Grad.
    if (sunHeight(new Date(middle)) > -0.83) up = middle;
    else down = middle;
  }
  return new Date(up);
}

/** Dafür braucht es meist ein Gerät mit Motor. */
const LOUD = ["rasenmähen", "heckenschnitt", "laub", "baumpflege", "gartendesign"];

export type TimeHint = "dark" | "quiet";

/**
 * Was zu dieser Uhrzeit zu bedenken ist. quiet: Rasenmäher, Heckenscheren und ähnliche Motorgeräte dürfen in Wohngebieten sonntags,
 * feiertags und werktags von 20 bis 7 Uhr nicht laufen (§ 7 der 32. BImSchV). Verboten wird hier nichts, es bleibt ein Hinweis.
 */
export function timeHints(service: string, start: Date, minutes: number): TimeHint[] {
  const end = new Date(start.getTime() + minutes * 60_000);
  const hints: TimeHint[] = [];
  if ([start, end].some((d) => daytimeAt(d) === "night")) hints.push("dark");
  if (LOUD.includes(service)) {
    const from = berlinParts(start);
    const to = berlinParts(end);
    const evening = to.hour > 20 || (to.hour === 20 && to.minute > 0) || to.day !== from.day;
    if (from.isoWeekday === 7 || publicHolidayBW(berlinDateKey(start)) || from.hour < 7 || evening) hints.push("quiet");
  }
  return hints;
}
