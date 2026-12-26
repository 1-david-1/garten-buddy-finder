import { useEffect, useRef, useState, type RefObject } from "react";

/** Harte Kante im Stil der Preisschilder, für alle Karten der Startseite */
export const EDGE =
  "border-2 border-[#16241b] shadow-[5px_5px_0_#16241b] dark:border-[#587062] dark:shadow-[5px_5px_0_#080e0a]";

export function onScroll(update: () => void) {
  let frame = 0;
  const ask = () => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
  };
  update();
  window.addEventListener("scroll", ask, { passive: true });
  window.addEventListener("resize", ask);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", ask);
    window.removeEventListener("resize", ask);
  };
}

/** Welcher Abschnitt einer Liste ist gerade dran? Es zählt der letzte, dessen Oberkante die Leselinie erreicht hat. */
export function useActiveItem<T extends HTMLElement>(line = 0.6) {
  const list = useRef<T>(null);
  const [active, setActive] = useState(0);
  useEffect(
    () =>
      onScroll(() => {
        const y = window.innerHeight * line;
        const items = [...(list.current?.children ?? [])];
        setActive(Math.max(0, items.filter((el) => el.getBoundingClientRect().top <= y).length - 1));
      }),
    [line],
  );
  return { list, active };
}

/**
 * Wie viele Schritte einer Liste sind beim Scrollen schon erreicht? Schreibt außerdem den Fortschritt (0 bis 1) als --p an die Liste.
 * Ohne JavaScript und bei "Bewegung reduzieren" ist von Anfang an alles erreicht.
 */
export function useReached<T extends HTMLElement>(count: number, line = 0.65): { list: RefObject<T | null>; reached: number } {
  const list = useRef<T>(null);
  const [reached, setReached] = useState(count);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return onScroll(() => {
      const el = list.current;
      if (!el) return;
      const y = window.innerHeight * line;
      const box = el.getBoundingClientRect();
      el.style.setProperty("--p", String(Math.min(1, Math.max(0, (y - box.top) / box.height))));
      setReached([...el.children].filter((c) => c.getBoundingClientRect().top <= y).length);
    });
  }, [line]);
  return { list, reached };
}

/** Dinge in einer Zeile, die nacheinander ankommen, je weiter die Zeile ins Bild scrollt. */
export function useArrivals<T extends HTMLElement>(count: number) {
  const list = useRef<T>(null);
  const [reached, setReached] = useState(count);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return onScroll(() => {
      if (!list.current) return;
      const seen = 1 - list.current.getBoundingClientRect().top / window.innerHeight;
      setReached(Math.min(count, Math.max(0, Math.floor((seen - 0.1) / 0.09))));
    });
  }, [count]);
  return { list, reached };
}
