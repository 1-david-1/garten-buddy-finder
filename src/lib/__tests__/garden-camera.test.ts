import { describe, expect, it } from "vitest";
import { between, onScreen, rays, reach, turned, within, type Camera } from "@/lib/garden-camera";

const camera: Camera = { eye: [3, 2, 8], look: [0, 1, 0], fov: 50 };

describe("onScreen und rays rechnen gleich", () => {
  it("der Blickpunkt liegt in der Mitte", () => {
    const p = onScreen(camera, 1.4, camera.look)!;
    expect(p.x).toBeCloseTo(0.5);
    expect(p.y).toBeCloseTo(0.5);
  });

  it("der Blickstrahl durch den berechneten Bildpunkt trifft den Punkt wieder", () => {
    const point = [-1.5, 0.4, 2] as const;
    for (const aspect of [0.7, 1, 1.8]) {
      const { x, y, distance } = onScreen(camera, aspect, point)!;
      const m = rays(camera, aspect);
      const nx = x * 2 - 1;
      const ny = 1 - y * 2;
      const hit = [0, 1, 2].map(
        (i) => camera.eye[i] + (m[i] * nx + m[3 + i] * ny + m[6 + i]) * distance,
      );
      hit.forEach((v, i) => expect(v).toBeCloseTo(point[i], 5));
    }
  });

  it("was hinter der Kamera liegt, ist nicht im Bild", () => {
    expect(onScreen(camera, 1, [6, 2, 16])).toBeNull();
  });
});

describe("Bewegung", () => {
  it("dreht den Kopf nach rechts", () => {
    const right = turned(camera, 10);
    expect(onScreen(right, 1, camera.look)!.x).toBeLessThan(0.5);
    expect(right.eye).toEqual(camera.eye);
  });
  it("fährt vom einen Blick zum anderen", () => {
    const other = { eye: [5, 2, 4], look: [1, 1, 0], fov: 40 } as const;
    expect(between(camera, other, 0)).toEqual(camera);
    expect(between(camera, other, 1)).toEqual(other);
  });
});

describe("within: man schaut nie über den Rand des Rundbilds hinaus", () => {
  const range = { from: -60, to: 40, bottom: -0.8 };
  it("lässt einen Blick in Ruhe, der ganz im Bild liegt", () => {
    const small = { ...camera, look: [0, 1.6, 0], fov: 30 } as const;
    expect(within(small, 1, range)).toEqual(small);
  });
  it.each([
    ["zu weit rechts", { ...camera, look: [12, 1, 4] }],
    ["zu weit links", { ...camera, look: [-9, 1, 6] }],
    ["zu weit offen", { ...camera, fov: 110 }],
    ["zu weit unten", { ...camera, look: [1, 0, 5] }],
  ] as [string, Camera][])("%s", (_, wrong) => {
    for (const aspect of [0.7, 1, 2]) {
      const seen = reach(within(wrong, aspect, range), aspect);
      expect(seen.from).toBeGreaterThan(range.from - 0.7);
      expect(seen.to).toBeLessThan(range.to + 0.7);
      expect(seen.bottom).toBeGreaterThan(range.bottom - 0.03);
    }
  });
});
