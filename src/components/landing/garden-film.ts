import day from "@/assets/garten/day-helfer.json";
import night from "@/assets/garten/night-helfer.json";
import { GRID, PARKED, PILE_AHEAD, REACH, STARTS, STROKES, WAITING, WAY, helperAt, workPlan } from "@/components/landing/garden-path";

/**
 * Der Film im Garten. Es gibt keine Einzelbilder, sondern vier Bilder desselben Gartens: verwildert, gemäht, Hecke geschnitten,
 * fertig mit Helfer und Kunde. Für jeden Bildpunkt ist bekannt, wo der Halm steht, den man dort sieht (maske-garten.webp), und für jede
 * Stelle im Garten, wann der Mäher über sie fährt (garden-path.ts). Daraus rechnet die Grafikkarte die Schnittkante aus.
 * Der Helfer ist eine eigene Ebene und bewegt sich stufenlos, genauso Laubhaufen, Schubkarre, Harke, Tür und Kunde. Hohes Gras, Hecke, Baum und Sitzgruppe verdecken ihn, wenn er
 * dahinter ist.
 */

type Time = "day" | "night";
type Point = { x: number; z: number };

/** Bilder in src/assets/garten: day-0 und night-0 verwildert, 1 gemäht, 2 dazu Hecke geschnitten, 3 fertig */
export const LAST_FRAME = 3;
/** Ort in der Geschichte in Metern: 0 verwildert, bis FILM ist der Helfer bei der Arbeit, END fertig */
export const FILM = WAY;
export const END = FILM + 4;

export type Film = { images: Map<number, ImageBitmap>; sheet?: ImageBitmap; mask?: ImageBitmap };
/**
 * Eine eigene Geschichte im selben Garten, etwa für einen einzelnen Auftrag (lib/garden-work.ts): plan sagt wie workPlan() für jedes
 * Feld, wann es bearbeitet ist, at was an einer Stelle der Geschichte zu sehen ist. trimmed: Anteil der geschnittenen Hecke.
 * grown: Statt nach plan bearbeitet zu werden, ist der Garten gewachsen, je Bereich 0 (gepflegt) bis 1 (verwildert): Rasen, Laub, Beet, Hecke.
 */
export type View = { plan: Float32Array; at: (place: number) => { way: number; trimmed: number; figures: Figure[]; grown?: number[] } };
export type Painter = { paint: (film: Film, place: number) => void; free: () => void };

const SHEETS = { day, night };
const VP = day.vp;
/** Hier stand der Helfer, als seine Bilder berechnet wurden. */
export const REFERENCE: Point = { x: 1, z: 2.2 };
export const HOME: Point = { x: -1, z: 1.3 };
const BARROW: Point = { x: -5.3, z: -0.7 };
const DOOR: Point = { x: -3.3, z: -1.75 };
const GUEST: Point = { x: -3.3, z: -0.1 };
const LEAN_WALL: Point = { x: -4.3, z: -1.36 };
const LEAN_HEDGE: Point = { x: 5.22, z: 3.75 };
/** Die Bilder pile0 bis pile2 zeigen Laubhaufen mit diesen Radien in Metern. */
const PILES = [0.26, 0.4, 0.54];
/** So oft bückt sich der Helfer, bis das Laub in der Schubkarre ist. */
const SCOOPS = 3;
/** Der Kunde freut sich: Arme hoch und zwei Hüpfer */
const CHEER = [0, 1, 2, 3, 4, 5, 6, 3, 4, 5, 6];
const WALKS = [0, 125, 180, 305];
/** So weit kommt der Helfer mit einem Doppelschritt. */
const STRIDE = 1.08;
/** Kamera im Modell und Richtung zu ihr hin am Boden */
const EYE = [19.782, 18.656, 27.571];
const NEAR = [0.581, 0.814];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (a: number, b: number, v: number) => {
  const u = clamp((v - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const nearness = (p: Point) => p.x * NEAR[0] + p.z * NEAR[1];
const round = (v: number, count: number) => ((Math.floor(v * count) % count) + count) % count;

/** Ort am Boden zu Ort im Bild, x und y in Anteilen des Bildes; w wächst mit der Entfernung. */
function project({ x, z }: Point) {
  const row = (i: number) => VP[i] * x + VP[8 + i] * z + VP[12 + i];
  const w = row(3);
  return { x: (row(0) / w) * 0.5 + 0.5, y: 0.5 - (row(1) / w) * 0.5, w };
}

export type Figure = { id: string; at: Point; reference: Point; alpha?: number; size?: number; tool?: Point };

/** Laubhaufen: wächst beim Harken und wird beim Aufladen kleiner */
export function pile(place: number): Figure[] {
  if (place <= STARTS.leaves || place >= STARTS.back) return [];
  // Die ersten Züge liegen noch hinter den Blumentöpfen.
  const raked = clamp((place - STARTS.leaves) / (STARTS.load - STARTS.leaves) / 0.75 - 1 / 3);
  const taken = Math.floor(clamp((place - STARTS.load) / (STARTS.back - STARTS.load)) * SCOOPS + 0.9);
  if (taken >= SCOOPS) return [];
  const radius = 0.54 * Math.sqrt(raked) * (1 - taken / SCOOPS) ** 0.6;
  const n = radius < 0.32 ? 0 : radius < 0.46 ? 1 : 2;
  const { x } = helperAt(Math.min(place, STARTS.load));
  return [{ id: `pile${n}`, at: { x: x + PILE_AHEAD, z: -0.72 }, reference: REFERENCE, size: radius / PILES[n] }];
}

/** Was herumsteht: Mäher, Schubkarre mit Laub und die angelehnte Harke */
export function things(place: number): Figure[] {
  const all: Figure[] = [];
  if (place > STARTS.leave && place <= STARTS.again) all.push({ id: "waiting", at: WAITING, reference: WAITING });
  if (place > STARTS.fetch) all.push({ id: "mower", at: PARKED, reference: PARKED });
  const loaded = Math.floor(clamp((place - STARTS.load) / (STARTS.back - STARTS.load)) * SCOOPS + 0.22);
  if (loaded) all.push({ id: `barrow${loaded}`, at: BARROW, reference: BARROW });
  if (place > STARTS.load && place <= STARTS.carry) all.push({ id: "leanWall", at: LEAN_WALL, reference: LEAN_WALL });
  if (place > STARTS.hedge) all.push({ id: "leanHedge", at: LEAN_HEDGE, reference: LEAN_HEDGE });
  return all;
}

/** Zum Schluss geht die Haustür auf, der Kunde kommt heraus und freut sich. */
export function guest(place: number): Figure[] {
  const u = (place - STARTS.home) / (FILM - STARTS.home);
  if (u <= 0.1) return [];
  const all: Figure[] = [{ id: `door${Math.min(3, Math.floor((u - 0.1) * 16))}`, at: DOOR, reference: DOOR }];
  const out = clamp((u - 0.35) / 0.5);
  if (out > 0 && out < 1) {
    const way = out * (GUEST.z - DOOR.z);
    const at = { x: GUEST.x, z: DOOR.z + way };
    all.push({ id: `guest${round(way / STRIDE, 8)}`, at, reference: { x: GUEST.x, z: -0.6 }, alpha: smooth(0, 0.18, out) });
  }
  if (out === 1) {
    const from = STARTS.home + 0.85 * (FILM - STARTS.home);
    const joy = clamp((place - from) / (END - 1 - from));
    all.push({ id: `cheer${CHEER[Math.min(CHEER.length - 1, Math.floor(joy * CHEER.length))]}`, at: GUEST, reference: GUEST });
  }
  return all;
}

export function helper(place: number): Figure[] {
  const p = helperAt(place);
  const heading = (((Math.round(p.heading / 15) * 15) % 360) + 360) % 360;
  const step = p.steps / STRIDE;
  const stroke = Math.min(STROKES - 0.01, p.u * STROKES);
  const id = {
    mow: heading % 90 ? `turn${heading}` : `push${heading}-${round(step, 10)}`,
    walk: `walk${WALKS.find((h) => Math.abs(h - p.heading) < 1) ?? 0}-${round(step, 8)}`,
    leaves: `leaves${Math.floor(stroke) % 2 ? "b" : "a"}${Math.floor((stroke % 1) * 6)}`,
    load: `load${Math.floor(((p.u * SCOOPS) % 1) * 8)}`,
    carry: `carry${round(step, 8)}`,
    rake: `rake${round(p.u * 9, 8)}`,
    hedge: `hedge${round(p.u * 10, 8)}`,
  }[p.task];
  const rad = (p.heading * Math.PI) / 180;
  const tool = p.task === "mow" ? { x: p.x + Math.sin(rad) * REACH, z: p.z + Math.cos(rad) * REACH } : undefined;
  const arrived = clamp((place - FILM) / 0.4);
  return [
    { id, at: p, reference: REFERENCE, alpha: smooth(0, 0.8, place) * (1 - arrived), tool },
    { id: "done", at: HOME, reference: HOME, alpha: arrived },
  ];
}

/** Was ist an dieser Stelle der Geschichte zu sehen, und welches Bild davon? Hinten zuerst. */
export function figuresAt(place: number): Figure[] {
  if (place <= 0) return [];
  return arrange([...things(place), ...pile(place), ...guest(place), ...helper(place)]);
}
/** Unsichtbare weglassen, Hinten zuerst */
export const arrange = (figures: Figure[]) =>
  figures.filter((f) => (f.alpha ?? 1) > 0).sort((a, b) => nearness(a.at) - nearness(b.at));
/** Mehr Figuren sind nie gleichzeitig zu sehen. */
export const MAX_FIGURES = 8;

const VERTEX = `#version 300 es
out vec2 uv; out vec3 ground; uniform mat3 toGround;
void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); uv=vec2(p.x*.5+.5,.5-p.y*.5); ground=toGround*vec3(p,1.); gl_Position=vec4(p,0.,1.); }`;

const FRAGMENT = `#version 300 es
precision highp float; precision highp int;
in vec2 uv; in vec3 ground; out vec4 color;
uniform sampler2D wild,mown,cut,done,mask,plan,sheet;
uniform float way,hedge,finish,shade,growing; uniform vec4 grown; uniform vec3 eye; uniform vec2 near; uniform vec4 grid;
uniform int figures; uniform vec4 target[${MAX_FIGURES}],source[${MAX_FIGURES}],stand[${MAX_FIGURES}]; uniform vec3 behind[${MAX_FIGURES}]; uniform float sheetLod[${MAX_FIGURES}];

float part(int i){ return texture(mask,(clamp(uv,.001,.999)+vec2(i%2,i/2))/vec2(2.,3.)).r; }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
// Dieselben Bereiche wie zoneAt() in garden-path.ts
bool onTerrace(vec2 p){ return p.x>-5.7&&p.x<-1.&&p.y<.35; }
float grownAt(vec2 p){ return onTerrace(p)?grown.y:p.x>-2.95&&p.x<=5.25&&p.y>3.98?grown.z:grown.x; }
float due(vec2 p){ return texture(plan,(p-grid.xy)*grid.zw).r; }

void main(){
  vec4 a=texture(wild,uv), b=texture(mown,uv), c=texture(cut,uv);
  vec2 g=ground.xy/ground.z;
  // Hohes Gras: Der sichtbare Halm wurzelt ein Stück näher am Betrachter. Alles dazwischen muss gemäht sein.
  float high=part(0)*1.28, tall=0., front=-99.;
  if(growing>.5) {
    // Wachsen statt mähen: Vom hohen Gras ist jeder Halm nur bis zu der Höhe zu sehen, die er schon erreicht hat.
    vec2 foot=g+(eye.xz-g)*high/eye.y;
    float k=grownAt(foot);
    if(high<.012) { float n=noise(g*4.); tall=onTerrace(g)?smoothstep(n-.12,n+.12,k*1.24-.12):smoothstep(.3,1.,k); }
    else tall=mix(smoothstep(-.02,.06,k*.62-high),1.,smoothstep(.9,1.,k))*smoothstep(0.,.04,k)*mix(1.,smoothstep(0.,.6,k),b.a);
    // Über den hinteren Rand ragen nur Spitzen, dort fehlt die Höhe: erst zeigen, wenn alles hoch steht.
    tall*=mix(smoothstep(.75,1.,k),1.,smoothstep(.3,.8,b.a));
    if(tall>.5) front=dot(foot,near);
  }
  else if(high<.012) tall=1.-smoothstep(0.,.3,way-due(g));
  else {
    vec2 root=(eye.xz-g)*high/eye.y;
    for(int i=0;i<6;i++){ vec2 p=g+root*float(i)/5.; float t=smoothstep(-.06,.06,due(p)-way); tall=max(tall,t); if(t>.5) front=dot(p,near); }
  }
  // Am Rand wirft das hohe Gras Schatten auf den frischen Schnitt.
  float dark=0.;
  if(growing<.5&&tall<1.) for(int i=1;i<4;i++) dark=max(dark,smoothstep(0.,.3,due(g+vec2(.77,.64)*.11*float(i))-way)*(1.-.25*float(i)));
  vec4 base=mix(b*vec4(vec3(1.-shade*dark*step(.012,high)),1.),a,tall);

  // Hecke: von vorn nach hinten schon geschnitten oder noch nicht
  float full=part(1), low=part(2), leaf=full;
  if(hedge>0.||growing>.5){
    bool isHedge=full>.06||low>.06;
    float trimmed=low>.06&&low<hedge?1.:full>.06?1.-smoothstep(hedge-.07,hedge-.05,full):low>.06?0.:smoothstep(.1,1.,hedge)*(1.-tall);
    if(growing>.5) trimmed=isHedge?1.-grown.w:0.;
    base=mix(base,c,trimmed);
    if(isHedge) leaf=mix(full,low,trimmed);
  }
  float covered=smoothstep(.03,.09,leaf);

  for(int i=0;i<figures;i++){
    vec2 q=(uv-target[i].xy)/target[i].zw;
    if(q.x<=0.||q.y<=0.||q.x>=1.||q.y>=1.) continue;
    vec4 f=textureLod(sheet,source[i].xy+q*source[i].zw,sheetLod[i])*behind[i].x;
    // Wie nah ist die Figur hier? Zwischen Helfer und Mäher wird gemittelt.
    float span=stand[i].z-stand[i].x;
    float d=mix(stand[i].y,stand[i].w,abs(span)<.004?.5:clamp((uv.x-stand[i].x)/span,0.,1.));
    float hide=max(covered,tall*smoothstep(d+.02,d+.2,front));
    hide=max(hide,max(part(3)*behind[i].y,part(4)*behind[i].z));
    f*=1.-hide;
    base=f+base*(1.-f.a);
  }
  color=mix(base,texture(done,uv),finish);
}`;

/** Zeichnet den Garten an einem beliebigen Ort der Geschichte. Ohne WebGL wechseln nur die vier Bilder. */
export function createPainter(canvas: HTMLCanvasElement, time: Time, view?: View): Painter | undefined {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false });
  if (gl) return createFilm(gl, canvas, time, view);
  // Die vier fertigen Bilder zeigen immer die ganze Gartenpflege, zu einer eigenen Geschichte passen sie nicht.
  return view ? undefined : createStills(canvas);
}

function createStills(canvas: HTMLCanvasElement): Painter | undefined {
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  const paint: Painter["paint"] = ({ images }, place) => {
    const stage = place >= END ? LAST_FRAME : place > STARTS.hedge ? 2 : place > STARTS.fetch ? 1 : 0;
    const image = images.get(stage) ?? images.get(0) ?? images.get(LAST_FRAME);
    if (!image) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  };
  return { paint, free: () => undefined };
}

/** Bildpunkt zu Ort am Boden: Umkehrung der Kameraabbildung für die Ebene y = 0 */
function toGround() {
  const [a, b, c, d, e, f, g, h, i] = [VP[0], VP[8], VP[12], VP[1], VP[9], VP[13], VP[3], VP[11], VP[15]];
  const columns = [
    [e * i - f * h, f * g - d * i, d * h - e * g],
    [c * h - b * i, a * i - c * g, b * g - a * h],
    [b * f - c * e, c * d - a * f, a * e - b * d],
  ];
  return columns.flat();
}

function createFilm(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, time: Time, view?: View): Painter | undefined {
  const program = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const;
  for (const [kind, text] of shaders) {
    const shader = gl.createShader(kind);
    if (!shader) return undefined;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined;
  gl.useProgram(program);
  const at = (name: string) => gl.getUniformLocation(program, name);

  type Key = ImageBitmap | "plan" | "empty";
  const textures = new Map<Key, WebGLTexture>();
  const create = (key: Key, fill: () => void, filter: number = gl.LINEAR) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    fill();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    textures.set(key, texture);
  };
  create("empty", () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)));
  create("plan", () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, GRID.w, GRID.h, 0, gl.RED, gl.FLOAT, view?.plan ?? workPlan().at));

  ["wild", "mown", "cut", "done", "mask", "plan", "sheet"].forEach((name, i) => gl.uniform1i(at(name), i));
  gl.uniformMatrix3fv(at("toGround"), false, toGround());
  gl.uniform3fv(at("eye"), EYE);
  gl.uniform2fv(at("near"), NEAR);
  gl.uniform4f(at("grid"), GRID.x0, GRID.z0, 1 / (GRID.w * GRID.cell), 1 / (GRID.h * GRID.cell));
  gl.uniform1f(at("shade"), time === "day" ? 0.4 : 0.25);
  const u = {
    way: at("way"),
    hedge: at("hedge"),
    growing: at("growing"),
    grown: at("grown"),
    finish: at("finish"),
    figures: at("figures"),
    target: at("target"),
    source: at("source"),
    stand: at("stand"),
    behind: at("behind"),
    lod: at("sheetLod"),
  };

  const sheet = SHEETS[time];
  const frames = sheet.s as unknown as Record<string, [x: number, y: number, w: number, h: number, ax: number, ay: number]>;
  const sheetHeight = (sheet.W * 5) / 7;

  const paint: Painter["paint"] = ({ images, sheet: people, mask }, where) => {
    const wild = images.get(0);
    const last = images.get(LAST_FRAME);
    const start = wild ?? last;
    if (!start || gl.isContextLost()) return;
    // Solange Bilder fehlen, geht der wilde Garten einfach in den fertigen über.
    const ready = images.has(1) && images.has(2) && mask && (people || view);
    const own = view?.at(where);
    const way = own ? (ready ? own.way : -1e3) : ready ? where : 0;
    const arrive = ready ? smooth(END - 0.6, END, where) : smooth(FILM * 0.3, FILM, where);
    const finish = !last || own ? 0 : !wild || where >= END ? 1 : arrive;

    gl.viewport(0, 0, canvas.width, canvas.height);
    const inputs = [start, images.get(1) ?? start, images.get(2) ?? start, last ?? start, mask, "plan" as const, people];
    inputs.forEach((image, n) => {
      gl.activeTexture(gl.TEXTURE0 + n);
      const key: Key = image ?? "empty";
      const known = textures.get(key);
      if (known) return gl.bindTexture(gl.TEXTURE_2D, known);
      if (typeof key === "string") return;
      const upload = () => {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, key);
        if (key === people) gl.generateMipmap(gl.TEXTURE_2D);
      };
      create(key, upload, key === people ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    });

    gl.uniform1f(u.way, way);
    // Die Maske zählt die Hecke von vorn (0,1) nach hinten (1).
    const trimmed = own ? (ready ? own.trimmed : 0) : clamp((way - STARTS.hedge) / (STARTS.home - STARTS.hedge));
    gl.uniform1f(u.hedge, trimmed ? 0.1 + 1.02 * trimmed : 0);
    const grown = ready ? own?.grown : undefined;
    gl.uniform1f(u.growing, grown ? 1 : 0);
    if (grown) gl.uniform4fv(u.grown, grown);
    gl.uniform1f(u.finish, finish);

    const shown = ready && people ? (own?.figures ?? figuresAt(where)) : [];
    gl.uniform1i(u.figures, shown.length);
    if (shown.length) {
      const placed = shown.map((figure) => {
        const [sx, sy, sw, sh, ax, ay] = frames[figure.id];
        const foot = project(figure.at);
        const tool = figure.tool ?? figure.at;
        const k = (project(figure.reference).w / foot.w) * (figure.size ?? 1);
        const near = nearness(figure.at);
        return {
          target: [foot.x - (ax * k) / sheet.W, foot.y - (ay * k) / sheetHeight, (sw * k) / sheet.W, (sh * k) / sheetHeight],
          source: [sx / sheet.A[0], sy / sheet.A[1], sw / sheet.A[0], sh / sheet.A[1]],
          stand: [foot.x, near, project(tool).x, nearness(tool)],
          // Deckkraft, hinter dem Baum, hinter der Sitzgruppe
          behind: [figure.alpha ?? 1, 1 - smooth(-0.2, 0.3, near), 1 - smooth(-2.2, -1.7, near)],
          lod: Math.max(0, Math.log2(sheet.W / (canvas.width * k)) - 0.4),
        };
      });
      gl.uniform4fv(u.target, placed.flatMap((p) => p.target));
      gl.uniform4fv(u.source, placed.flatMap((p) => p.source));
      gl.uniform4fv(u.stand, placed.flatMap((p) => p.stand));
      gl.uniform3fv(u.behind, placed.flatMap((p) => p.behind));
      gl.uniform1fv(u.lod, placed.map((p) => p.lod));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const free = () => {
    textures.forEach((texture) => gl.deleteTexture(texture));
    gl.deleteProgram(program);
  };
  return { paint, free };
}
