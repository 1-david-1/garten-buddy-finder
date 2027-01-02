import { Check, ChevronDown } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { END, FILM } from "@/components/landing/garden-film";
import { STARTS } from "@/components/landing/garden-path";
import { GardenImage } from "@/components/landing/garden-image";
import { useGardenCanvas } from "@/components/landing/use-garden-canvas";
import { EDGE, onScroll } from "@/components/landing/scroll";
import { useDaytime } from "@/lib/daytime";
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

const STEPS = [1, 2, 3, 4];
/** Jeder Schritt hat seine eigene Kartenfarbe: So fällt auf, dass das Scrollen weitergeführt hat. */
const LOOKS = ["bg-[#ffd84d]", "bg-[#f4b0bb]", "bg-[#d9f0dc]", "bg-[#bfe3ea]"];
/** Arbeiten im dritten Schritt: Sie haken sich ab, sobald der Helfer damit fertig ist (Ort in der Geschichte). */
const TASKS = [
  { key: "leaves", done: STARTS.back },
  { key: "lawn", done: STARTS.fetch },
  { key: "bed", done: STARTS.hedge },
  { key: "hedge", done: STARTS.home },
] as const;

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
/** Scrollweg, nach dem die Einträge des Drehbuchs erreicht sind, auf die es ankommt */
const scrollUntil = (reached: (part: number, place: number) => boolean) => {
  const i = SCRIPT.findIndex(([, part, place]) => reached(part, place));
  return SCRIPT.slice(0, i).reduce((sum, [scroll]) => sum + scroll, 0);
};
/** Beginn der Schritte 1 bis 4, am Ende der ganze Scrollweg */
const PART_STARTS = [...STEPS.map((n) => scrollUntil((part) => part === n)), SCROLL];
/** Hier hält ein Tipp auf "Weiter": Der Helfer kommt, dann nach jeder fertigen Arbeit, zum Schluss der fertige Garten. */
const HALTS = [10 + 15 + 50 + 24, ...TASKS.map(({ done }) => scrollUntil((_, place) => place > done) + 2), SCROLL - 15];

/** Füllung der Fortschrittsleiste (0 bis 1): Beginnt ein Schritt, ist genau seine Nummer erreicht. */
function railAt(p: number) {
  const at = Math.min(1, p) * SCROLL;
  const n = PART_STARTS.filter((start) => start <= at).length - 1;
  if (n < 0) return 0;
  if (n >= STEPS.length - 1) return 1;
  return (n + (at - PART_STARTS[n]) / (PART_STARTS[n + 1] - PART_STARTS[n])) / (STEPS.length - 1);
}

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
  const [scene, setScene] = useState({ part: 0, wild: true, thanks: false, done: 0 });
  const rail = useRef<HTMLDivElement>(null);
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
      const p = way > 0 ? Math.max(0, window.scrollY - from) / way : 0;
      const next = calm.matches ? { part: 0, place: END } : sceneAt(p);
      rail.current?.style.setProperty("--p", String(railAt(p)));
      goTo(next.place);
      const wild = next.part <= 1 && !calm.matches;
      const thanks = next.place > FILM && !calm.matches;
      const done = TASKS.filter((task) => next.place >= task.done).length;
      setScene((old) =>
        old.part === next.part && old.wild === wild && old.thanks === thanks && old.done === done
          ? old
          : { part: next.part, wild, thanks, done },
      );
    });
  }, [goTo]);

  const scrollTo = (at: number) => {
    const el = root.current;
    if (!el) return;
    const { from, way } = track(el);
    window.scrollTo({ top: from + (at / SCROLL) * way, behavior: "smooth" });
  };
  /** Zum nächsten Halt; nach dem letzten geht es unter der Bühne weiter. */
  const next = () => {
    const el = root.current;
    if (!el) return;
    const { from, way } = track(el);
    const at = ((window.scrollY - from) / way) * SCROLL;
    const halt = HALTS.find((h) => h > at + 3);
    if (halt !== undefined) scrollTo(halt);
    else window.scrollTo({ top: from + el.offsetHeight, behavior: "smooth" });
  };

  const caption = (part: number) =>
    `col-start-1 row-start-1 ${part === 0 ? "self-end" : "self-start"} transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none ${
      // Die Karten ziehen in Scrollrichtung durch: Die nächste kommt von unten, die alte geht nach oben weg.
      scene.part === part ? "" : `pointer-events-none opacity-0 ${scene.part < part ? "translate-y-14" : "-translate-y-14"}`
    }`;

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
          <button type="button" onClick={next} className={`scroll-hint ${scene.part === 0 ? "" : "invisible opacity-0"}`}>
            {t("lp.scroll")}
            <span aria-hidden="true">
              <ChevronDown strokeWidth={3.5} />
            </span>
          </button>
        </div>

        <div className="stage-text">
          <div>
            {/* Ab dem ersten Schritt: wie weit die Geschichte ist und dass es durch Scrollen weitergeht. Die Füllung folgt dem Scrollen (--p). */}
            <div className={`stage-rail motion-reduce:hidden ${scene.part === 0 ? "invisible opacity-0" : ""}`}>
              <div ref={rail} className="rail">
                {STEPS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${n}: ${t(`lp.steps.${n}.title`)}`}
                    aria-current={scene.part === n ? "step" : undefined}
                    data-reached={scene.part >= n}
                    onClick={() => scrollTo(n === 4 ? HALTS[HALTS.length - 1] : PART_STARTS[n - 1] + 4)}
                  >
                    <span>{scene.part > n ? <Check strokeWidth={3.5} aria-hidden="true" /> : n}</span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={next} className="rail-next">
                {t("lp.scroll.next")}
                <ChevronDown strokeWidth={3.5} aria-hidden="true" />
              </button>
            </div>
            {/* Alle Texte liegen übereinander und bleiben für Vorleseprogramme lesbar, zu sehen ist immer nur einer. */}
            <div className="grid">
              <div className={caption(0)}>{intro}</div>
              {STEPS.map((n) => (
                <div key={n} className={`${caption(n)} motion-reduce:hidden`}>
                  <div className={`stage-card rounded-2xl px-4 py-3 text-[#16241b] lg:px-5 lg:py-4 ${EDGE} ${LOOKS[n - 1]}`}>
                    <h2 className="font-brand text-[1.375rem] font-extrabold leading-tight lg:text-[1.625rem]">{t(`lp.steps.${n}.title`)}</h2>
                    <p className="mt-1 text-[0.9375rem] leading-snug lg:text-base">{t(`lp.steps.${n}.body`)}</p>
                    {n === 3 && (
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {TASKS.map(({ key }, i) => (
                          <li
                            key={key}
                            className={`flex items-center gap-1 rounded-full border-2 border-[#16241b] px-2 py-0.5 text-[0.8125rem] font-semibold leading-tight transition-colors duration-300 ${
                              i < scene.done ? "bg-[#16241b] text-white" : i === scene.done ? "bg-[#ffd84d]" : "bg-white"
                            }`}
                          >
                            {i < scene.done && <Check className="size-3.5" strokeWidth={4} aria-hidden="true" />}
                            {t(`lp.task.${key}`)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ))}
            </div>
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
