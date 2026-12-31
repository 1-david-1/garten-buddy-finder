import { useCallback, useEffect, useRef, useState } from "react";
import {
  LAST_FRAME,
  createPainter,
  type Film,
  type View,
} from "@/components/landing/garden-film";
import { file, gardenUrl } from "@/components/landing/garden-image";
import type { Daytime } from "@/lib/daytime";

/**
 * Lädt die Bilder und lässt den Garten dem Scrollen weich folgen. goTo sagt, wohin.
 * view: eigene Geschichte statt der ganzen Gartenpflege (gleiches Objekt über alle Durchläufe), start: wo sie beginnt.
 */
export function useGardenCanvas(
  time: Daytime,
  active: boolean,
  view?: View,
  start = 0,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef(start);
  const wake = useRef<() => void>(() => undefined);
  const [drawn, setDrawn] = useState<Daytime | null>(null);
  const [loaded, setLoaded] = useState<Daytime | null>(null);

  // Nimmt der Browser der Leinwand die Grafikkarte weg (wenig Speicher, lange im Hintergrund), steht wieder das Ersatzbild da.
  // Gibt er sie zurück, wird alles neu aufgebaut.
  const [lost, setLost] = useState(false);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const onLost = (e: Event) => {
      // Ohne das gibt der Browser sie nie zurück.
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

  useEffect(() => {
    const el = canvas.current;
    const painter = active && !lost && el ? createPainter(el, time, view) : undefined;
    if (!el || !painter) return;
    const stop = new AbortController();
    const film: Film = { images: new Map() };
    let at = target.current;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let before = 0;

    const draw = (now: number) => {
      raf = 0;
      if (!film.images.size) return;
      const dt = Math.min(50, now - before || 16);
      before = now;
      // Dem Ziel weich folgen: So wird aus den Rucken des Mausrads eine gleichmäßige Bewegung.
      const rest = target.current - at;
      at =
        Math.abs(rest) < 0.004 || (calm && view)
          ? target.current
          : at + rest * (1 - Math.exp(-dt / 130));
      painter.paint(film, at);
      setDrawn(time);
      if (at !== target.current) raf = requestAnimationFrame(draw);
      else before = 0;
    };
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };
    wake.current = ask;

    const size = () => {
      const w = Math.round(
        Math.min(
          2240,
          el.clientWidth * Math.min(3, window.devicePixelRatio || 1),
        ),
      );
      if (!w || w === el.width) return;
      el.width = w;
      el.height = Math.round((w * 5) / 7);
      ask();
    };
    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);

    const load = async (url: string, keep: (image: ImageBitmap) => void) => {
      try {
        const res = await fetch(url, { signal: stop.signal });
        const image = await createImageBitmap(await res.blob(), {
          premultiplyAlpha: "premultiply",
        });
        if (stop.signal.aborted) return image.close();
        keep(image);
        ask();
      } catch {
        // Fehlt ein Bild, springt das nächstgelegene ein.
      }
    };
    const quality = el.width > 1500 ? "xl" : el.width > 900 ? "l" : "s";
    const frame = (f: number) => () =>
      load(gardenUrl(time, f, quality), (image) => film.images.set(f, image));
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    const mask = () =>
      load(file("maske-garten"), (image) => (film.mask = image));
    const people = () =>
      load(file(`${time}-helfer`), (image) => (film.sheet = image));
    const own = [frame(0), frame(1), mask, frame(2)];
    const queue = view
      ? saveData
        ? own
        : [...own, people]
      : calm
        ? [frame(LAST_FRAME)]
        : saveData
          ? [frame(0), frame(LAST_FRAME)]
          : [frame(0), frame(1), mask, people, frame(2), frame(LAST_FRAME)];
    const worker = async () => {
      for (let job = queue.shift(); job; job = queue.shift()) await job();
    };
    void Promise.all([worker(), worker(), worker(), worker()]).then(() => {
      if (!stop.signal.aborted) setLoaded(time);
    });

    return () => {
      stop.abort();
      cancelAnimationFrame(raf);
      watch.disconnect();
      wake.current = () => undefined;
      painter.free();
      [...film.images.values(), film.mask, film.sheet].forEach((image) =>
        image?.close(),
      );
      setDrawn(null);
      setLoaded(null);
    };
  }, [time, active, view, lost]);

  const goTo = useCallback((place: number) => {
    if (target.current === place) return;
    target.current = place;
    wake.current();
  }, []);
  /** Dasselbe noch einmal zeichnen, wenn sich etwas geändert hat, das view selbst nachliest */
  const repaint = useCallback(() => wake.current(), []);
  return {
    canvas,
    drawn: drawn === time,
    loaded: loaded === time,
    goTo,
    repaint,
  };
}
