import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/*
 * Rückfragen ("Zahlung bestätigen?", "Auftrag stornieren?") öffnen sich aus einem Fenster heraus. Liegen sie tiefer als
 * das Fenster, sieht man sie nicht und kann nichts bestätigen.
 */
const layers = (file: string) =>
  [
    ...readFileSync(`src/components/ui/${file}.tsx`, "utf8").matchAll(
      /\bz-\[?(\d+)\]?/g,
    ),
  ].map((m) => Number(m[1]));

describe("Reihenfolge der Fenster", () => {
  it("eine Rückfrage liegt über jedem normalen Fenster", () => {
    expect(Math.min(...layers("alert-dialog"))).toBeGreaterThan(
      Math.max(...layers("dialog")),
    );
  });
});
