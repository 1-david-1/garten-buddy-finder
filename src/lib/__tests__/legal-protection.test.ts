import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ageOn, isYouthEligible, mentionsDangerousEquipment, youthActivityProblem, YOUTH_MACHINE_MIN_AGE } from "../hedge-rules";
import { idFactsProblem, idWatermarkText, nameMatchesId, newIdCheckCode, normalizeIdName, rectFromPoints } from "../id-check";
import { missingOperatorFields } from "../operator";
import { publicHolidayBW, youthRestDayProblem } from "../youth-calendar";
import { slotProblem } from "../booking-slots";
import { berlinWallTimeToDate } from "../berlin-time";
import { TERMS_VERSION } from "../consent-texts";

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf-8");
const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (f === "__tests__") return [];
    return statSync(p).isDirectory() ? sources(p) : /\.(ts|tsx|css)$/.test(f) ? [p] : [];
  });

describe("Jugendschutz: Maschinen", () => {
  it("Rasenmäher und Akku-/Elektrogeräte erst ab 16, auch bei unbekanntem Alter gesperrt", () => {
    expect(youthActivityProblem("rasenmähen", 15, "Rasen")).toContain("erst ab 16");
    expect(youthActivityProblem("rasenmähen", null, "Rasen")).toContain("erst ab 16");
    expect(youthActivityProblem("rasenmähen", 16, "Rasen")).toBeNull();
    expect(youthActivityProblem("heckenschnitt", 14, "Hecke", "Akku-Heckenschere vorhanden")).toContain("Handschere");
    expect(youthActivityProblem("heckenschnitt", 14, "Hecke", "mit der Handschere")).toBeNull();
    expect(youthActivityProblem("heckenschnitt", 16, "Hecke", "Akku-Heckenschere vorhanden")).toBeNull();
  });

  it("gefährliche Geräte und Chemikalien sind bei jeder Tätigkeit gesperrt", () => {
    expect(isYouthEligible("laub", "Laub", "Häcksler steht bereit")).toBe(false);
    expect(youthActivityProblem("unkraut", 17, "Unkrautvernichter sprühen")).not.toBeNull();
  });

  it("verneinte Geräte zählen nicht, andere im selben Satz schon", () => {
    expect(mentionsDangerousEquipment("Hecke, ohne Leiter erreichbar")).toBe(false);
    expect(mentionsDangerousEquipment("kein Problem, Kettensäge ist da")).toBe(true);
  });

  it("Alter am Stichtag", () => {
    expect(ageOn("2010-06-01", "2026-05-31")).toBe(15);
    expect(ageOn("2010-06-01", "2026-06-01")).toBe(16);
    expect(ageOn(null, "2026-06-01")).toBeNull();
  });

  it("App und Datenbank nutzen dieselbe Altersgrenze", () => {
    expect(read("supabase/migrations/20261224000000_legal_protection.sql")).toMatch(
      new RegExp(`youth_machine_min_age\\(\\)\\s+RETURNS INTEGER LANGUAGE sql IMMUTABLE AS \\$\\$ SELECT ${YOUTH_MACHINE_MIN_AGE} \\$\\$`),
    );
  });
});

describe("Jugendschutz: Ruhetage", () => {
  it("kennt feste und bewegliche Feiertage in Baden-Württemberg", () => {
    expect(publicHolidayBW("2027-01-06")).toBe("Heilige Drei Könige");
    expect(publicHolidayBW("2027-03-26")).toBe("Karfreitag");
    expect(publicHolidayBW("2027-05-06")).toBe("Christi Himmelfahrt");
    expect(publicHolidayBW("2027-05-27")).toBe("Fronleichnam");
    expect(publicHolidayBW("2027-10-31")).toBeNull(); // Reformationstag gilt in BW nicht
    expect(youthRestDayProblem("2027-04-18")).toContain("sonntags");
    expect(youthRestDayProblem("2027-04-13")).toBeNull();
  });

  it("Buchung am Feiertag: für Jugendliche gesperrt, für Erwachsene möglich", () => {
    const start = berlinWallTimeToDate(2027, 5, 6, 10, 0);
    const now = new Date("2027-05-01T08:00:00Z");
    const info = { busy: [], blocked: [], unavailableUntil: null };
    expect(slotProblem({ ...info, isYouth: true }, start, 60, now)).toContain("Feiertagen");
    expect(slotProblem({ ...info, isYouth: false }, start, 60, now)).toBeNull();
  });
});

describe("Ausweisprüfung", () => {
  it("Prüfcode ist zufällig und ohne leicht verwechselbare Zeichen", () => {
    const codes = Array.from({ length: 200 }, () => newIdCheckCode());
    expect(new Set(codes).size).toBeGreaterThan(195);
    for (const c of codes) expect(c).toMatch(/^GM-[ACDEFGHJKMNPQRTUVWXYZ234679]{3}-[ACDEFGHJKMNPQRTUVWXYZ234679]{3}$/);
  });

  it("Namen werden trotz Umlaut, Akzent und Zweitname erkannt, andere Personen nicht", () => {
    expect(normalizeIdName("Jörg  Müller-Weiß")).toBe(normalizeIdName("JOERG MUELLER WEISS"));
    expect(nameMatchesId("Zoé Müller", "ZOE ANNA MUELLER")).toBe(true);
    expect(nameMatchesId("Tom Müller", "Zoe Anna Müller")).toBe(false);
    expect(nameMatchesId("Müller", "Tom Müller")).toBe(false);
    expect(nameMatchesId("Tom M.", "Tom Müller")).toBe(true);
    expect(nameMatchesId("Tom K.", "Tom Müller")).toBe(false);
  });

  it("der Server rechnet Alter, Gültigkeit und Geburtsdatum selbst nach", () => {
    const ok = { name: "Tom Müller", birthdate: "2008-12-24", expires: "2026-12-24" };
    const profile = { name: "Tom Müller", birthdate: "2008-12-24" };
    const today = "2026-12-24";
    expect(idFactsProblem(ok, profile, "adult", today)).toBeNull();
    expect(idFactsProblem({ ...ok, birthdate: "2008-12-25" }, { ...profile, birthdate: null }, "adult", today)).toContain("18");
    expect(idFactsProblem({ ...ok, expires: "2026-12-23" }, profile, "adult", today)).toContain("abgelaufen");
    expect(idFactsProblem({ ...ok, birthdate: "2000-01-01" }, profile, "adult", today)).toContain("Geburtsdatum");
    expect(idFactsProblem(ok, profile, "youth", today)).toContain("13 und 17");
    expect(idFactsProblem({ ...ok, birthdate: "2012-01-01" }, { name: "Tom Müller", birthdate: "2012-01-01" }, "youth", today)).toBeNull();
  });

  it("jede Kopie trägt den Vermerk KOPIE mit Zweck und Datum", () => {
    expect(idWatermarkText(new Date("2026-12-24T10:00:00Z"))).toBe("KOPIE – nur für GreenMatch – 24.12.2026");
  });

  it("Schwärzungsfelder bleiben im Bild, Tippen ohne Ziehen zählt nicht", () => {
    expect(rectFromPoints({ x: 0.5, y: 0.5 }, { x: -1, y: 2 })).toEqual({ x: 0, y: 0.5, w: 0.5, h: 0.5 });
    expect(rectFromPoints({ x: 0.5, y: 0.5 }, { x: 0.501, y: 0.6 })).toBeNull();
  });

  it("das Kind reicht keinen Ausweis der Eltern ein", () => {
    const src = read("src/lib/youth-verification.functions.ts");
    expect(src).toContain('YOUTH_SUBMIT_KEYS = ["consent", "child_id_front"]');
    expect(src).toContain("guardian_id_not_verified");
  });
});

describe("Rechtstexte", () => {
  const all = sources(resolve(process.cwd(), "src"));

  it("keine pauschalen Haftungsausschlüsse und keine Behauptung, GreenMatch verwahre Geld", () => {
    for (const f of all) {
      const text = readFileSync(f, "utf-8");
      expect(text, f).not.toMatch(/können und werden\s+wir nicht für Sach-/);
      expect(text, f).not.toMatch(/Geld liegt[^.]*Treuhand/);
      expect(text, f).not.toContain("cannot and will not cover");
    }
  });

  it("keine Schriften oder Bilder von fremden Servern", () => {
    for (const f of all) expect(readFileSync(f, "utf-8"), f).not.toMatch(/fonts\.(googleapis|gstatic)\.com|images\.unsplash\.com/);
  });

  it("Haftungsklausel nimmt die Fälle aus, die man nicht ausschließen darf (§ 309 Nr. 7 BGB)", () => {
    const terms = read("src/routes/nutzungsbedingungen.tsx").replace(/\s+/g, " ");
    for (const w of ["Vorsatz und grober Fahrlässigkeit", "Leben, Körper oder Gesundheit", "Produkthaftungsgesetz", "wesentliche Vertragspflicht"]) {
      expect(terms).toContain(w);
    }
    expect(terms).toContain('id="widerspruch"');
    expect(TERMS_VERSION).toBeTruthy();
  });

  it("fehlende Betreiberangaben werden erkannt", () => {
    const empty = { name: "", street: " ", city: "", email: "a@b.de", databaseRegion: "" };
    expect(missingOperatorFields(empty)).toEqual(["Name", "Straße und Hausnummer", "PLZ und Ort", "Server-Region der Datenbank"]);
  });
});
