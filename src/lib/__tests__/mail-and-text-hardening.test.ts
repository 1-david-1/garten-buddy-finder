// Texte von Nutzern in Titeln, Profilen, Bildern und auf Fehlerseiten (Sicherheits-Durchgang 26.12.2026)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { respondToBookingSchema } from "../validation";
import { renderErrorPage } from "../error-page";

const src = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf-8");

describe("Texte von Nutzern", () => {
  it("Mails zu Verhandlungen geben den Text nur entschärft aus", () => {
    expect(src("lib/negotiations.functions.ts")).toContain("bodyLines: [escapeHtml(body)]");
  });

  it("jeder Schritt einer Verhandlung prüft, ob sie noch erlaubt ist", () => {
    const calls = src("lib/negotiations.functions.ts").match(/await assertMayNegotiate\(/g) ?? [];
    expect(calls).toHaveLength(4);
  });

  it("die Fehlerseite kommt ohne Skripte aus (sonst blockt sie die Sicherheitsregel des Browsers)", () => {
    expect(renderErrorPage()).not.toMatch(/<script|\son\w+=/i);
  });

  it("der angezeigte Termin darf mit Zeitzone kommen, wie die Datenbank ihn liefert", () => {
    const gigId = "10000000-0000-4000-8000-000000000001";
    for (const expectedScheduledAt of ["2027-01-04T09:00:00+00:00", "2027-01-04T09:00:00.123Z", null, undefined]) {
      expect(respondToBookingSchema.safeParse({ gigId, accept: true, expectedScheduledAt }).success).toBe(true);
    }
    expect(respondToBookingSchema.safeParse({ gigId, accept: true, expectedScheduledAt: "morgen" }).success).toBe(false);
  });
});
