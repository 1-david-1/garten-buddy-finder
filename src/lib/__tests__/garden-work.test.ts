import { describe, expect, it } from "vitest";
import { GRID, zoneAt, type Zone } from "@/components/landing/garden-path";
import { SERVICE_TYPES } from "@/lib/service-types";
import {
  ARRIVED,
  FINISHED,
  PAID,
  jobView,
  overviewView,
  zonesOf,
} from "@/lib/garden-work";

/** Welche Bereiche sind an dieser Stelle der Geschichte vollständig bearbeitet, welche noch ganz unberührt? */
function worked(view: ReturnType<typeof jobView>, u: number) {
  const { way, trimmed } = view.at(u);
  const share: Record<Zone, [number, number]> = {
    lawn: [0, 0],
    leaves: [0, 0],
    bed: [0, 0],
    hedge: [0, 0],
  };
  view.plan.forEach((due, f) => {
    const zone = zoneAt(
      GRID.x0 + ((f % GRID.w) + 0.5) * GRID.cell,
      GRID.z0 + (Math.floor(f / GRID.w) + 0.5) * GRID.cell,
    );
    // Das Gras am Fuß der Hecke gehört zum Rasen, die Hecke selbst steckt in trimmed.
    const ground = zone === "hedge" ? "lawn" : zone;
    share[ground][1]++;
    if (due < way) share[ground][0]++;
  });
  share.hedge = [trimmed, 1];
  const done = Object.entries(share)
    .filter(([, [n, all]]) => n / all > 0.99)
    .map(([zone]) => zone);
  const untouched = Object.entries(share)
    .filter(([, [n]]) => n === 0)
    .map(([zone]) => zone);
  return { done: done.sort(), untouched: untouched.sort(), trimmed };
}

describe("jobView: nur das beauftragte Objekt wird bearbeitet", () => {
  it.each([
    ["rasenmähen", ["lawn"]],
    ["heckenschnitt", ["hedge"]],
    ["laub", ["leaves"]],
    ["blumenbeete", ["bed"]],
    ["unkraut", ["bed"]],
    ["baumpflege", []],
    ["sonstiges", []],
  ])("%s", (service, zones) => {
    const result = worked(jobView(service), PAID);
    expect(result.done).toEqual(zones);
    expect(result.untouched).toEqual(
      ["bed", "hedge", "lawn", "leaves"].filter(
        (z) => !zones.includes(z as never),
      ),
    );
    expect(result.trimmed).toBe(service === "heckenschnitt" ? 1 : 0);
  });

  it.each(SERVICE_TYPES.map((s) => s.value))(
    "%s: vor der Arbeit ist der Garten unberührt",
    (service) => {
      for (const u of [0, ARRIVED]) {
        const result = worked(jobView(service), u);
        expect(result.untouched).toHaveLength(4);
        expect(result.trimmed).toBe(0);
      }
    },
  );

  it("zeigt nur Werkzeug, das zur Arbeit gehört", () => {
    const seen = (service: string) => {
      const ids = new Set<string>();
      const view = jobView(service);
      for (let u = ARRIVED; u <= PAID; u += 0.01)
        view
          .at(u)
          .figures.forEach((f) => ids.add(f.id.replace(/[\d-].*$/, "")));
      return ids;
    };
    const hedge = seen("heckenschnitt");
    expect(hedge.has("hedge")).toBe(true);
    for (const other of [
      "push",
      "mower",
      "waiting",
      "barrow",
      "pile",
      "leavesa",
      "rake",
    ])
      expect(hedge.has(other)).toBe(false);
    const lawn = seen("rasenmähen");
    expect(lawn.has("push")).toBe(true);
    for (const other of ["hedge", "barrow", "pile", "leavesa", "rake", "load"])
      expect(lawn.has(other)).toBe(false);
    const leaves = seen("laub");
    expect(leaves.has("pile")).toBe(true);
    for (const other of ["push", "mower", "waiting", "hedge", "rake"])
      expect(leaves.has(other)).toBe(false);
  });

  it("lässt den Kunden erst nach der Bezahlung jubeln", () => {
    const cheers = (u: number) =>
      jobView("laub")
        .at(u)
        .figures.some((f) => f.id.startsWith("cheer"));
    expect(cheers(FINISHED)).toBe(false);
    expect(cheers(PAID)).toBe(true);
  });
});

describe("overviewView: der eigene Garten", () => {
  it("reicht den jeweils aktuellen Bewuchs an die Grafik weiter", () => {
    const live = { grown: [0, 0, 0, 0] };
    const view = overviewView(live, false);
    expect(view.at(0).grown).toEqual([0, 0, 0, 0]);
    live.grown = [1, 0, 0.5, 0];
    expect(view.at(0).grown).toEqual([1, 0, 0.5, 0]);
  });

  it("kennt zu jeder Leistung ihre Bereiche", () => {
    expect(zonesOf("gartendesign")).toHaveLength(4);
    expect(zonesOf("unbekannt")).toEqual([]);
  });
});
