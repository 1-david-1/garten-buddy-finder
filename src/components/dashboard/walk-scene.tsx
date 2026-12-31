import {
  Check,
  DoorOpen,
  Droplets,
  Leaf,
  MessageSquareText,
  Scissors,
  Sparkles,
  Sprout,
  TreeDeciduous,
  Trash2,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createGardenView, type GardenView } from "@/components/dashboard/garden-view";
import { TURN, between, onScreen, type Camera } from "@/lib/garden-camera";
import { entranceView, sceneOf, signSpot, viewAt } from "@/lib/garden-scenes";
import type { CheckId, Look } from "@/lib/job-walk";
import type { Light } from "@/lib/sunlight";
import { cn } from "@/lib/utils";

const ICONS: Record<CheckId, LucideIcon> = {
  height: Scissors,
  shape: Scissors,
  area: Leaf,
  keep: Sprout,
  crown: TreeDeciduous,
  plan: Sprout,
  work: Sprout,
  tap: Droplets,
  waste: Trash2,
  tools: Wrench,
  access: DoorOpen,
  note: MessageSquareText,
  tidy: Sparkles,
};

export type Sign = {
  id: CheckId;
  label: string;
  /** Was dort vereinbart ist */
  text?: string;
  state?: "ok" | "open";
};

const ease = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
const rgb = (c: readonly number[]) =>
  `rgb(${c.map((v) => Math.round(Math.min(1, v) * 255)).join(" ")})`;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Von 0 nach 1 in dieser Zeit. Gibt zurück, wie man abbricht. */
function glide(duration: number, step: (u: number) => void) {
  const begin = performance.now();
  let raf = 0;
  const next = (now: number) => {
    const u = duration ? Math.max(0, Math.min(1, (now - begin) / duration)) : 1;
    step(ease(u));
    if (u < 1) raf = requestAnimationFrame(next);
  };
  raf = requestAnimationFrame(next);
  return () => cancelAnimationFrame(raf);
}

/** Durch welche Gärten man in dieser Sitzung schon hereingekommen ist: Beim nächsten Öffnen steht man gleich davor. */
const entered = new Set<string>();

/**
 * Man steht im Garten vor dem, was gemacht werden soll. Schilder stecken an den Stationen des Rundgangs im Boden; wechselt die
 * Station, wendet man sich ihr zu. Ziehen dreht den Kopf. Das Bild selbst ist Schmuck, alles Wichtige steht auch als Text da.
 */
export function WalkScene({
  id,
  service,
  at,
  active,
  signs,
  light,
  look,
  onPick,
  className,
  children,
}: {
  id: string;
  service: string;
  /** Station, zu der man schaut */
  at: CheckId;
  /** Läuft der Rundgang? Dann ist diese Station hervorgehoben. */
  active: boolean;
  signs: Sign[];
  light: Light;
  /** Was im Garten zu sehen ist (shownWork) */
  look: Look;
  onPick?: (id: CheckId) => void;
  className?: string;
  children?: ReactNode;
}) {
  const scene = sceneOf(service);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const posts = useRef(new Map<CheckId, HTMLElement>());
  const view = useRef<GardenView | null>(null);
  const camera = useRef<Camera | null>(null);
  const yaw = useRef(0);
  /** Während die Kamera fährt, gilt nicht der Blick der Station. */
  const travelling = useRef(false);
  const now = useRef({ at, light, look });
  useLayoutEffect(() => {
    now.current = { at, light, look };
  });
  const [ready, setReady] = useState(false);

  const aspect = () => {
    const el = box.current;
    return el?.clientHeight ? el.clientWidth / el.clientHeight : 1;
  };

  /** Schilder dorthin setzen, wo ihr Platz im Garten gerade zu sehen ist. Läuft mit jedem Bild mit, sonst schwimmen sie. */
  const place = useCallback(() => {
    const el = box.current;
    if (!el || !camera.current) return;
    const { clientWidth: w, clientHeight: h } = el;
    const taken: { x: number; y: number; w: number }[] = [];
    // Die Station, an der man steht, hat Vorrang.
    const order = [...posts.current].sort(
      ([a, m], [b, n]) =>
        Number(n.dataset.first ?? 0) - Number(m.dataset.first ?? 0) ||
        a.localeCompare(b),
    );
    for (const [key, post] of order) {
      const p = onScreen(camera.current, w / h, signSpot(scene, key));
      const x = p ? p.x * w : -99;
      const y = p ? p.y * h : -99;
      // Ein breites Schild rückt auf seinem Pfosten so weit, dass es ganz im Bild bleibt.
      const label = post.lastElementChild as HTMLElement;
      const half = label.offsetWidth / 2;
      const middle = Math.max(half + 8, Math.min(w - half - 12, x));
      const free =
        !!p &&
        x > 24 &&
        x < w - 24 &&
        // Oben rechts sitzt das X.
        y > (middle + half > w - 72 ? 132 : 76) &&
        y < h - 14 &&
        Math.abs(middle - x) < half - 6 &&
        taken.every(
          (q) => Math.abs(q.x - middle) > q.w + half + 8 || Math.abs(q.y - y) > 62,
        );
      if (free) taken.push({ x: middle, y, w: half });
      label.style.marginLeft = `${free ? Math.round(middle - x) : 0}px`;
      post.style.visibility = free ? "visible" : "hidden";
      post.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }, [scene]);

  const show = useCallback(() => {
    if (!travelling.current)
      camera.current = viewAt(scene, now.current.at, aspect(), yaw.current);
    if (camera.current) view.current?.paint(camera.current, now.current.light);
    place();
  }, [scene, place]);

  // Nimmt der Browser der Leinwand die Grafikkarte weg, steht wieder das Ersatzbild da, danach wird neu aufgebaut.
  const [lost, setLost] = useState(false);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const onLost = (e: Event) => {
      e.preventDefault();
      setLost(true);
    };
    const onRestored = () => setLost(false);
    el.addEventListener("webglcontextlost", onLost);
    el.addEventListener("webglcontextrestored", onRestored);
    return () => {
      el.removeEventListener("webglcontextlost", onLost);
      el.removeEventListener("webglcontextrestored", onRestored);
    };
  }, []);

  // Bilder laden. Bei Tag und bei Nacht sind es andere.
  const { time } = light;
  useEffect(() => {
    const el = canvas.current;
    if (!el || lost) return;
    const garden = createGardenView(el, scene, time, now.current.look);
    if (!garden) return;
    let gone = false;
    const size = () => {
      const scale = Math.min(3, window.devicePixelRatio || 1, 2000 / (el.clientWidth || 1));
      const w = Math.round(el.clientWidth * scale);
      const h = Math.round(el.clientHeight * scale);
      if (w && h && (w !== el.width || h !== el.height)) {
        el.width = w;
        el.height = h;
      }
      if (view.current === garden) show();
    };
    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);
    void garden.ready.then((fine) => {
      if (gone || !fine) return;
      view.current = garden;
      travelling.current = !entered.has(id);
      if (travelling.current) camera.current = entranceView(scene, aspect());
      show();
      setReady(true);
    });
    return () => {
      gone = true;
      watch.disconnect();
      if (view.current === garden) view.current = null;
      garden.free();
      setReady(false);
    };
  }, [scene, time, id, show, lost]);

  useLayoutEffect(show, [show, light]);
  // Neue Schilder
  useLayoutEffect(place, [place, signs]);

  // Sich der nächsten Station zuwenden
  useEffect(() => {
    if (!ready || !camera.current) return;
    const from = camera.current;
    const first = !entered.has(id);
    entered.add(id);
    yaw.current = 0;
    travelling.current = true;
    return glide(calm() ? 0 : first ? 1900 : 900, (u) => {
      camera.current = between(from, viewAt(scene, at, aspect()), u);
      if (u >= 1) travelling.current = false;
      show();
    });
  }, [ready, at, id, scene, show]);

  // Ändert sich, was vom Auftrag zu sehen ist, wird weich übergeblendet.
  useEffect(() => {
    const garden = view.current;
    if (!ready || !garden) return;
    let stop = () => {};
    let gone = false;
    void garden.prepare(look).then((fine) => {
      if (gone || !fine) return;
      const cancel = glide(calm() ? 0 : 700, (u) => {
        garden.become(look, u);
        show();
      });
      stop = () => {
        cancel();
        garden.become(look, 1);
      };
    });
    return () => {
      gone = true;
      stop();
    };
  }, [ready, look, show]);

  // Ziehen dreht den Kopf. Nach oben und unten wischen scrollt weiter die Seite.
  const drag = useRef<{ x: number; yaw: number } | null>(null);
  const onPointerDown = (e: PointerEvent) => {
    if (e.button === 0) drag.current = { x: e.clientX, yaw: yaw.current };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const moved = e.clientX - d.x;
    if (Math.abs(moved) > 6 && !e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.setPointerCapture(e.pointerId);
    yaw.current = Math.max(-TURN, Math.min(TURN, d.yaw - moved * 0.09));
    show();
  };
  const onPointerEnd = () => (drag.current = null);

  const [top, low] = light.sky;
  return (
    <div
      ref={box}
      className={cn(
        "relative isolate cursor-grab touch-pan-y select-none overflow-hidden active:cursor-grabbing",
        className,
      )}
      style={{
        // Solange die Bilder laden, sind Himmel und Wiese schon da.
        background: `linear-gradient(${rgb(top)}, ${rgb(low)} 32%, ${rgb(light.field)} 40%)`,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      <canvas
        ref={canvas}
        aria-hidden="true"
        className={cn(
          "absolute inset-0 size-full transition-opacity duration-500 motion-reduce:transition-none",
          !ready && "opacity-0",
        )}
      />
      {signs.map((sign) => {
        const here = sign.id === at;
        const Icon = sign.state === "ok" ? Check : sign.state === "open" ? X : ICONS[sign.id];
        return (
          <div
            key={sign.id}
            ref={(el) => {
              if (el) posts.current.set(sign.id, el);
              else posts.current.delete(sign.id);
            }}
            data-first={here ? 1 : 0}
            className={cn("invisible absolute left-0 top-0 will-change-transform", here && "z-10")}
          >
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-7 w-2 -translate-x-1/2 rounded-b-sm border-2 border-t-0 border-[#16241b] bg-[#a97b57]"
            />
            <button
              type="button"
              disabled={!onPick}
              onClick={() => onPick?.(sign.id)}
              aria-current={active && here ? "step" : undefined}
              className={cn(
                "absolute bottom-6 left-0 flex min-h-11 min-w-11 -translate-x-1/2 items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 border-[#16241b] px-2.5 py-1 text-left text-xs font-medium leading-tight shadow-[3px_3px_0_#16241b] transition-[translate] enabled:hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white motion-reduce:transition-none",
                sign.state === "ok"
                  ? "bg-[#1c6b3c] text-white"
                  : "bg-white text-[#16241b]",
                here && "-rotate-2",
              )}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.4} />
              <span className={here ? undefined : sign.text ? "max-sm:sr-only" : "sr-only"}>
                {sign.label}
                {sign.text && (
                  <span className="block max-w-44 truncate font-brand text-base leading-tight">
                    {sign.text}
                  </span>
                )}
              </span>
            </button>
          </div>
        );
      })}
      {children}
    </div>
  );
}
