import { zonesOf } from "@/lib/garden-work";

/*
 * Die Übersicht ist der eigene Garten: Jeder laufende Auftrag hängt als Schild an dem, was bearbeitet wird, und was
 * erledigt ist, sieht gepflegt aus.
 */

type Job = { id: string; service_type: string; status: string };

/** Zuerst, wo der Auftraggeber dran ist, dann nach Termin. */
export function sortJobs<
  T extends { urgent: boolean; scheduled_at: string | null },
>(jobs: T[]): T[] {
  const time = (j: T) =>
    j.scheduled_at ? new Date(j.scheduled_at).getTime() : Infinity;
  return [...jobs].sort((a, b) =>
    a.urgent !== b.urgent
      ? Number(b.urgent) - Number(a.urgent)
      : time(a) === time(b)
        ? 0
        : time(a) - time(b),
  );
}

/** Wo im Bild das Schild hängt, in Prozent (Mitte der Unterkante) */
export const SPOTS = {
  leaves: { left: 20, top: 29, tilt: -3 },
  lawn: { left: 48, top: 61, tilt: 2 },
  bed: { left: 34, top: 88, tilt: -2 },
  hedge: { left: 80, top: 70, tilt: 3 },
  tree: { left: 79, top: 33, tilt: -2 },
  house: { left: 54, top: 14, tilt: 2 },
} as const;
type Spot = keyof typeof SPOTS;

function spotOf(service: string): Spot {
  const zones = zonesOf(service);
  if (zones.length === 1) return zones[0];
  return service === "baumpflege" ? "tree" : "house";
}

/** Ein Schild je Stelle: der erste Auftrag dort (jobs ist schon sortiert) und wie viele noch dazukommen. */
export function jobSigns<T extends Job>(jobs: T[]) {
  const signs = new Map<
    Spot,
    { job: T; more: number; left: number; top: number; tilt: number }
  >();
  for (const job of jobs) {
    const spot = spotOf(job.service_type);
    const sign = signs.get(spot);
    if (sign) sign.more++;
    else signs.set(spot, { job, more: 0, ...SPOTS[spot] });
  }
  return [...signs.values()];
}
