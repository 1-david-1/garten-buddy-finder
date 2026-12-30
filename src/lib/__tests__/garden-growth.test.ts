import { describe, expect, it } from "vitest";
import {
  EMPTY_NOTES,
  gardenState,
  growthSince,
  isGardenNotes,
  resting,
  visibleGrowth,
} from "@/lib/garden-growth";

const day = (s: string) => new Date(`${s}T12:00:00Z`);
const job = (
  service_type: string,
  status: string,
  scheduled_at: string | null,
  updated_at = "2027-01-01T12:00:00Z",
) => ({ service_type, status, scheduled_at, updated_at });

describe("growthSince: wächst langsam und stetig, je nach Jahreszeit", () => {
  it("nimmt im Sommer jeden Tag etwas zu, bis alles verwildert ist", () => {
    const at = (d: string) => growthSince("lawn", day("2027-06-01"), day(d));
    expect(at("2027-06-01")).toBe(0);
    expect(at("2027-06-05")).toBeGreaterThan(0);
    expect(at("2027-06-10")).toBeGreaterThan(at("2027-06-05"));
    expect(at("2027-08-30")).toBe(1);
  });
  it("lässt den Rasen im Winter ruhen", () => {
    expect(growthSince("lawn", day("2026-11-15"), day("2027-02-20"))).toBe(0);
  });
  it("lässt Laub nur im Herbst fallen", () => {
    expect(growthSince("leaves", day("2027-04-01"), day("2027-08-20"))).toBe(0);
    expect(growthSince("leaves", day("2027-10-05"), day("2027-11-05"))).toBe(1);
  });
  it("lässt die Hecke viel langsamer wachsen als den Rasen", () => {
    const span = [day("2027-05-01"), day("2027-05-15")] as const;
    expect(growthSince("hedge", ...span)).toBeLessThan(
      growthSince("lawn", ...span) / 3,
    );
  });
  it("kommt mit Daten in der Zukunft und sehr alten zurecht", () => {
    expect(growthSince("lawn", day("2028-01-01"), day("2027-06-01"))).toBe(0);
    expect(growthSince("lawn", day("1990-01-01"), day("2027-06-01"))).toBe(1);
  });
  it("weiß, wann etwas ruht", () => {
    expect(resting("lawn", day("2027-01-10"))).toBe(true);
    expect(resting("lawn", day("2027-06-10"))).toBe(false);
  });
});

describe("gardenState", () => {
  const now = day("2027-06-30");

  it("behauptet nichts, wo nichts bekannt ist", () => {
    const { lawn } = gardenState([], EMPTY_NOTES, now);
    expect(lawn).toMatchObject({ growth: 0, last: null, due: false });
  });
  it("rechnet ab dem Termin des erledigten Auftrags", () => {
    const state = gardenState(
      [job("rasenmähen", "completed", "2027-06-01T09:00:00Z")],
      EMPTY_NOTES,
      now,
    );
    expect(state.lawn).toMatchObject({ due: true, by: "helper" });
    expect(state.hedge.last).toBeNull();
  });
  it("nimmt die spätere Angabe: selbst gemäht setzt den Rasen zurück", () => {
    const state = gardenState(
      [job("rasenmähen", "completed", "2027-06-01T09:00:00Z")],
      { done: { lawn: "2027-06-29T12:00:00Z" }, none: [] },
      now,
    );
    expect(state.lawn).toMatchObject({ due: false, by: "self" });
    expect(state.lawn.growth).toBeLessThan(0.1);
  });
  it("zeigt Beauftragtes als fällig, erinnert aber nicht noch einmal", () => {
    const state = gardenState(
      [
        job("heckenschnitt", "completed", "2026-05-01T09:00:00Z"),
        job("heckenschnitt", "assigned", "2027-07-05T09:00:00Z"),
      ],
      EMPTY_NOTES,
      now,
    );
    expect(state.hedge).toMatchObject({ growth: 1, ordered: true, due: false });
  });
  it("nimmt bei einem Termin in der Zukunft den Tag des Abschlusses", () => {
    const state = gardenState(
      [
        job(
          "laub",
          "completed",
          "2027-12-01T09:00:00Z",
          "2027-06-20T12:00:00Z",
        ),
      ],
      EMPTY_NOTES,
      now,
    );
    expect(state.leaves.last).toBe("2027-06-20T12:00:00Z");
  });
  it("erinnert nie an etwas, das es im Garten nicht gibt", () => {
    const state = gardenState(
      [job("rasenmähen", "completed", "2027-04-01T09:00:00Z")],
      { done: {}, none: ["lawn"] },
      now,
    );
    expect(state.lawn).toMatchObject({ none: true, due: false, growth: 0 });
  });
  it("erinnert im Winter an Hecke und liegendes Laub, aber nicht an den Rasen", () => {
    const old = "2026-04-10T09:00:00Z";
    const state = gardenState(
      ["rasenmähen", "heckenschnitt", "laub", "blumenbeete"].map((s) =>
        job(s, "completed", old),
      ),
      EMPTY_NOTES,
      day("2027-01-10"),
    );
    expect(state.hedge.due).toBe(true);
    expect(state.leaves.due).toBe(true);
    expect(state.lawn.due).toBe(false);
    expect(state.bed.due).toBe(false);
  });
  it("spricht im Sommer nicht vom Laub des letzten Winters", () => {
    const state = gardenState([job("laub", "completed", "2026-12-01T09:00:00Z")], EMPTY_NOTES, day("2027-06-20"));
    expect(state.leaves).toMatchObject({ growth: 0, due: false });
  });
  it("übergibt der Grafik die Werte in fester Reihenfolge", () => {
    const state = gardenState([job("laub", "open", null)], EMPTY_NOTES, now);
    expect(visibleGrowth(state)).toEqual([0, 1, 0, 0]);
  });
});

describe("isGardenNotes", () => {
  it("verwirft kaputte Angaben aus dem Browser", () => {
    expect(isGardenNotes(EMPTY_NOTES)).toBe(true);
    for (const bad of [
      null,
      {},
      { done: { lawn: "quatsch" }, none: [] },
      { done: {}, none: ["pool"] },
    ]) {
      expect(isGardenNotes(bad)).toBe(false);
    }
  });
});
