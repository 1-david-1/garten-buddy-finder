import { describe, expect, it } from "vitest";
import {
  DEFAULT_PACE,
  learn,
  readPace,
  snapshot,
  timeLeft,
} from "@/lib/loading-progress";

const pace = [1000, 500, 500, 1000];

describe("Ladefortschritt", () => {
  it("steigt von Schritt zu Schritt und innerhalb eines Schritts, erreicht aber nie von selbst das Ende", () => {
    const seen = [0, 1, 2, 3].flatMap((step) =>
      [0, 200, 5000, 60_000].map(
        (spent) => snapshot(pace, 0, step, spent).fraction,
      ),
    );
    for (let i = 1; i < seen.length; i++)
      expect(seen[i], `Stelle ${i}`).toBeGreaterThanOrEqual(seen[i - 1]);
    expect(Math.max(...seen)).toBeLessThan(1);
  });
  it("rechnet die Restzeit aus dem laufenden und den offenen Schritten", () => {
    expect(snapshot(pace, 0, 1, 100).remainingMs).toBe(400 + 500 + 1000);
  });
  it("beginnt nach dem Anmelden bei null, obwohl die App schon läuft", () => {
    expect(snapshot(pace, 1, 1, 0).fraction).toBe(0);
  });
  it("gibt zu, wenn ein Schritt viel länger dauert als sonst, statt weiter eine Zeit zu versprechen", () => {
    expect(timeLeft(snapshot(pace, 0, 3, 900))).toEqual({ kind: "soon" });
    expect(timeLeft(snapshot(pace, 0, 0, 0))).toEqual({
      kind: "seconds",
      seconds: 3,
    });
    expect(timeLeft(snapshot(pace, 0, 2, 9000))).toEqual({ kind: "slow" });
  });
  it("lernt aus gemessenen Zeiten, ohne dass ein Ausreißer alles bestimmt", () => {
    expect(learn(1000, 2000)).toBe(1300);
    expect(learn(1000, 600_000)).toBeLessThan(6000);
    expect(learn(1000, 0)).toBeGreaterThan(0);
  });
  it.each([null, "", "kaputt", "[1,2]", '["a",1,1,1]', "[1,1,1,-5]", "{}"])(
    "nimmt bei unbrauchbarem Speicher %s die Vorgabe",
    (raw) => {
      expect(readPace(raw)).toEqual(DEFAULT_PACE);
    },
  );
});
