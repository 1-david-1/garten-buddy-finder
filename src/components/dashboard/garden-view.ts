import neighbours from "@/assets/garten/nachbarn.webp";
import surroundings from "@/assets/garten/umgebung.webp";
import { rays, type Camera } from "@/lib/garden-camera";
import type { Daytime } from "@/lib/daytime";
import { SCENES, type SceneId } from "@/lib/garden-scenes";
import type { Look } from "@/lib/job-walk";
import type { Light } from "@/lib/sunlight";

/**
 * Zeichnet, was man an einem Standpunkt sieht. Der Garten kommt als Rundbild aus dem 3D-Modell (rund-<Ort>-<Zeit>.webp), dazu je Zustand
 * nur der Ausschnitt, der anders aussieht. Dahinter stehen die Nachbarhäuser und, wie auf einer runden Leinwand in 45 Metern Abstand,
 * der Schwarzwald. Himmel und Licht richten sich nach der Uhrzeit.
 */

const FILES = import.meta.glob<string>("../../assets/garten/rund-*.webp", {
  eager: true,
  import: "default",
  query: "?url",
});
const url = (scene: SceneId, time: Daytime, look: Look) =>
  FILES[`../../assets/garten/rund-${scene}-${time}${look ? `-${look}` : ""}.webp`];

const VERTEX = `#version 300 es
void main(){ gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 cam; uniform mat3 rays; uniform vec2 pixels; uniform vec3 light, skyTop, skyLow, farField, around; uniform float glow, change;
uniform sampler2D garden, before, after, scenic, beside;
// Rundbild: Grad links und rechts, Tangens oben und unten. Ausschnitte: links, oben, Breite, Höhe als Anteil davon
uniform vec4 range, cutBefore, cutAfter; uniform vec2 size;
out vec4 color;
vec3 dir;

float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }

/** Von hier aus ist die Umgebung berechnet: Ort und Abstand der Leinwand */
const vec3 MIDDLE=vec3(1.5,2.6,6.); const float ROUND=45.;
/** So groß ist ein Bildpunkt, als Winkel */
float grain(){ return 2.*length(rays[1])/pixels.y; }
/** Ein Nachbarhaus: ein aufrechtes Bild, dem Garten zugewandt. from: ab welchem Winkel das Bild reicht, 48 Grad weit */
vec4 home(vec2 spot, float from, float tile){
  vec2 to=normalize(MIDDLE.xz-spot); float t=dot(spot-cam.xz,to)/dot(dir.xz,to);
  if(t<=0.) return vec4(0.);
  vec3 p=cam+dir*t; vec2 o=p.xz-MIDDLE.xz;
  vec2 at=vec2((degrees(atan(o.x,-o.y))-from)/48.,(.36-(p.y-MIDDLE.y)/length(o))/.6);
  if(at.x<.003||at.x>.997||at.y<.003||at.y>.997) return vec4(0.);
  return textureLod(beside,vec2((at.x+tile)*.5,at.y),max(0.,log2(1432.*grain())-.3));
}
vec4 surroundings(vec3 p){
  vec2 to=p.xz-MIDDLE.xz;
  vec2 at=vec2((degrees(atan(to.x,-to.y))+95.)/170.,(.3-(p.y-MIDDLE.y)/length(to))/.5);
  vec4 c=textureLod(scenic,at,max(0.,log2(1035.*grain())-.3))*step(0.,at.y); c.rgb*=around; return c;
}
vec3 sky(){
  float h=dir.y;
  vec3 c=mix(skyLow,skyTop,smoothstep(-.02,.42,h));
  c+=vec3(1.,.62,.3)*glow*exp(-abs(h)*9.)*(.55+.45*cos(atan(dir.x,-dir.z)+.9));
  // Schleierwolken
  vec2 p=dir.xz/max(h+.12,.05)*vec2(.9,2.1); float n=noise(p)*.5+noise(p*2.3+7.)*.28+noise(p*5.1+3.)*.14+noise(p*11.)*.08;
  c=mix(c,skyLow*1.06,.55*smoothstep(.48,.82,n)*smoothstep(0.,.12,h));
  vec2 o=cam.xz-MIDDLE.xz; float a=dot(dir.xz,dir.xz), b=dot(o,dir.xz);
  vec4 s=surroundings(cam+dir*((-b+sqrt(max(b*b-a*(dot(o,o)-ROUND*ROUND),0.)))/a));
  return c*(1.-s.a)+s.rgb;
}
/** Wiese, wo das Gartenbild ausläuft */
vec3 field(){
  float t=-cam.y/dir.y; vec3 p=cam+dir*t; float d=length(p.xz-MIDDLE.xz);
  if(d>ROUND) return sky();
  vec4 s=surroundings(p);
  return mix(vec3(.3,.42,.17)*light,s.rgb+farField*(1.-s.a),smoothstep(11.,24.,d));
}
/** Der Ausschnitt eines Zustands über dem Garten. Am Rand ist beides gleich, ein weicher Übergang verdeckt Reste. */
vec4 over(vec4 base, sampler2D part, vec4 cut, vec2 at){
  if(cut.z<=0.) return base;
  vec2 q=(at-cut.xy)/cut.zw, rim=min(q,1.-q)*cut.zw*size;
  return mix(base,texture(part,q),smoothstep(1.,7.,min(rim.x,rim.y)));
}
void main(){
  dir=normalize(rays*vec3(gl_FragCoord.xy/pixels*2.-1.,1.));
  if(abs(dir.y)<1e-3) dir.y=dir.y<0.?-1e-3:1e-3;
  vec4 homes=home(vec2(-13.2,-7.6),-70.,0.), other=home(vec2(2.7,-9.2),-16.,1.); homes=homes+other*(1.-homes.a);
  vec3 c=(dir.y<-.004?field():sky())*(1.-homes.a)+homes.rgb*around;
  vec2 at=vec2((degrees(atan(dir.x,-dir.z))-range.x)/(range.y-range.x),(range.z-dir.y/length(dir.xz))/(range.z-range.w));
  vec4 base=texture(garden,at);
  vec4 g=mix(over(base,before,cutBefore,at),over(base,after,cutAfter,at),change)*step(0.,at.y);
  color=vec4(c*(1.-g.a)+g.rgb*light,1.);
}`;

export type GardenView = {
  /** Erfüllt, sobald alles da ist, um das erste Bild zu zeigen. false: nicht geladen */
  ready: Promise<boolean>;
  paint: (camera: Camera, light: Light) => void;
  /** Einen Zustand laden. Danach zeigt change, wie weit vom alten zum neuen übergeblendet ist. */
  prepare: (look: Look) => Promise<boolean>;
  become: (look: Look, change: number) => void;
  free: () => void;
};

export function createGardenView(
  canvas: HTMLCanvasElement,
  scene: SceneId,
  time: Daytime,
  first: Look,
): GardenView | null {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const places = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name)!;
  };

  const { from, to, top, bottom, w, h, more } = SCENES[scene];
  gl.uniform4f(at("range"), from, to, top, bottom);
  gl.uniform2f(at("size"), w, h);
  ["garden", "before", "after", "scenic", "beside"].forEach((name, i) => gl.uniform1i(at(name), i));

  const stop = new AbortController();
  const empty = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, empty);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  const textures = new Map<string, Promise<WebGLTexture | null>>();
  const load = (source: string) => {
    const known = textures.get(source);
    if (known) return known;
    const loading = (async () => {
      try {
        const res = await fetch(source, { signal: stop.signal });
        if (!res.ok) throw new Error(String(res.status));
        const image = await createImageBitmap(await res.blob(), { premultiplyAlpha: "premultiply" });
        if (stop.signal.aborted) return null;
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        image.close();
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return texture;
      } catch {
        // Beim nächsten Mal noch einmal versuchen
        textures.delete(source);
        return null;
      }
    })();
    textures.set(source, loading);
    return loading;
  };
  const bind = (unit: number, texture: WebGLTexture | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture ?? empty);
  };

  const parts = new Map<Look, WebGLTexture>();
  const prepare = async (look: Look) => {
    if (!look || !more[look] || parts.has(look)) return true;
    const texture = await load(url(scene, time, look));
    if (texture) parts.set(look, texture);
    return !!texture;
  };
  const put = (name: "Before" | "After", unit: number, look: Look) => {
    const part = look && parts.get(look);
    const [x, y, pw, ph] = (part && more[look]) || [0, 0, 0, 0];
    gl.uniform4f(at(`cut${name}`), x / w, y / h, pw / w, ph / h);
    bind(unit, part || null);
  };

  let shown: Look = first;
  const become = (look: Look, change: number) => {
    put("Before", 1, shown);
    put("After", 2, look);
    gl.uniform1f(at("change"), change);
    if (change >= 1) shown = look;
  };

  const ready = Promise.all([
    load(url(scene, time, null)),
    load(surroundings),
    load(neighbours),
    prepare(first),
  ]).then(([garden, scenic, beside]) => {
    if (stop.signal.aborted || !garden) return false;
    bind(0, garden);
    bind(3, scenic);
    bind(4, beside);
    become(first, 1);
    return true;
  });

  return {
    ready,
    prepare,
    become,
    paint: (camera, light) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at("pixels"), canvas.width, canvas.height);
      gl.uniform3fv(at("cam"), camera.eye as unknown as number[]);
      gl.uniformMatrix3fv(at("rays"), false, rays(camera, canvas.width / canvas.height));
      gl.uniform3fv(at("light"), light.tint);
      gl.uniform3fv(at("skyTop"), light.sky[0]);
      gl.uniform3fv(at("skyLow"), light.sky[1]);
      gl.uniform3fv(at("farField"), light.field);
      gl.uniform3fv(at("around"), light.around);
      gl.uniform1f(at("glow"), light.glow);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    free: () => {
      stop.abort();
      void Promise.all(textures.values()).then((all) => {
        all.forEach((texture) => gl.deleteTexture(texture));
        gl.deleteTexture(empty);
        gl.deleteProgram(program);
      });
    },
  };
}
