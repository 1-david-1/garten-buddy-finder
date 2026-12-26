import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { END, FILM, LAST_FRAME, createPainter, type Film } from "@/components/landing/garden-film";
import { STARTS } from "@/components/landing/garden-path";
import { onScroll } from "@/components/landing/scroll";
import { useDaytime, type Daytime } from "@/lib/daytime";
import { useI18n } from "@/lib/i18n";
import { flyLogo, flyLogoToNextPage, measureWordmark, takeLogo } from "@/lib/logo-flight";
import { useTheme } from "@/lib/theme";

/**
 * Kopfbereich als Bühne: Sie bleibt beim Scrollen stehen, und der Garten wird dabei vom verwilderten zum fertigen Garten.
 * Rückwärts scrollen dreht alles zurück. Das 3D-Modell ist vorab berechnet (src/assets/garten), auf dem Gerät werden nur vier
 * Bilder verrechnet; wie daraus eine flüssige Bewegung wird, steht in garden-film.ts, der Weg des Helfers in garden-path.ts.
 * Zuerst lädt nur das erste Bild, der Rest danach. Nacht ist es im dunklen Design und wenn es in Freiburg dunkel ist.
 * Bei "Bewegung reduzieren" bleibt nichts stehen: Man sieht den fertigen Garten und darunter die vier Schritte als Liste.
 */

const FILES = import.meta.glob<string>("../../assets/garten/{day,night,maske}-*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});
const file = (name: string) => FILES[`../../assets/garten/${name}.webp`];
const gardenUrl = (time: Daytime, frame: number, size: "s" | "l" | "xl") => file(`${time}-${frame}-${size}`);

/**
 * Ein Gartenbild, das zum Ambiente passt: Nacht im dunklen Design, sonst je nachdem, ob es draußen hell oder dunkel ist.
 * Das Design kennt nur der Browser. Darum stehen am Tag beide Bilder bereit, und dank "lazy" lädt nur das sichtbare.
 */
export function GardenImage({ frame, sizes, className, priority }: { frame: number; sizes: string; className: string; priority?: boolean }) {
  const times: Daytime[] = useDaytime() === "night" ? ["night"] : ["day", "night"];
  return times.map((time) => (
    <img
      key={time}
      src={gardenUrl(time, frame, "l")}
      srcSet={`${gardenUrl(time, frame, "s")} 800w, ${gardenUrl(time, frame, "l")} 1400w, ${gardenUrl(time, frame, "xl")} 2240w`}
      sizes={sizes}
      width={2240}
      height={1600}
      alt=""
      loading="lazy"
      fetchPriority={priority ? "high" : undefined}
      draggable={false}
      className={`${className} ${times.length === 1 ? "" : time === "day" ? "dark:hidden" : "hidden dark:block"}`}
    />
  ));
}

const STEPS = [1, 2, 3, 4];

/** Drehbuch: Scrollweg in Bildschirmhöhen (Prozent), Textabschnitt (0 = Begrüßung, 1 bis 4 = Schritte), Ort in der Geschichte am Ende */
const SCRIPT: [scroll: number, part: number, place: number][] = [
  // Schon der erste Dreh am Mausrad bringt den Helfer ins Bild: So sieht jeder sofort, was das Scrollen bewirkt.
  [10, 0, 0.9],
  [15, 0, 1.3],
  [50, 1, 2.4],
  [35, 2, STARTS.leave],
  [16, 3, STARTS.leaves],
  [45, 3, STARTS.load],
  [42, 3, STARTS.back],
  [12, 3, STARTS.again],
  [205, 3, STARTS.fetch],
  [18, 3, STARTS.rake],
  [26, 3, STARTS.hedge],
  [34, 3, STARTS.home],
  [14, 3, STARTS.home + 0.35 * (FILM - STARTS.home)],
  [28, 4, FILM],
  [15, 4, END],
  [30, 4, END],
];
/** Gesamter Scrollweg; .stage in styles.css ist eine Bildschirmhöhe länger. */
const SCROLL = SCRIPT.reduce((sum, [scroll]) => sum + scroll, 0);
/** Bis hierhin scrollt ein Tipp auf das Schild am Anfang: Der Helfer kommt gerade. */
const FIRST_STOP = (10 + 15 + 50 + 24) / SCROLL;

/** Scrollweg (0 bis 1) zu Textabschnitt und Ort in der Geschichte */
function sceneAt(p: number) {
  let rest = Math.min(1, p) * SCROLL;
  let from = 0;
  for (const [scroll, part, place] of SCRIPT) {
    if (rest < scroll) return { part, place: from + (rest / scroll) * (place - from) };
    rest -= scroll;
    from = place;
  }
  return { part: 4, place: END };
}

/** Beginn und Länge des Scrollwegs auf der Seite. Der Garten steht unter der Kopfleiste, darum zählt schon der erste Pixel. */
function track(el: HTMLElement) {
  const bar = parseFloat(getComputedStyle(el.firstElementChild!).top) || 0;
  return { from: el.getBoundingClientRect().top + window.scrollY - bar, way: el.offsetHeight - window.innerHeight + bar };
}

/** Preisschilder über Laub, Rasen und Beet, Orte in Prozent des Bildes */
const TAGS = [
  { key: "leaves", left: 24, top: 47, tilt: -4, look: "bg-white" },
  { key: "lawn", left: 57, top: 50, tilt: 3, look: "bg-sun" },
  { key: "bed", left: 40, top: 70, tilt: -2, look: "bg-[#d9f0dc]" },
] as const;

/** Lädt die Bilder und lässt den Garten dem Scrollen weich folgen. goTo sagt, wohin. */
function useGardenCanvas(time: Daytime, active: boolean) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const target = useRef(0);
  const wake = useRef<() => void>(() => undefined);
  const [drawn, setDrawn] = useState<Daytime | null>(null);

  useEffect(() => {
    const el = canvas.current;
    const painter = active && el ? createPainter(el, time) : undefined;
    if (!el || !painter) return;
    const stop = new AbortController();
    const film: Film = { images: new Map() };
    let at = target.current;
    let raf = 0;
    let before = 0;

    const draw = (now: number) => {
      raf = 0;
      if (!film.images.size) return;
      const dt = Math.min(50, now - before || 16);
      before = now;
      // Dem Ziel weich folgen: So wird aus den Rucken des Mausrads eine gleichmäßige Bewegung.
      const rest = target.current - at;
      at = Math.abs(rest) < 0.004 ? target.current : at + rest * (1 - Math.exp(-dt / 130));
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
      const w = Math.round(Math.min(2240, el.clientWidth * Math.min(3, window.devicePixelRatio || 1)));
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
        const image = await createImageBitmap(await res.blob(), { premultiplyAlpha: "premultiply" });
        if (stop.signal.aborted) return image.close();
        keep(image);
        ask();
      } catch {
        // Fehlt ein Bild, springt das nächstgelegene ein.
      }
    };
    const quality = el.width > 1500 ? "xl" : el.width > 900 ? "l" : "s";
    const frame = (f: number) => () => load(gardenUrl(time, f, quality), (image) => film.images.set(f, image));
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const queue = calm
      ? [frame(LAST_FRAME)]
      : saveData
        ? [frame(0), frame(LAST_FRAME)]
        : [
            frame(0),
            frame(1),
            () => load(file("maske-garten"), (image) => (film.mask = image)),
            () => load(file(`${time}-helfer`), (image) => (film.sheet = image)),
            frame(2),
            frame(LAST_FRAME),
          ];
    const worker = async () => {
      for (let job = queue.shift(); job; job = queue.shift()) await job();
    };
    for (let i = 0; i < 4; i++) void worker();

    return () => {
      stop.abort();
      cancelAnimationFrame(raf);
      watch.disconnect();
      wake.current = () => undefined;
      painter.free();
      [...film.images.values(), film.mask, film.sheet].forEach((image) => image?.close());
      setDrawn(null);
    };
  }, [time, active]);

  const goTo = useCallback((place: number) => {
    if (target.current === place) return;
    target.current = place;
    wake.current();
  }, []);
  return { canvas, drawn: drawn === time, goTo };
}

/** onLogo: Soll die Kopfleiste ihr kleines Logo zeigen? Solange der große Schriftzug steht, nicht. */
export function GardenStage({
  intro,
  actions,
  onLogo,
}: {
  intro: ReactNode;
  actions: ReactNode;
  onLogo: (visible: boolean) => void;
}) {
  const { t } = useI18n();
  const daytime = useDaytime();
  const { theme } = useTheme();
  const time = theme === "dark" ? "night" : daytime;
  const root = useRef<HTMLElement>(null);
  const word = useRef<HTMLParagraphElement>(null);
  const [scene, setScene] = useState({ part: 0, wild: true, thanks: false });
  const [active, setActive] = useState(false);
  const { canvas, drawn, goTo } = useGardenCanvas(time, active);

  // Erst wenn die Seite steht und die Bühne zu sehen ist, die übrigen Bilder holen
  useEffect(() => {
    let seen: IntersectionObserver | undefined;
    const start = () => {
      seen = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        seen?.disconnect();
        setActive(true);
      });
      if (root.current) seen.observe(root.current);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      seen?.disconnect();
    };
  }, []);

  // Schriftzug und Logo sind dasselbe: Endet die Bühne, fliegt er in die Ecke, beim Zurückscrollen kommt er wieder.
  // Ebenso beim Seitenwechsel: Auf der nächsten Seite wird er zum Logo, von der Anmeldeseite kommt er zurückgeflogen.
  useLayoutEffect(() => {
    const el = word.current;
    const from = takeLogo();
    if (el && from) el.style.visibility = "hidden";
    let docked: boolean | undefined;
    let stop: (() => void) | undefined;
    const show = (away: boolean) => {
      if (word.current) word.current.style.visibility = away ? "hidden" : "";
      onLogo(away);
    };
    const update = () => {
      if (!root.current || !word.current) return;
      const away = root.current.getBoundingClientRect().bottom < window.innerHeight - 8;
      if (away === docked) return;
      const first = docked === undefined;
      docked = away;
      if (first && (away || !from)) return show(away);
      const start = measureWordmark(word.current);
      word.current.style.visibility = "hidden";
      if (away) onLogo(true);
      flyLogo(start, !away, () => show(away), first ? from : undefined);
    };
    // Erst im nächsten Bild steht die Seite an der Stelle, zu der der Browser zurückspringt.
    const frame = requestAnimationFrame(() => (stop = onScroll(update)));
    return () => {
      cancelAnimationFrame(frame);
      stop?.();
      if (el && docked === false) flyLogoToNextPage(measureWordmark(el));
    };
  }, [onLogo]);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    return onScroll(() => {
      const el = root.current;
      if (!el) return;
      const { from, way } = track(el);
      const next = calm.matches ? { part: 0, place: END } : sceneAt(way > 0 ? Math.max(0, window.scrollY - from) / way : 0);
      goTo(next.place);
      const wild = next.part <= 1 && !calm.matches;
      const thanks = next.place > FILM && !calm.matches;
      setScene((old) =>
        old.part === next.part && old.wild === wild && old.thanks === thanks ? old : { part: next.part, wild, thanks },
      );
    });
  }, [goTo]);

  const start = () => {
    const el = root.current;
    if (!el) return;
    const { from, way } = track(el);
    window.scrollTo({ top: from + FIRST_STOP * way, behavior: "smooth" });
  };

  const caption = (part: number) =>
    `col-start-1 row-start-1 self-end transition-opacity duration-300 motion-reduce:transition-none ${scene.part === part ? "" : "pointer-events-none opacity-0"}`;

  return (
    <section ref={root} data-daytime={daytime} className="stage relative">
      <div className="stage-view sticky top-14 overflow-hidden md:top-16">
        <p ref={word} aria-hidden="true" className="wordmark">
          GreenMatch
        </p>

        <div className="stage-garden">
          <div role="img" aria-label={t(`lp.steps.${Math.max(1, scene.part)}.alt`)}>
            <GardenImage
              frame={0}
              sizes="(min-width: 768px) min(100vw, 125vh), 110vw"
              className={`size-full ${drawn ? "invisible" : ""}`}
              priority
            />
            <canvas ref={canvas} className={`absolute inset-0 size-full ${drawn ? "" : "invisible"}`} />
            <div className={`transition-opacity duration-300 motion-reduce:hidden ${scene.wild ? "" : "opacity-0"}`}>
              {TAGS.map((tag) => (
                <span
                  key={tag.key}
                  style={{ left: `${tag.left}%`, top: `${tag.top}%`, rotate: `${tag.tilt}deg` }}
                  className={`stage-tag absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border-2 border-[#16241b] px-1.5 py-0.5 text-[0.6875rem] font-medium leading-tight text-[#16241b] shadow-[2px_2px_0_#16241b] sm:rounded-xl sm:px-3 sm:py-1 sm:shadow-[3px_3px_0_#16241b] sm:text-sm ${tag.look}`}
                >
                  {t(`lp.tag.${tag.key}`)}
                  <span className="block font-brand text-sm leading-tight sm:text-xl">{t(`lp.tag.${tag.key}.price`)}</span>
                </span>
              ))}
            </div>
            <span className={`stage-thanks ${scene.thanks ? "" : "opacity-0"}`}>{t("lp.thanks")}</span>
          </div>
          {/* Nur ganz am Anfang: Wer das Scrollen nicht gewohnt ist, sieht hier, wie es weitergeht, oder tippt einfach drauf. */}
          <button type="button" onClick={start} className={`scroll-hint ${scene.part === 0 ? "" : "invisible opacity-0"}`}>
            {t("lp.scroll")}
            <span aria-hidden="true">
              <ChevronDown strokeWidth={3.5} />
            </span>
          </button>
        </div>

        <div className="stage-text">
          {/* Alle Texte liegen übereinander und bleiben für Vorleseprogramme lesbar, zu sehen ist immer nur einer. */}
          <div className="grid">
            <div className={caption(0)}>{intro}</div>
            {STEPS.map((n) => (
              <div key={n} className={`${caption(n)} motion-reduce:hidden`}>
                <h2 className="plate text-2xl lg:text-3xl">
                  <span>{t(`lp.steps.${n}.title`)}</span>
                </h2>
                <p className="mt-3 leading-relaxed text-muted-foreground lg:text-lg">{t(`lp.steps.${n}.body`)}</p>
              </div>
            ))}
          </div>
          <div className="stage-actions">{actions}</div>
        </div>
      </div>

      <ol className="mx-auto hidden max-w-[74rem] gap-6 px-4 py-10 motion-reduce:grid sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((n) => (
          <li key={n}>
            <h2 className="font-brand text-xl">{t(`lp.steps.${n}.title`)}</h2>
            <p className="mt-1 text-muted-foreground">{t(`lp.steps.${n}.body`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
