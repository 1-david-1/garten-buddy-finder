import data from "@/assets/garten/rund.json";
import { TURN, turned, within, type Camera, type Range, type Vec } from "@/lib/garden-camera";
import type { CheckId, Look } from "@/lib/job-walk";

/*
 * Wo man beim Rundgang steht und wohin man schaut. Je Leistung gibt es einen festen Standpunkt auf Augenhöhe und von dort ein Rundbild
 * aus dem echten 3D-Modell (docs/garten-studio). Kopf drehen und heranzoomen ist darin geometrisch genau, deshalb verzerrt nichts.
 * Den Standpunkt zu wechseln ginge nur mit einem weiteren Bild.
 */

export type SceneId = keyof typeof data;
type Rect = [x: number, y: number, w: number, h: number];
type StationId = "object" | "waste" | "tools" | "access" | "note" | "tidy";
export type Scene = Range & {
  eye: Vec;
  /** Mitte des beauftragten Objekts und wie weit man heranzoomt */
  look: Vec;
  fov: number;
  top: number;
  /** Größe des Rundbilds in Bildpunkten */
  w: number;
  h: number;
  /** Was anders aussehen kann, und an welcher Stelle im Rundbild */
  more: Partial<Record<Exclude<Look, null>, Rect>>;
  /** Wo die Schilder im Boden stecken: x und z */
  spots: Record<StationId, [x: number, z: number]>;
};
export const SCENES = data as unknown as Record<SceneId, Scene>;

const SCENE: Record<string, SceneId> = {
  rasenmähen: "height",
  heckenschnitt: "shape",
  laub: "area",
  blumenbeete: "keep",
  unkraut: "keep",
  baumpflege: "crown",
  bewässerung: "tap",
};
export const sceneOf = (service: string): SceneId => SCENE[service] ?? "whole";

const OBJECT: Record<SceneId, CheckId> = {
  height: "height",
  shape: "shape",
  area: "area",
  keep: "keep",
  crown: "crown",
  tap: "tap",
  whole: "work",
};
/** Station am beauftragten Objekt: Dorthin schaut man, solange der Rundgang nicht läuft. */
export const objectOf = (service: string): CheckId =>
  service === "gartendesign" ? "plan" : OBJECT[sceneOf(service)];

const stationOf = (id: CheckId): StationId =>
  id === "waste" || id === "tools" || id === "access" || id === "note" || id === "tidy" ? id : "object";

export const signSpot = (scene: SceneId, id: CheckId): Vec => {
  const [x, z] = SCENES[scene].spots[stationOf(id)];
  return [x, 0, z];
};

/**
 * Vom Weg aus zeigt ein hohes Bild unten viel Kies. Dann geht der Blick etwas höher: mehr Garten und Himmel, weniger Weg.
 */
function lift(scene: SceneId, aspect: number) {
  if (aspect >= 1 || !["height", "keep", "whole"].includes(scene)) return 0;
  const { eye, look, fov } = SCENES[scene];
  const distance = Math.hypot(look[0] - eye[0], look[2] - eye[2]);
  const half = (distance * Math.tan((fov * Math.PI) / 360)) / Math.sqrt(aspect);
  return half * Math.min(0.2, 1 - aspect);
}

/** Der Blick an einer Station, höchstens so weit gedreht, wie das Bild reicht */
export function viewAt(scene: SceneId, id: CheckId, aspect: number, turn = 0): Camera {
  const { eye, look, fov } = SCENES[scene];
  const station = stationOf(id);
  const [x, z] = SCENES[scene].spots[station];
  const camera: Camera =
    station === "object"
      ? { eye, look: [look[0], look[1] + lift(scene, aspect), look[2]], fov }
      : { eye, look: [x, 0.9, z], fov: 46 };
  return within(turned(camera, Math.max(-TURN, Math.min(TURN, turn))), aspect, SCENES[scene]);
}

/** Der erste Blick beim Hereinkommen: weit offen und etwas zur Gartenmitte hin. Von hier fährt die Kamera an das Objekt heran. */
export function entranceView(scene: SceneId, aspect: number): Camera {
  const { eye, look, fov } = SCENES[scene];
  const middle: Vec = [
    look[0] + (0 - look[0]) * 0.45,
    look[1] + (1.4 - look[1]) * 0.7,
    look[2] + (0 - look[2]) * 0.45,
  ];
  return within({ eye, look: middle, fov: fov * 1.34 }, aspect, SCENES[scene]);
}

/** Bildpunkte des Rundbilds je Einheit Tangens, überall gleich */
export const DENSITY = SCENES.height.w / (((SCENES.height.to - SCENES.height.from) * Math.PI) / 180);

/**
 * Wie viele Bildpunkte der Vorlage kommen in der Bildmitte auf einen Bildpunkt der Ansicht (CSS-Pixel)? Weiter heranzoomen heißt
 * weniger. Unter 1,5 wirkt es auf Handys mit dreifacher Pixeldichte weich.
 */
export const sharpness = (camera: Camera, width: number, height: number) =>
  (DENSITY * 2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.sqrt(width * height);
