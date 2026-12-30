import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { onScreen, reach, type Camera, type Vec } from "@/lib/garden-camera";
import { SCENES, entranceView, objectOf, sceneOf, sharpness, signSpot, viewAt, type SceneId } from "@/lib/garden-scenes";
import { EMPTY_VISIT, checksFor, shownWork, stopsFor, type CheckId, type Look } from "@/lib/job-walk";
import { SERVICE_TYPES } from "@/lib/service-types";

const SERVICES = SERVICE_TYPES.map((s) => s.value);
/** Handy, quadratisch, breites Handy im Querformat, Desktop */
const ASPECTS = [0.76, 1, 1.3];
const ids = Object.keys(SCENES) as SceneId[];

/** Wo das Beauftragte im Modell steht: Mitte in Metern */
const OBJECT: Record<SceneId, Vec> = {
  height: [1, 0, 2.2],
  shape: [6.1, 0.8, 1],
  area: [-3.35, 0, -0.7],
  keep: [1.1, 0.2, 4.6],
  crown: [3.75, 1.8, -3.35],
  tap: [-2.02, 0.8, -1.7],
  whole: [0, 0.5, 0],
};

/** Ein Punkt des Rundbilds, wie ihn die Kamera sieht */
function seen(scene: SceneId, camera: Camera, aspect: number, px: number, py: number) {
  const { from, to, top, bottom, w, h, eye } = SCENES[scene];
  const a = ((from + (px / w) * (to - from)) * Math.PI) / 180;
  const slope = top - (py / h) * (top - bottom);
  return onScreen(camera, aspect, [eye[0] + Math.sin(a) * 9, eye[1] + slope * 9, eye[2] - Math.cos(a) * 9]);
}

describe("Zielblick je Leistung", () => {
  it.each(SERVICES)("%s: das Beauftragte steht in der Bildmitte", (service) => {
    const scene = sceneOf(service);
    for (const aspect of ASPECTS) {
      const p = onScreen(viewAt(scene, objectOf(service), aspect), aspect, OBJECT[scene])!;
      expect(Math.abs(p.x - 0.5), `x bei ${aspect}`).toBeLessThan(0.08);
      expect(p.y, `y bei ${aspect}`).toBeGreaterThan(0.42);
      expect(p.y, `y bei ${aspect}`).toBeLessThan(0.7);
    }
  });

  it.each(ids)("%s: der Helfer ist beim Arbeiten im Bild und nicht hinter dem Preisschild", (scene) => {
    const [x, y, w, h] = SCENES[scene].more.helper!;
    for (const aspect of ASPECTS) {
      const camera = viewAt(scene, "work", aspect);
      const middle = seen(scene, camera, aspect, x + w / 2, y + h / 2)!;
      expect(middle.x).toBeGreaterThan(0.12);
      expect(middle.x).toBeLessThan(0.88);
      expect(middle.x > 0.62 && middle.y > 0.72, "hinter dem Schild").toBe(false);
    }
  });

  it.each(SERVICES)("%s: an jeder Station ist ihr Schild zu sehen", (service) => {
    const scene = sceneOf(service);
    const stations = [...stopsFor(service).map((s) => s.id), ...checksFor(service, { ...EMPTY_VISIT, note: "x" })];
    for (const id of new Set<CheckId>(stations))
      for (const aspect of ASPECTS) {
        const p = onScreen(viewAt(scene, id, aspect), aspect, signSpot(scene, id))!;
        expect(p.x, `${id} x`).toBeGreaterThan(0.12);
        expect(p.x, `${id} x`).toBeLessThan(0.88);
        expect(p.y, `${id} y`).toBeGreaterThan(0.3);
        expect(p.y, `${id} y`).toBeLessThan(0.92);
      }
  });

  it.each(ids)("%s: auch gedreht und beim Hereinkommen bleibt der Blick im Rundbild", (scene) => {
    for (const aspect of [...ASPECTS, 2.1])
      for (const camera of [
        entranceView(scene, aspect),
        ...(["work", "waste", "note"] as const).flatMap((id) => [-14, 0, 14].map((turn) => viewAt(scene, id, aspect, turn))),
      ]) {
        const { from, to, bottom } = reach(camera, aspect);
        expect(from).toBeGreaterThan(SCENES[scene].from - 0.7);
        expect(to).toBeLessThan(SCENES[scene].to + 0.7);
        expect(bottom).toBeGreaterThan(SCENES[scene].bottom - 0.03);
      }
  });
});

describe("Schärfe", () => {
  it.each(SERVICES)("%s: auf Handys genügen die Bildpunkte an jeder Station auch für dreifache Pixeldichte", (service) => {
    const scene = sceneOf(service);
    for (const { id } of stopsFor(service))
      expect(sharpness(viewAt(scene, id, 390 / 388), 390, 388), id).toBeGreaterThan(1.5);
  });
});

describe("Bilder", () => {
  it("für alles, was zu sehen sein kann, gibt es bei Tag und bei Nacht ein Bild", () => {
    for (const service of SERVICES) {
      const scene = sceneOf(service);
      const [first] = stopsFor(service);
      const looks = new Set<Look>([null]);
      for (const headline of ["ready", "working", "check", "pay"] as const)
        for (const option of [undefined, ...first.options])
          looks.add(shownWork(service, { ...EMPTY_VISIT, wishes: { [first.id]: option } }, headline, first.id).look);
      for (const look of looks) {
        if (look) expect(SCENES[scene].more[look], `${service} ${look}`).toHaveLength(4);
        for (const time of ["day", "night"])
          expect(existsSync(`src/assets/garten/rund-${scene}-${time}${look ? `-${look}` : ""}.webp`), `${scene} ${time} ${look}`).toBe(true);
      }
    }
  });
});
