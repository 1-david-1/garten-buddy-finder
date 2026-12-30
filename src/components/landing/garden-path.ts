/**
 * Der Weg des Helfers durch den Garten, in Metern im 3D-Modell: x nach rechts, z nach vorn, Blickrichtung in Grad
 * (0 nach vorn, 90 nach rechts, 180 nach hinten). Er harkt das Laub zusammen und lädt es in die Schubkarre, mäht jede Stelle
 * selbst, harkt das Beet, schneidet die Hecke und geht zum Schluss zum Kunden.
 * Aus dem Weg folgt auch, wann welche Stelle im Garten an der Reihe ist (workPlan).
 */

export type Task = "mow" | "walk" | "leaves" | "load" | "carry" | "rake" | "hedge";
type Mark = "leave" | "leaves" | "load" | "back" | "again" | "fetch" | "carry" | "rake" | "hedge" | "home";
/** mark benennt den Abschnitt, der zu diesem Halt führt; length ist seine Länge, wenn der Helfer dabei fast auf der Stelle bleibt. */
type Stop = [x: number, z: number, heading: number, task?: Task, mark?: Mark, length?: number];

/** Abstand vom Helfer zur Mitte des Mähers und Maße der Mähfläche */
export const REACH = 1.12;
const DECK = { half: 0.45, back: 0.33, front: 0.33 };

const STOPS: Stop[] = [
  // Vorn links herein, der Mäher bleibt erst einmal stehen
  [-6.3, 5.3, 180],
  [-6.3, 2, 180],
  // Harke holen, das Laub auf der Terrasse rückwärts gehend zusammenziehen und aufladen
  [-5, 0.95, 125, "walk", "leave"],
  [-2.3, -1, 125, "walk"],
  [-4.5, -0.7, 90, "leaves", "leaves"],
  [-4.55, -0.95, 0, "load", "load", 6],
  [-4.35, 0.6, 0, "walk", "back"],
  [-6.3, 2, 305, "walk"],
  // Weiter am Haus entlang und vor der Terrasse vorbei
  [-6.3, -0.25, 180, "mow", "again"],
  [-6.3, 0.83, 180],
  [-6.2, 0.83, 90],
  [-0.6, 0.83, 90],
  [-0.5, 0.1, 180],
  // Hinten außen herum, zwischen Zaun und Sitzgruppe durch
  [-0.5, -3.75, 180],
  [-0.2, -4.6, 90],
  [3.5, -4.6, 90],
  [4.65, -4.3, 0],
  [4.65, -2.35, 0],
  [4, -1.6, -90],
  // Kurz hinein zwischen Sitzgruppe und Baum
  [2.95, -1.6, -90],
  [2.95, -1.6, -180],
  [2.95, -2.7, -180],
  [2.95, -1.6, -180],
  [2.95, -1.6, -90],
  // Bahn für Bahn nach vorn
  [0.65, -1.6, -90],
  [0.3, -0.75, 90],
  [3.9, -0.75, 90],
  [4.1, 0.1, -90],
  [0.65, 0.1, -90],
  [0.3, 0.95, 90],
  [3.9, 0.95, 90],
  [4.1, 1.8, -90],
  [-5.3, 1.8, -90],
  [-5.6, 2.67, 90],
  [3.9, 2.67, 90],
  [4.1, 3.53, -90],
  [-5.3, 3.53, -90],
  // Die Ecke neben dem Beet, dort bleibt der Mäher stehen
  [-6.3, 4.35, 90],
  [-4.6, 4.35, 90],
  [-4.35, 4.98, -90],
  [-4.7, 4.98, -90],
  // Harke von der Hauswand holen, Beet, Hecke, dann zum Kunden
  [-4.35, -0.85, 180, "walk", "fetch"],
  [-2.5, 3.5, 25, "carry", "carry"],
  [4.5, 3.42, 0, "rake", "rake"],
  [4.75, -2.8, 104, "hedge", "hedge"],
  [-1, 1.3, 305, "walk", "home"],
];
/** Hier steht der Mäher während der Laubarbeit und nach dem Mähen. */
export const WAITING = { x: -6.3, z: 2 - REACH };
export const PARKED = { x: -4.7 - REACH, z: 4.98 };
/** Laub: so viele Züge mit der Harke, abwechselnd hinten und vorn, und so weit vor dem Helfer landet es. */
export const STROKES = 10;
export const PILE_AHEAD = 0.78;
/** So weit greift die Harke vor den Helfer nach rechts. */
const RAKE = 0.5;
/** Hecke: Bereich, der geschnitten wird, von vorn nach hinten */
export const HEDGE = { front: 5.65, back: -3.7 };

const rad = (deg: number) => (deg * Math.PI) / 180;
/** Kürzester Dreh; bei einer Kehrtwende immer mit dem Mäher vorn herum */
const turn = (from: number, to: number) => {
  const d = ((((to - from) % 360) + 540) % 360) - 180;
  return Math.abs(d) === 180 ? to - from : d;
};

const LEGS = STOPS.slice(1).map(([x, z, heading, task = "mow", mark, length], i) => {
  const [x0, z0, before, taskBefore = "mow"] = STOPS[i];
  const way = Math.hypot(x - x0, z - z0);
  const mows = task === "mow" && taskBefore === "mow";
  const h0 = mows ? before : heading;
  const spin = mows ? turn(h0, heading) : 0;
  const forward = (x - x0) * Math.sin(rad(h0)) + (z - z0) * Math.cos(rad(h0));
  const back = task === "mow" && !spin && forward < 0;
  return { x0, z0, h0, x, z, spin, task, mark, back, length: length ?? Math.max(way, Math.abs(rad(spin)) * REACH * 0.5) };
});

/** Länge des ganzen Wegs */
export const WAY = LEGS.reduce((sum, leg) => sum + leg.length, 0);
/** Beginn der benannten Abschnitte */
export const STARTS = LEGS.reduce(
  (all, leg, i) => (leg.mark ? { ...all, [leg.mark]: LEGS.slice(0, i).reduce((sum, l) => sum + l.length, 0) } : all),
  {} as Record<Mark, number>,
);

/** Wo ist der Helfer nach s Metern, wohin schaut er, was tut er? steps zählt die Meter für seine Schritte. */
export function helperAt(s: number) {
  let rest = Math.min(WAY, Math.max(0, s));
  let steps = 0;
  for (const [i, leg] of LEGS.entries()) {
    if (rest <= leg.length || i === LEGS.length - 1) {
      const u = Math.min(1, rest / leg.length);
      return {
        x: leg.x0 + (leg.x - leg.x0) * u,
        z: leg.z0 + (leg.z - leg.z0) * u,
        heading: leg.h0 + leg.spin * u,
        task: leg.task,
        turning: leg.spin !== 0,
        steps: steps + (leg.back ? -rest : rest),
        u,
      };
    }
    rest -= leg.length;
    steps += leg.back ? -leg.length : leg.length;
  }
  throw new Error("Der Weg ist leer.");
}

/** Raster über dem Garten: 280 mal 220 Felder zu je 5 cm */
export const GRID = { x0: -7, z0: -5.5, cell: 0.05, w: 280, h: 220 };

/** Was im Garten für sich bearbeitet werden kann: Rasen, Laub auf der Terrasse, Beet, Hecke */
export type Zone = "lawn" | "leaves" | "bed" | "hedge";
export function zoneAt(x: number, z: number): Zone {
  if (x > -5.7 && x < -1 && z < 0.35) return "leaves";
  if (x > 5.25) return "hedge";
  return x > -2.95 && z > 3.98 ? "bed" : "lawn";
}

/**
 * Für jedes Feld: nach wie vielen Metern Weg es gemäht oder geharkt ist, und in welche Richtung zuletzt gemäht wurde.
 * Felder, an die der Mäher nicht herankommt (unter dem Tisch, an Kanten), richten sich nach dem nächsten gemähten Feld.
 */
export function workPlan() {
  const { x0, z0, cell, w, h } = GRID;
  const at = new Float32Array(w * h).fill(-1);
  const heading = new Float32Array(w * h);
  for (let s = 0; s < STARTS.fetch; s += 0.04) {
    const p = helperAt(s);
    if (p.task !== "mow") continue;
    const dx = Math.sin(rad(p.heading));
    const dz = Math.cos(rad(p.heading));
    const mx = p.x + dx * REACH;
    const mz = p.z + dz * REACH;
    const size = 0.6;
    for (let j = Math.max(0, Math.floor((mz - size - z0) / cell)); j < Math.min(h, (mz + size - z0) / cell); j++) {
      for (let i = Math.max(0, Math.floor((mx - size - x0) / cell)); i < Math.min(w, (mx + size - x0) / cell); i++) {
        const x = x0 + (i + 0.5) * cell - mx;
        const z = z0 + (j + 0.5) * cell - mz;
        const along = x * dx + z * dz;
        if (along < -DECK.back || along > DECK.front || Math.abs(x * dz - z * dx) > DECK.half) continue;
        const f = j * w + i;
        if (at[f] < 0) at[f] = s;
        heading[f] = p.heading;
      }
    }
  }
  const trimming = STARTS.home - STARTS.hedge;
  const [begin, end] = [helperAt(STARTS.leaves).x, helperAt(STARTS.load).x];
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * cell;
      const z = z0 + (j + 0.5) * cell;
      const f = j * w + i;
      const zone = zoneAt(x, z);
      if (zone === "leaves") {
        // An der Hauswand lehnt die Harke, bis der Helfer sie nimmt. Davor liegt Laub, das er Zug um Zug wegharkt.
        const side = z < -0.85 ? 0 : 1;
        const passed = ((begin - (x - 1.15)) / (begin - end)) * STROKES;
        const stroke = Math.min(STROKES - 2 + side, Math.max(side, side + 2 * Math.ceil((passed - 1 - side) / 2)));
        const wall = z < -1.75 || (z < -1.2 && x > -2.6 && x < -1.9);
        at[f] = STARTS.leaves + (wall ? -0.3 : ((stroke + 0.3) / STROKES) * (STARTS.load - STARTS.leaves));
      } else if (zone === "hedge") at[f] = STARTS.hedge + trimming * Math.min(1, Math.max(0, (HEDGE.front - z) / (HEDGE.front - HEDGE.back)));
      else if (zone === "bed") at[f] = STARTS.rake + (STARTS.hedge - STARTS.rake) * Math.min(1, Math.max(0, (x - RAKE + 2.5) / 7));
    }
  }
  // Übrige Felder vom Rand der bearbeiteten her auffüllen
  let edge = [...at.keys()].filter((f) => at[f] >= 0);
  while (edge.length) {
    const next: number[] = [];
    for (const f of edge) {
      const i = f % w;
      for (const g of [i > 0 ? f - 1 : -1, i < w - 1 ? f + 1 : -1, f - w, f + w]) {
        if (g < 0 || g >= w * h || at[g] >= 0) continue;
        at[g] = at[f];
        heading[g] = heading[f];
        next.push(g);
      }
    }
    edge = next;
  }
  return { at, heading };
}
