/**
 * Der große Schriftzug der Startseite schrumpft in die Ecke und wird dort zum kleinen Logo. Unterwegs wechselt er wie ein
 * Chamäleon die Farbe, Buchstabe für Buchstabe, bis er so grün ist wie das Logo. Zurück geht es genau andersherum.
 * Läuft außerhalb von React direkt im body, damit er auch einen Seitenwechsel übersteht.
 */

const WORD = "GreenMatch";
const MS = 950;
const LIME = "#a5bd35";

type Box = { left: number; top: number; width: number };
export type FlightStart = Box & { size: string; color: string; shadow: string };
/** Das kleine Logo: wo es steht, welche Farbe es hat und, solange seine Seite noch da ist, das Element selbst */
export type SmallLogo = Box & { color: string; el?: HTMLElement };

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function textBox(el: Element): Box {
  const range = document.createRange();
  range.selectNodeContents(el);
  const { left, top, width } = range.getBoundingClientRect();
  return { left, top, width };
}

/** Wo der große Schriftzug gerade steht und wie er aussieht */
export function measureWordmark(el: Element): FlightStart {
  const style = getComputedStyle(el);
  return { ...textBox(el), size: style.fontSize, color: style.color, shadow: style.textShadow };
}

/** Das kleine Logo in der Kopfzeile der Seite, die gerade zu sehen ist */
function findLogo(): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>("header a, aside a, header span, nav a")].find((el) => {
    if (el.textContent?.trim() !== WORD || el.childElementCount) return false;
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.top < 140;
  });
}

const measureLogo = (el: HTMLElement): SmallLogo => ({ ...textBox(el), color: getComputedStyle(el).color, el });

let left: SmallLogo | undefined;

/**
 * Beim Verlassen der Anmeldeseite: merken, wo ihr Logo stand. Das gilt nur für genau diesen Seitenwechsel, die neue Seite
 * holt es sich mit takeLogo ab. War das Logo aus dem Bild gescrollt, kommt es knapp über dem oberen Rand herein.
 */
export function rememberLogo(el: HTMLElement) {
  if (calm()) return;
  const logo = measureLogo(el);
  left = { ...logo, top: Math.max(logo.top, -40), el: undefined };
  setTimeout(() => (left = undefined));
}

export function takeLogo() {
  const logo = left;
  left = undefined;
  return logo;
}

let running: { animations: Animation[]; back: boolean; logo: SmallLogo; settle: () => void } | undefined;

const samePlace = (a: Box, b: Box) =>
  Math.abs(a.left - b.left) < 2 && Math.abs(a.top - b.top) < 2 && Math.abs(a.width - b.width) < 2;

function launch(start: FlightStart, logo: SmallLogo, back: boolean) {
  const layer = document.createElement("div");
  layer.className = "wordmark wordmark-flight";
  layer.setAttribute("aria-hidden", "true");
  layer.style.fontSize = start.size;
  const letters = [...WORD].map((c) => {
    const span = document.createElement("span");
    span.textContent = c;
    return layer.appendChild(span);
  });
  document.body.append(layer);
  const own = textBox(layer);
  const at = (box: Box) => {
    const k = box.width / own.width;
    return `translate(${box.left - own.left * k}px, ${box.top - own.top * k}px) scale(${k})`;
  };
  const base = { duration: MS, fill: "both" } as const;
  const flat = start.shadow.replace(/rgba?\([^)]*\)/g, "rgba(0, 0, 0, 0)").replace(/-?[\d.]+px/g, "0px");
  const animations = [
    layer.animate([{ transform: at(start) }, { transform: at(logo) }], { ...base, easing: "cubic-bezier(.6, 0, .2, 1)" }),
    ...letters.map((span, i) => {
      const from = 0.12 + i * 0.045;
      return span.animate(
        [
          { color: start.color, textShadow: start.shadow, offset: 0 },
          { color: start.color, offset: from },
          { color: LIME, offset: from + 0.2 },
          { color: logo.color, offset: from + 0.4 },
          { color: logo.color, textShadow: flat, offset: 1 },
        ],
        base,
      );
    }),
  ];
  const flight = {
    animations,
    back,
    logo,
    settle: () => {
      // Ein abgelöster Flug darf sich später nicht mehr als gelandet melden.
      animations[0].onfinish = animations[0].oncancel = null;
      layer.remove();
      if (flight.logo.el) flight.logo.el.style.opacity = "";
      running = undefined;
    },
  };
  running = flight;
  if (back)
    animations.forEach((a) => {
      a.currentTime = MS;
      a.reverse();
    });
}

/**
 * Hin (back = false) oder zurück fliegen. Kommt mitten im Flug die Gegenrichtung, kehrt er einfach um.
 * onLanded wird am Ende gerufen, wenn der Flug nicht durch einen anderen abgelöst wurde.
 * from: das gemerkte Logo der vorigen Seite, sonst gilt das Logo der Seite, die gerade zu sehen ist.
 */
export function flyLogo(start: FlightStart, back: boolean, onLanded: () => void, from?: SmallLogo) {
  const el = from || calm() ? undefined : findLogo();
  const logo = from ?? (el && measureLogo(el));
  if (!logo || !start.width) {
    running?.settle();
    return onLanded();
  }
  if (running && samePlace(running.logo, logo)) {
    // Nach einem Seitenwechsel ist es ein anderes Element an derselben Stelle.
    running.logo = logo;
    if (running.back !== back) {
      running.back = back;
      running.animations.forEach((a) => a.reverse());
    }
  } else {
    running?.settle();
    launch(start, logo, back);
  }
  if (logo.el) logo.el.style.opacity = "0";
  const mine = running!;
  mine.animations[0].onfinish = mine.animations[0].oncancel = () => {
    onLanded();
    mine.settle();
  };
}

/** Beim Wechsel auf eine andere Seite: warten, bis deren Logo da ist, dann hinfliegen */
export function flyLogoToNextPage(start: FlightStart) {
  if (calm()) return;
  let tries = 0;
  const look = () => {
    if (document.querySelector("main .wordmark")) return;
    if (findLogo()) return flyLogo(start, false, () => undefined);
    if (++tries < 40) requestAnimationFrame(look);
    else running?.settle();
  };
  requestAnimationFrame(look);
}
