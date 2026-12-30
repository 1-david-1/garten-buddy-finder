/**
 * Rechnung hinter dem Ladebildschirm: Aus dem laufenden Schritt und der Dauer früherer Starts auf diesem Gerät entstehen
 * Fortschritt und Restzeit. Der Fortschritt folgt echten Schritten; nur innerhalb eines Schritts ist er geschätzt.
 */

/** Übliche Dauer je Schritt in Millisekunden, solange dieses Gerät noch keine eigenen Werte hat */
export const DEFAULT_PACE: readonly number[] = [900, 300, 700, 900];

export interface Snapshot {
  /** 0 bis unter 1. Fertig (1) meldet nur, wer wirklich fertig ist. */
  fraction: number;
  remainingMs: number;
  /** Der laufende Schritt dauert viel länger als sonst, eine Restzeit wäre geraten. */
  slow: boolean;
}

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** first: erster Schritt dieses Starts (nach dem Anmelden ist die App schon da) · spent: Zeit im laufenden Schritt */
export function snapshot(
  pace: readonly number[],
  first: number,
  step: number,
  spent: number,
): Snapshot {
  const usual = pace[step];
  // Bis zur üblichen Dauer gleichmäßig auf 85 %, danach immer langsamer: Der Balken steht nie und läuft nie voraus.
  const part =
    spent <= usual
      ? (0.85 * spent) / usual
      : 0.85 + 0.13 * (1 - Math.exp((usual - spent) / usual));
  return {
    fraction:
      (sum(pace.slice(first, step)) + usual * part) / sum(pace.slice(first)),
    remainingMs: Math.max(0, usual - spent) + sum(pace.slice(step + 1)),
    slow: spent > usual + Math.max(2000, usual),
  };
}

export type TimeLeft =
  { kind: "seconds"; seconds: number } | { kind: "soon" } | { kind: "slow" };

export function timeLeft({ remainingMs, slow }: Snapshot): TimeLeft {
  if (slow) return { kind: "slow" };
  if (remainingMs < 1500) return { kind: "soon" };
  return { kind: "seconds", seconds: Math.round(remainingMs / 1000) };
}

/** Neue Messung einrechnen. Ein einzelner langsamer Start soll die Schätzung nicht verderben. */
export function learn(old: number, measured: number): number {
  return Math.round(old * 0.7 + Math.min(15_000, Math.max(50, measured)) * 0.3);
}

export function readPace(raw: string | null): readonly number[] {
  try {
    const list: unknown = JSON.parse(raw ?? "");
    if (
      Array.isArray(list) &&
      list.length === DEFAULT_PACE.length &&
      list.every((n) => Number.isFinite(n) && n > 0)
    )
      return list;
  } catch {
    /* unbrauchbar: Vorgabe */
  }
  return DEFAULT_PACE;
}
