import {
  FILM,
  HOME,
  REFERENCE,
  arrange,
  guest,
  helper,
  pile,
  smooth,
  things,
  type Figure,
  type View,
} from "@/components/landing/garden-film";
import {
  GRID,
  STARTS,
  workPlan,
  zoneAt,
  type Zone,
} from "@/components/landing/garden-path";

/*
 * Der Garten der Startseite, aber mit genau der Arbeit, die beauftragt ist: Beim Heckenschnitt wird nur die Hecke
 * geschnitten, beim Rasenmähen nur der Rasen gemäht. Alles andere bleibt, wie es ist, und es steht kein Werkzeug herum,
 * das nicht dazugehört.
 */

/** Stellen der Geschichte: 0 niemand da, dann ist der Helfer angekommen, fertig mit der Arbeit, bezahlt. */
export const ARRIVED = 1;
export const FINISHED = 2.4;
export const PAID = 3;
const WORKED = 2;

type Way = [from: number, to: number][];
type Work = {
  zones: Zone[];
  /** Abschnitte des Gartenfilms, in denen genau diese Arbeit zu sehen ist */
  way: Way;
  /** Was davon außer dem Helfer zu sehen sein darf */
  tools: RegExp;
};

const NOTHING = /^$/;
const WORK: Record<string, Work> = {
  rasenmähen: {
    zones: ["lawn"],
    way: [
      [0, STARTS.leave],
      [STARTS.again, STARTS.fetch],
    ],
    tools: /^mower/,
  },
  laub: {
    zones: ["leaves"],
    way: [[STARTS.leaves, STARTS.back]],
    tools: /^(pile|barrow|leanWall)/,
  },
  blumenbeete: {
    zones: ["bed"],
    way: [[STARTS.rake, STARTS.hedge]],
    tools: NOTHING,
  },
  heckenschnitt: {
    zones: ["hedge"],
    way: [[STARTS.hedge, STARTS.home]],
    tools: NOTHING,
  },
  gartendesign: {
    zones: ["lawn", "leaves", "bed", "hedge"],
    way: [[0, STARTS.home]],
    tools: /./,
  },
};
WORK["unkraut"] = WORK["blumenbeete"];
/** Für Bäume, Bewässerung und Sonstiges gibt es im Garten nichts zu verändern: Der Helfer ist da, der Garten bleibt. */
const OTHER: Work = { zones: [], way: [], tools: NOTHING };

const workOf = (service: string) => WORK[service] ?? OTHER;
export const zonesOf = (service: string): Zone[] => workOf(service).zones;

/** Jenseits jeder Stelle im Film */
const NEVER = 400;
const BEFORE = -1;

/** Wann ist jedes Feld bearbeitet? due bekommt den Bereich und den Zeitpunkt aus dem ganzen Film. */
function planFor(due: (zone: Zone, at: number) => number) {
  return workPlan().at.map((at, f) => {
    const x = GRID.x0 + ((f % GRID.w) + 0.5) * GRID.cell;
    const z = GRID.z0 + (Math.floor(f / GRID.w) + 0.5) * GRID.cell;
    // Das Gras am Fuß der Hecke gehört zum Rasen. Die Hecke selbst wird nicht über den Boden, sondern über trimmed geschnitten.
    const zone = zoneAt(x, z);
    return due(zone === "hedge" ? "lawn" : zone, at);
  });
}

type Point = Figure["at"];
const GATE = { from: { x: -6.3, z: 5.3 }, to: { x: -6.3, z: 3.1 } };
/** Auf der Terrasse neben der Tür */
const TERRACE: Point = { x: -1.8, z: 0.05 };
/** Dort arbeitet er, wenn sich am Garten nichts ändert: bei der Sitzgruppe unter dem Baum */
const TREE: Point = { x: 2.6, z: -0.6 };
const STRIDE = 1.08;

const between = (a: Point, b: Point, u: number): Point => ({
  x: a.x + (b.x - a.x) * u,
  z: a.z + (b.z - a.z) * u,
});
const standing = (at: Point, alpha: number): Figure => ({
  id: "done",
  at,
  reference: HOME,
  alpha,
});
const walking = (heading: number, a: Point, b: Point, u: number) => {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const step = Math.floor(((u * length) / STRIDE) * 8) % 8;
  return {
    id: `walk${heading}-${step}`,
    at: between(a, b, u),
    reference: REFERENCE,
  };
};

/** Vom Gartenrand herein, dann steht er bereit. Gearbeitet wird noch nichts. */
function arriving(u: number): Figure[] {
  if (u <= 0) return [];
  const there = smooth(0.92, 1, u);
  return [
    {
      ...walking(180, GATE.from, GATE.to, Math.min(1, u)),
      alpha: smooth(0, 0.25, u) * (1 - there),
    },
    standing(GATE.to, there),
  ];
}

/** Von der Arbeit zur Terrasse. Wo es keine passende Gehrichtung gibt, wird übergeblendet. */
function returning(from: Point, u: number): Figure[] {
  const heading =
    ((Math.atan2(TERRACE.x - from.x, TERRACE.z - from.z) * 180) / Math.PI +
      360) %
    360;
  const side = [0, 125, 180, 305].find((h) => Math.abs(h - heading) < 28);
  if (side === undefined)
    return [
      standing(from, 1 - smooth(0, 0.5, u)),
      standing(TERRACE, smooth(0.4, 0.9, u)),
    ];
  const there = smooth(0.9, 1, u);
  return [
    { ...walking(side, from, TERRACE, u), alpha: 1 - there },
    standing(TERRACE, there),
  ];
}

/** Der Garten für einen einzelnen Auftrag */
export function jobView(service: string): View {
  const { zones, way, tools } = workOf(service);
  const last = way.at(-1)?.[1] ?? 0;
  const total = way.reduce((sum, [from, to]) => sum + to - from, 0);
  const placeAt = (share: number) => {
    let rest = share * total;
    for (const [from, to] of way) {
      if (rest <= to - from) return from + rest;
      rest -= to - from;
    }
    return last;
  };
  const first = way[0]?.[0] ?? 0;
  const plan = planFor((zone, at) =>
    zones.includes(zone) ? Math.min(last, Math.max(first, at)) : NEVER,
  );
  const hedge = zones.includes("hedge");
  const around = (place: number) =>
    [...things(place), ...pile(place)].filter((f) => tools.test(f.id));

  const at: View["at"] = (u) => {
    if (u <= ARRIVED)
      return { way: BEFORE, trimmed: 0, figures: arrange(arriving(u)) };

    const share = Math.min(1, u - ARRIVED);
    const place = placeAt(share);
    const trimmed = hedge
      ? Math.min(
          1,
          Math.max(0, (place - STARTS.hedge) / (STARTS.home - STARTS.hedge)),
        )
      : 0;
    if (u < WORKED) {
      const begun = smooth(0, 0.06, share);
      const worker: Figure[] = way.length
        ? helper(place)
            .filter((f) => f.id !== "done")
            .map((f) => ({ ...f, alpha: begun }))
        : [standing(TREE, begun)];
      return {
        way: place,
        trimmed,
        figures: arrange([
          standing(GATE.to, 1 - begun),
          ...worker,
          ...around(place),
        ]),
      };
    }

    const from = way.length ? helper(last - 0.01)[0].at : TREE;
    const back = Math.min(1, (u - WORKED) / (FINISHED - WORKED));
    const joy = Math.max(0, (u - FINISHED) / (PAID - FINISHED));
    return {
      way: last + 1,
      trimmed,
      figures: arrange([
        ...returning(from, back),
        ...around(last + 0.01),
        ...(joy > 0 ? guest(STARTS.home + joy * (FILM + 4 - STARTS.home)) : []),
      ]),
    };
  };
  return { plan, at };
}

/**
 * Der ganze Garten für die Übersicht. live.grown (lib/garden-growth.ts) darf sich jederzeit ändern: Die Grafik liest es bei
 * jedem Bild neu.
 */
export function overviewView(
  live: { grown: number[] },
  helperComes: boolean,
): View {
  return {
    plan: planFor(() => NEVER),
    at: (u) => ({
      way: 0,
      trimmed: 0,
      grown: live.grown,
      figures: helperComes ? arrange(arriving(Math.min(1, u))) : [],
    }),
  };
}
