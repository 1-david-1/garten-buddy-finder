/*
 * Eine Kamera, die im Garten steht statt über dem Modell. Meter wie in garden-path.ts: x nach rechts, z nach vorn, dazu y nach
 * oben. Alles ohne Oberfläche, damit Schilder und Grafik dieselbe Rechnung benutzen und sie sich prüfen lässt.
 */

export type Vec = readonly [x: number, y: number, z: number];
export type Camera = {
  eye: Vec;
  look: Vec;
  /** Öffnungswinkel in Grad für ein quadratisches Bild; breite Bilder zeigen links und rechts mehr, hohe oben und unten */
  fov: number;
};

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec): Vec => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const mixVec = (a: Vec, b: Vec, u: number): Vec => [
  mix(a[0], b[0], u),
  mix(a[1], b[1], u),
  mix(a[2], b[2], u),
];

/** Halbe Bildbreite und -höhe in einem Meter Entfernung */
function spread(fov: number, aspect: number) {
  const k = Math.tan((fov * Math.PI) / 360);
  return { x: k * Math.sqrt(aspect), y: k / Math.sqrt(aspect) };
}

function axes({ eye, look }: Camera) {
  const ahead = unit(sub(look, eye));
  const right = unit(cross(ahead, [0, 1, 0]));
  return { ahead, right, up: cross(right, ahead) };
}

/** Spalten für den Shader: Blickrichtung = rays * (x, y, 1) mit x und y von -1 bis 1 */
export function rays(camera: Camera, aspect: number): number[] {
  const { ahead, right, up } = axes(camera);
  const { x, y } = spread(camera.fov, aspect);
  return [...right.map((v) => v * x), ...up.map((v) => v * y), ...ahead];
}

/** Wo im Bild liegt dieser Punkt? Anteile von links und oben. null: hinter der Kamera */
export function onScreen(
  camera: Camera,
  aspect: number,
  point: Vec,
): { x: number; y: number; distance: number } | null {
  const { ahead, right, up } = axes(camera);
  const d = sub(point, camera.eye);
  const distance = dot(d, ahead);
  if (distance < 0.2) return null;
  const s = spread(camera.fov, aspect);
  return {
    x: 0.5 + dot(d, right) / distance / s.x / 2,
    y: 0.5 - dot(d, up) / distance / s.y / 2,
    distance,
  };
}

/** Von einem Blick zum anderen */
export const between = (a: Camera, b: Camera, u: number): Camera => ({
  eye: mixVec(a.eye, b.eye, u),
  look: mixVec(a.look, b.look, u),
  fov: mix(a.fov, b.fov, u),
});

/** So weit lässt sich der Kopf aus dem Zielblick heraus drehen. */
export const TURN = 14;

/** Den Kopf drehen, Grad nach rechts. Der Standpunkt bleibt. */
export function turned(camera: Camera, degrees: number): Camera {
  const a = (degrees * Math.PI) / 180;
  const [x, y, z] = sub(camera.look, camera.eye);
  return {
    ...camera,
    look: [
      camera.eye[0] + x * Math.cos(a) - z * Math.sin(a),
      camera.eye[1] + y,
      camera.eye[2] + x * Math.sin(a) + z * Math.cos(a),
    ],
  };
}

/** Was ein Rundbild zeigt: von links nach rechts in Grad (0 nach hinten, 90 nach rechts), unten als Tangens der Neigung */
export type Range = { from: number; to: number; bottom: number };

/** Wie weit das Bild dieser Kamera reicht, mit allen vier Ecken */
export function reach(camera: Camera, aspect: number): Range {
  const m = rays(camera, aspect);
  const corners = [-1, 1].flatMap((x) =>
    [-1, 1].map((y) => [0, 1, 2].map((i) => m[i] * x + m[3 + i] * y + m[6 + i])),
  );
  const { ahead } = axes(camera);
  const middle = Math.atan2(ahead[0], -ahead[2]);
  const turn = corners.map(([x, , z]) => {
    const d = Math.atan2(x, -z) - middle;
    return ((Math.atan2(Math.sin(d), Math.cos(d)) + middle) * 180) / Math.PI;
  });
  return {
    from: Math.min(...turn),
    to: Math.max(...turn),
    bottom: Math.min(...corners.map(([x, y, z]) => y / Math.hypot(x, z))),
  };
}

/** Den Blick so weit zurückholen, dass man nie über den Rand des Rundbilds hinausschaut. Nach oben kommt Himmel, da ist Platz. */
export function within(camera: Camera, aspect: number, range: Range): Camera {
  let at = camera;
  for (let i = 0; i < 6; i++) {
    const seen = reach(at, aspect);
    const wide = (seen.to - seen.from) / (range.to - range.from);
    if (wide > 1) at = { ...at, fov: at.fov / wide / 1.01 };
    else if (seen.from < range.from) at = turned(at, range.from - seen.from);
    else if (seen.to > range.to) at = turned(at, range.to - seen.to);
    if (seen.bottom < range.bottom - 0.002) {
      const [x, y, z] = sub(at.look, at.eye);
      const lift = (range.bottom - seen.bottom) * Math.hypot(x, z);
      at = { ...at, look: [at.look[0], at.eye[1] + y + lift, at.look[2]] };
    }
  }
  return at;
}
