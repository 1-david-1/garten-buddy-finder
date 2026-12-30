import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/*
 * Auf kleinen Bildschirmen scrollt der Inhalt eines Fensters. Das X muss dabei stehen bleiben, und das Menü „Mehr“ braucht überhaupt
 * eines: Sonst kommt man am Handy nicht mehr heraus.
 */
const ui = (file: string) => readFileSync(`src/components/ui/${file}.tsx`, "utf8");

describe("Aus jedem Fenster kommt man wieder heraus", () => {
  it.each(["dialog", "sheet"])("%s: Das X läuft beim Scrollen mit", (file) => {
    const source = ui(file);
    const close = source.search(/<(Dialog|Sheet)Primitive\.Close\b/);
    expect(source.slice(close - 500, close)).toMatch(/\bsticky\b/);
  });

  it("das Menü am Handy blendet das X nicht aus", () => {
    expect(ui("sidebar")).not.toContain("[&>button]:hidden");
  });
});
