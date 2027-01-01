import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  frameFor,
  HEADER,
  placeCard,
  readTourState,
  scrollNeeded,
  shouldOfferTour,
  tourAudience,
  TOURS,
  tourSteps,
  writeTourState,
  type Box,
  type Size,
} from "../app-tour";
import { dicts } from "../i18n";

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
const SOURCES = ["src/components", "src/routes"]
  .flatMap((d) => walk(resolve(process.cwd(), d)))
  .filter((f) => f.endsWith(".tsx"))
  .map((f) => readFileSync(f, "utf-8"))
  .join("\n");
const NAV = readFileSync(
  resolve(process.cwd(), "src/lib/use-app-nav.tsx"),
  "utf-8",
);
/** Die Bereiche der einfachen Ansicht: Auftraggeber, Helfer, Eltern */
const SIMPLE = ["simple-view", "helper-view", "guardian-view"]
  .map((f) =>
    readFileSync(
      resolve(process.cwd(), `src/components/simple/${f}.tsx`),
      "utf-8",
    ),
  )
  .join("\n");

/** Steht das Element irgendwo im Code? Menüpunkte bekommen ihren Namen aus dem Schlüssel des Punktes. */
function isTagged(target: string): boolean {
  if (
    SOURCES.includes(`data-tour="${target}"`) ||
    SOURCES.includes(`tour="${target}"`)
  )
    return true;
  if (target.startsWith("simple-nav-"))
    return SIMPLE.includes(`seite: "${target.slice(11)}"`);
  return target.startsWith("nav-") && NAV.includes(`key: "${target.slice(4)}"`);
}

describe("Schritte der Führung", () => {
  const all = Object.values(TOURS).flat();

  it("zeigen nur auf Elemente, die es im Code gibt", () => {
    const targets = [
      ...new Set(all.flatMap((s) => [...s.targets, ...(s.fallback ?? [])])),
    ];
    expect(targets.filter((name) => !isTagged(name))).toEqual([]);
  });

  it("haben Titel und Text in beiden Sprachen", () => {
    const keys = all.flatMap((s) => [
      s.title,
      s.text,
      ...Object.values(s.textFor ?? {}).flatMap((v) => [
        v.text,
        ...(v.title ? [v.title] : []),
      ]),
    ]);
    for (const k of keys) {
      expect(dicts.de[k], k).toBeTruthy();
      expect(dicts.en[k], k).toBeTruthy();
      expect(dicts.de[k], k).not.toBe(dicts.en[k]);
    }
  });

  it("zeigen Kunden beide Wege zum Helfer, jeden mit eigenem Schritt", () => {
    const paths = TOURS.customer.map((s) => s.path);
    expect(paths).toContain("/helpers");
    expect(paths).toContain("/create-gig");
  });

  it("sprechen Eltern mit Sie an, alle anderen mit du", () => {
    const text = (a: keyof typeof TOURS) =>
      TOURS[a].map((s) => `${dicts.de[s.title]} ${dicts.de[s.text]}`).join(" ");
    for (const a of ["guardian", "simpleParent"] as const)
      expect(text(a)).not.toMatch(/\b(du|dir|dich|deine?[mnrs]?)\b/i);
    for (const a of ["customer", "helper", "youth", "simple", "simpleHelper"] as const)
      expect(text(a)).not.toMatch(/\b(Ihnen|Ihre?[mnrs]?)\b/);
  });

  it("lassen Schritte weg, für die es auf der Elternseite nichts zu zeigen gibt", () => {
    expect(tourSteps("guardian", () => true)).toHaveLength(5);
    expect(tourSteps("guardian", () => false).map((s) => s.id)).toEqual([
      "guardian-id",
      "guardian-child",
      "guardian-again",
    ]);
  });
});

describe("Wer bekommt welche Führung?", () => {
  it("nach Rolle", () => {
    expect(tourAudience(["customer"], "customer")).toBe("customer");
    expect(tourAudience(["helper_youth"], "helper")).toBe("youth");
    expect(tourAudience(["helper_adult"], "helper")).toBe("helper");
    expect(tourAudience(["helper_pro"], "helper")).toBe("helper");
    expect(tourAudience([], "guardian")).toBe("guardian");
  });
  it("keine ohne Rolle oder für reine Admin-Konten", () => {
    expect(tourAudience([], "customer")).toBeNull();
    expect(tourAudience(["admin"], undefined)).toBeNull();
  });
});

describe("Angebot nach der Registrierung", () => {
  const now = Date.parse("2026-12-26T12:00:00Z");
  const fresh = "2026-12-26T11:00:00Z";
  const old = "2026-11-01T00:00:00Z";

  it("erscheint nach dem Einrichten und danach nie wieder", () => {
    expect(shouldOfferTour("customer", "offer", old, now)).toBe(true);
    expect(shouldOfferTour("customer", "seen", fresh, now)).toBe(false);
  });
  it("stört bestehende Konten nicht", () => {
    expect(shouldOfferTour("customer", null, old, now)).toBe(false);
    expect(shouldOfferTour("guardian", null, old, now)).toBe(false);
    expect(shouldOfferTour("guardian", null, undefined, now)).toBe(false);
  });
  it("kommt bei neuen Eltern-Konten von selbst", () => {
    expect(shouldOfferTour("guardian", null, fresh, now)).toBe(true);
    expect(shouldOfferTour(null, "offer", fresh, now)).toBe(false);
  });
});

describe("Merken im Browser", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("speichert je Nutzer", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });
    writeTourState("anna", "seen");
    expect(readTourState("anna")).toBe("seen");
    expect(readTourState("ben")).toBeNull();
    expect([...store.values()]).toEqual(["seen"]);
  });

  it("funktioniert weiter, wenn der Speicher blockiert ist", () => {
    const blocked = () => {
      throw new Error("blockiert");
    };
    vi.stubGlobal("window", {
      localStorage: { getItem: blocked, setItem: blocked },
    });
    expect(readTourState("cem")).toBeNull();
    expect(() => writeTourState("cem", "seen")).not.toThrow();
    expect(readTourState("cem")).toBe("seen");
  });
});

describe("Platz auf dem Bildschirm", () => {
  const card: Size = { width: 296, height: 230 };
  const phone: Size = { width: 320, height: 568 };
  const desktop: Size = { width: 1360, height: 800 };
  const overlaps = (a: Box, b: Box) =>
    a.left < b.left + b.width &&
    b.left < a.left + a.width &&
    a.top < b.top + b.height &&
    b.top < a.top + a.height;
  const inside = (b: Box, v: Size) =>
    b.left >= 0 &&
    b.top >= 0 &&
    b.left + b.width <= v.width &&
    b.top + b.height <= v.height;

  it("Karte verdeckt das Gezeigte nicht und bleibt im Bild", () => {
    const cases: [Box, Size][] = [
      [{ left: 260, top: 8, width: 40, height: 40 }, phone],
      [{ left: 64, top: 504, width: 64, height: 64 }, phone],
      [{ left: 16, top: 80, width: 288, height: 1200 }, phone],
      [{ left: 8, top: 200, width: 240, height: 36 }, desktop],
      [{ left: 280, top: 90, width: 1040, height: 900 }, desktop],
    ];
    for (const [target, view] of cases) {
      const frame = frameFor(target, card, view, false);
      const box = { ...placeCard(frame, card, view), ...card };
      expect(inside(box, view)).toBe(true);
      expect(overlaps(frame, box)).toBe(false);
    }
  });

  it("kürzt lange Elemente und merkt sich das", () => {
    expect(
      frameFor(
        { left: 16, top: 80, width: 288, height: 1200 },
        card,
        phone,
        false,
      ).cut,
    ).toBe(true);
    expect(
      frameFor(
        { left: 16, top: 80, width: 288, height: 60 },
        card,
        phone,
        false,
      ).cut,
    ).toBe(false);
    expect(
      frameFor({ left: 64, top: 504, width: 64, height: 64 }, card, phone, true)
        .cut,
    ).toBe(false);
  });

  it("rollt nur, wenn es nötig ist", () => {
    expect(
      scrollNeeded({ left: 16, top: 120, width: 288, height: 60 }, card, phone),
    ).toBe(0);
    expect(
      scrollNeeded({ left: 16, top: 900, width: 288, height: 60 }, card, phone),
    ).toBe(900 - 6 - HEADER);
    expect(
      scrollNeeded(
        { left: 16, top: -300, width: 288, height: 60 },
        card,
        phone,
      ),
    ).toBeLessThan(0);
  });

  it("ohne Element steht die Karte in der Mitte, am Handy unten", () => {
    expect(placeCard(null, card, desktop)).toEqual({ left: 532, top: 285 });
    expect(placeCard(null, card, phone)).toEqual({ left: 12, top: 326 });
  });
});
