import { describe, expect, it } from "vitest";
import {
  GRID,
  STARTS,
  WAY,
  helperAt,
  workPlan,
} from "@/components/landing/garden-path";

describe("Weg des Helfers im Garten", () => {
  it("kommt voran, ohne zu springen", () => {
    for (let s = 0.05; s <= WAY; s += 0.05) {
      const a = helperAt(s - 0.05);
      const b = helperAt(s);
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.06);
    }
  });

  it("harkt erst das Laub, mäht dann die Wiese, danach das Beet, dann die Hecke", () => {
    expect(STARTS.leaves).toBeLessThan(STARTS.load);
    expect(STARTS.again).toBeLessThan(STARTS.rake);
    expect(STARTS.rake).toBeLessThan(STARTS.hedge);
    expect(helperAt(STARTS.home - 0.1).task).toBe("hedge");
  });

  it("mäht nichts, wo der Mäher nicht gerade in der Nähe ist", () => {
    const { at } = workPlan();
    let far = 0;
    let lawn = 0;
    for (let f = 0; f < at.length; f += 7) {
      const x = GRID.x0 + ((f % GRID.w) + 0.5) * GRID.cell;
      const z = GRID.z0 + (Math.floor(f / GRID.w) + 0.5) * GRID.cell;
      expect(at[f]).toBeGreaterThanOrEqual(0);
      const besideHouse = x < -0.95 && z < 0.4;
      const bedOrHedge = x > 5.2 || (x > -2.95 && z > 3.98);
      if (besideHouse || bedOrHedge) continue;
      lawn++;
      const p = helperAt(at[f]);
      const rad = (p.heading * Math.PI) / 180;
      if (
        Math.hypot(
          p.x + Math.sin(rad) * 1.12 - x,
          p.z + Math.cos(rad) * 1.12 - z,
        ) > 0.7
      )
        far++;
    }
    // Nur unter Tisch und Baum und an den Rändern kommt der Mäher nicht ganz heran.
    expect(far / lawn).toBeLessThan(0.12);
  });
});
