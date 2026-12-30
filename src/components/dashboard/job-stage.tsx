import { Check, Footprints } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { View } from "@/components/landing/garden-film";
import { GardenImage } from "@/components/landing/garden-image";
import { useGardenCanvas } from "@/components/landing/use-garden-canvas";
import { useDaytime } from "@/lib/daytime";
import { useI18n } from "@/lib/i18n";
import { JOB_STEPS, jobStage } from "@/lib/job-stage";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);

/** Welche Geschichten in dieser Sitzung schon liefen: Beim nächsten Öffnen steht der Garten gleich richtig da. */
const seen = new Set<string>();

/** Der Garten als Leinwand, davor bis zum ersten Bild ein stehendes Bild. Nur Schmuck, alles Wichtige steht auch als Text da. */
export function GardenCanvas({
  view,
  from,
  to,
  story,
  live,
  grown,
  className,
  children,
}: {
  /** Gleiches Objekt über alle Durchläufe, sonst lädt alles neu */
  view: View;
  from: number;
  to: number;
  /** Name der Geschichte; jede läuft nur einmal je Sitzung */
  story: string;
  /** Für den wachsenden Garten: grown ist das Ziel, live liest view bei jedem Bild (overviewView) */
  live?: { grown: number[] };
  grown?: number[];
  className?: string;
  children?: ReactNode;
}) {
  const daytime = useDaytime();
  const { theme } = useTheme();
  const time = theme === "dark" ? "night" : daytime;
  const [start] = useState(() => (seen.has(story) ? to : from));
  const { canvas, drawn, loaded, goTo, repaint } = useGardenCanvas(
    time,
    true,
    view,
    start,
  );
  const skip = useRef(false);

  useEffect(() => {
    if (!loaded) return;
    if (seen.has(story) || from === to) return goTo(to);
    // Ankommen und Nachspiel kurz, die Arbeit selbst länger
    const duration = 500 + (to - from) * 1300;
    const begin = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const u = skip.current ? 1 : Math.min(1, (now - begin) / duration);
      goTo(from + (to - from) * ease(u));
      if (u < 1) raf = requestAnimationFrame(step);
      else seen.add(story);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [loaded, from, to, story, goTo]);

  // Ändert sich der Bewuchs, sieht man es geschehen: Selbst gemäht, und der Rasen wird kurz.
  const goal = grown?.join();
  useEffect(() => {
    if (!live || !goal || live.grown.join() === goal) return;
    const before = live.grown;
    const after = goal.split(",").map(Number);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const begin = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const u = calm ? 1 : Math.max(0, Math.min(1, (now - begin) / 1200));
      live.grown = after.map((v, i) => before[i] + (v - before[i]) * ease(u));
      repaint();
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [live, goal, repaint]);

  // Der gewachsene Garten braucht alle Bilder, vorher wäre er kurz ganz verwildert.
  const ready = live ? drawn && loaded : drawn;
  const [placeholder] = useState(() =>
    grown && grown.reduce((sum, v) => sum + v, 0) < 2 ? 2 : 0,
  );

  return (
    <div
      className={cn("relative aspect-[7/5]", className)}
      onClick={() => (skip.current = true)}
    >
      <div aria-hidden="true">
        <GardenImage
          frame={placeholder}
          sizes="(min-width: 640px) 32rem, 100vw"
          className={cn("absolute inset-0 size-full", ready && "invisible")}
          priority
        />
        <canvas
          ref={canvas}
          className={cn("absolute inset-0 size-full", !ready && "invisible")}
        />
      </div>
      {children}
    </div>
  );
}

/** Die vier Schritte als Trittsteine, wie der Weg im Garten. */
export function JobSteps({
  status,
  paymentState,
  urgent,
}: {
  status: string;
  paymentState?: string | null;
  urgent: boolean;
}) {
  const { t } = useI18n();
  const stage = jobStage(status, paymentState);
  if (stage === null) return null;
  return (
    <ol className="grid grid-cols-4 gap-2.5">
      {JOB_STEPS.map((step, i) => {
        const done = i < stage;
        const current = i === stage;
        return (
          <li
            key={step}
            aria-current={current ? "step" : undefined}
            className="flex flex-col items-center gap-1.5 text-center text-xs"
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex h-9 w-full items-center justify-center rounded-[0.7rem_0.4rem_0.8rem_0.45rem] border-2",
                done &&
                  "border-[#16241b] bg-primary text-primary-foreground shadow-[2px_2px_0_var(--edge-shadow)]",
                current &&
                  "-rotate-3 border-[#16241b] shadow-[3px_3px_0_var(--edge-shadow)]",
                current &&
                  (urgent
                    ? "bg-sun text-[#16241b]"
                    : "border-foreground bg-card"),
                !done && !current && "border-dashed border-input",
              )}
            >
              {done && <Check className="size-4" strokeWidth={3} />}
              {current && <Footprints className="size-4" />}
            </span>
            <span
              className={current ? "font-semibold" : "text-muted-foreground"}
            >
              {t(`app.jobProgress.${step}`)}
            </span>
            {done && (
              <span className="sr-only">{t("app.jobProgress.done")}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
