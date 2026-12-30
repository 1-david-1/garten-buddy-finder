import type { Zone } from "@/components/landing/garden-path";
import { zonesOf } from "@/lib/garden-work";

/*
 * Der Garten in der Übersicht wächst: Nach jeder Arbeit wird es Tag für Tag wieder etwas höher, je nach Jahreszeit.
 * Das ist eine Schätzung nach dem Kalender. Niemand schaut in den echten Garten, und genau so muss es auch dastehen.
 */

export const ZONES = [
  "lawn",
  "leaves",
  "bed",
  "hedge",
] as const satisfies readonly Zone[];

/** Tage von frisch gemacht bis ganz verwildert, Januar bis Dezember. 0: Hier tut sich nichts. */
const DAYS: Record<Zone, number[]> = {
  lawn: [0, 0, 56, 28, 21, 21, 28, 28, 28, 42, 0, 0],
  leaves: [0, 0, 0, 0, 0, 0, 0, 0, 60, 21, 14, 42],
  bed: [0, 0, 70, 42, 35, 35, 42, 42, 56, 70, 0, 0],
  hedge: [0, 0, 0, 120, 100, 120, 160, 200, 240, 0, 0, 0],
};
/** Ab hier könnte es bald wieder dran sein: beim Rasen im Juni nach knapp zwei Wochen */
const DUE = 0.6;
const DAY = 86_400_000;

export const resting = (zone: Zone, now: Date) =>
  DAYS[zone][now.getMonth()] === 0;

/** 0 frisch gemacht, 1 ganz verwildert */
export function growthSince(zone: Zone, last: Date, now: Date): number {
  // Älteres als drei Jahre ist in jedem Fall verwildert.
  let day = Math.max(last.getTime(), now.getTime() - 1100 * DAY);
  let growth = 0;
  for (; day < now.getTime() && growth < 1; day += DAY) {
    const days = DAYS[zone][new Date(day).getMonth()];
    if (days) growth += Math.min(1, (now.getTime() - day) / DAY) / days;
  }
  return growth > 0.999 ? 1 : growth;
}

/** Was der Kunde selbst angegeben hat. Bleibt für die Probe nur im Browser. */
export type GardenNotes = {
  /** Selbst gemacht, wann zuletzt (ISO) */
  done: Partial<Record<Zone, string>>;
  /** Gibt es in diesem Garten nicht */
  none: Zone[];
};
export const EMPTY_NOTES: GardenNotes = { done: {}, none: [] };

const isZone = (v: unknown): v is Zone => ZONES.includes(v as Zone);

export function isGardenNotes(value: unknown): value is GardenNotes {
  const v = value as GardenNotes | null;
  return (
    !!v &&
    typeof v.done === "object" &&
    v.done !== null &&
    Object.entries(v.done).every(
      ([zone, date]) =>
        isZone(zone) &&
        typeof date === "string" &&
        !Number.isNaN(Date.parse(date)),
    ) &&
    Array.isArray(v.none) &&
    v.none.every(isZone)
  );
}

type Job = {
  service_type: string;
  status: string;
  scheduled_at: string | null;
  updated_at: string;
};

export type ZoneState = {
  growth: number;
  /** Zuletzt gemacht (ISO); null: nichts bekannt, dann wird auch nichts behauptet */
  last: string | null;
  by: "helper" | "self" | null;
  /** Dafür läuft schon ein Auftrag */
  ordered: boolean;
  none: boolean;
  due: boolean;
};
/** April bis August: Was vom Herbst übrig war, ist verrottet oder längst weg. */
const leavesGone = (now: Date) => now.getMonth() >= 3 && now.getMonth() <= 7;

/** Rasen und Beet im Winter: Da ist nichts zu tun. Laub bleibt dagegen liegen, und für die Hecke ist der Winter sogar die beste Zeit. */
const pointless = (zone: Zone, now: Date) =>
  (zone === "lawn" || zone === "bed") && resting(zone, now);

export type GardenState = Record<Zone, ZoneState>;

/** Die App speichert nicht, wann die Arbeit fertig war: Der Termin kommt dem am nächsten. */
const doneOn = (job: Job, now: Date) =>
  job.scheduled_at && new Date(job.scheduled_at) <= now
    ? job.scheduled_at
    : job.updated_at;

export function gardenState(
  jobs: Job[],
  notes: GardenNotes,
  now: Date,
): GardenState {
  const stateOf = (zone: Zone): ZoneState => {
    const here = jobs.filter((j) => zonesOf(j.service_type).includes(zone));
    const ordered = here.some(
      (j) => !["completed", "cancelled", "draft"].includes(j.status),
    );
    const dates = here
      .filter((j) => j.status === "completed")
      .map((j) => ({ at: doneOn(j, now), by: "helper" as const }));
    const self = notes.done[zone];
    const newest = [
      ...dates,
      ...(self ? [{ at: self, by: "self" as const }] : []),
    ]
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .at(0);
    const none = notes.none.includes(zone) && !ordered;
    const growth = ordered
      ? 1
      : none || !newest || (zone === "leaves" && leavesGone(now))
        ? 0
        : growthSince(zone, new Date(newest.at), now);
    return {
      growth,
      last: newest?.at ?? null,
      by: newest?.by ?? null,
      ordered,
      none,
      due: !ordered && !none && growth >= DUE && !pointless(zone, now),
    };
  };
  return {
    lawn: stateOf("lawn"),
    leaves: stateOf("leaves"),
    bed: stateOf("bed"),
    hedge: stateOf("hedge"),
  };
}

/** Für die Grafik, in der Reihenfolge von ZONES */
export const visibleGrowth = (state: GardenState) =>
  ZONES.map((zone) => state[zone].growth);
