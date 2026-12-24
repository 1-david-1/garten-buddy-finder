import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseInput } from "@/lib/validation";

const GENERIC = "Ungültige Eingabe. Bitte prüfe deine Angaben.";

describe("parseInput zeigt nie die englischen Standardtexte von zod", () => {
  it.each<[string, z.ZodTypeAny, unknown]>([
    ["falscher Typ", z.object({ a: z.string() }), {}],
    ["keine Eingabe", z.object({ a: z.string() }), undefined],
    ["zu kurz", z.string().min(3), "a"],
    ["zu lang", z.string().max(1), "abc"],
    ["zu klein", z.number().min(5), 1],
    ["zu groß", z.number().max(5), 9],
    ["keine Ganzzahl", z.number().int(), 1.5],
    ["unbekannte Auswahl", z.enum(["a", "b"]), "c"],
    ["keine Kennung", z.string().uuid(), "x"],
    ["kein Datum", z.string().datetime(), "x"],
    ["keine E-Mail", z.string().email(), "x"],
    ["Muster", z.string().regex(/^\d$/), "x"],
    ["unbekanntes Feld", z.object({}).strict(), { b: 1 }],
    ["Auswahl aus Typen", z.union([z.string(), z.number()]), true],
    ["eigene Regel ohne Text", z.string().refine(() => false), "x"],
    ["zu viele Einträge", z.array(z.string()).max(1), ["a", "b"]],
    ["kein Vielfaches", z.number().multipleOf(5), 3],
  ])("%s", (_name, schema, value) => expect(() => parseInput(schema, value)).toThrow(GENERIC));

  it("eigene deutsche Texte bleiben", () => {
    expect(() => parseInput(z.string().min(3, "Bitte mehr Text."), "a")).toThrow("Bitte mehr Text.");
  });
});
