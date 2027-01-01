/**
 * Freiwillige Führung durch die App. Nach der ersten Registrierung wird sie angeboten, später startet man sie über das
 * Konto-Menü, das Profil, das Eltern-Konto oder die einfache Ansicht. Sie geht durch die echten Seiten und umrahmt dort die
 * echten Bedienelemente. Schritte, Angebot und Platzierung: lib/app-tour.ts.
 */

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Footprints } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { GardenScene } from "@/components/auth/garden-scene";
import { LanguageSwitch } from "@/components/language-switch";
import { TourBed } from "@/components/tour/tour-bed";
import { Button, type ButtonProps } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePathname } from "@/hooks/use-pathname";
import {
  frameFor,
  placeCard,
  readTourState,
  scrollNeeded,
  shouldOfferTour,
  tourAudience,
  tourHome,
  tourSteps,
  writeTourState,
  type Box,
  type TourAudience,
  type TourStep,
} from "@/lib/app-tour";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { rememberSimpleView } from "@/lib/simple-choice";
import { getMyRoles } from "@/lib/roles.functions";
import { cn } from "@/lib/utils";

/** Erstes sichtbares Element mit diesem Namen. Menüpunkte gibt es doppelt (Seitenleiste und Leiste am Handy). */
function findTarget(
  names: string[] = [],
): { name: string; el: HTMLElement } | null {
  for (const name of names) {
    for (const el of document.querySelectorAll<HTMLElement>(
      `[data-tour="${name}"]`,
    )) {
      const { width, height } = el.getBoundingClientRect();
      if (
        width > 0 &&
        height > 0 &&
        getComputedStyle(el).visibility !== "hidden"
      )
        return { name, el };
    }
  }
  return null;
}

/** Kopfzeile, Seitenleiste und Leiste am Handy rollen nicht mit der Seite. */
function isPinned(el: HTMLElement): boolean {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    const { position } = getComputedStyle(node);
    if (position === "fixed" || position === "sticky") return true;
  }
  return false;
}

/* ------------------------------------------------------------------ *
 * Rahmen und Karte
 * ------------------------------------------------------------------ */

interface Scene {
  /** Name des gezeigten Elements, null solange noch keins da ist */
  target: string | null;
  frame: (Box & { cut: boolean }) | null;
  card: { left: number; top: number };
}

/** So lange warten wir auf das eigentliche Element, bevor der Ersatz gezeigt wird. */
const PATIENCE_MS = 2500;

/** Folgt dem Element des Schritts, auch wenn die Seite noch lädt, sich verschiebt oder das Fenster die Größe ändert. */
function useScene(
  step: TourStep,
  onPage: boolean,
  card: RefObject<HTMLElement | null>,
): Scene | null {
  const [scene, setScene] = useState<Scene | null>(null);
  useEffect(() => {
    const startedAt = performance.now();
    let frameId = 0;
    let shown: HTMLElement | null = null;
    let pinned = false;
    let last = "";
    const follow = () => {
      frameId = requestAnimationFrame(follow);
      if (!card.current) return;
      const size = {
        width: card.current.offsetWidth,
        height: card.current.offsetHeight,
      };
      const view = {
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
      };
      const late = performance.now() - startedAt > PATIENCE_MS;
      const hit =
        onPage || late
          ? (findTarget(step.targets) ??
            (late ? findTarget(step.fallback) : null))
          : null;
      if (hit && hit.el !== shown) {
        shown = hit.el;
        pinned = isPinned(hit.el);
        if (pinned) hit.el.scrollIntoView({ block: "nearest" });
      }
      if (hit && !pinned) {
        const by = scrollNeeded(hit.el.getBoundingClientRect(), size, view);
        if (by !== 0) window.scrollBy({ top: by, behavior: "instant" });
      }
      const frame = hit
        ? frameFor(hit.el.getBoundingClientRect(), size, view, pinned)
        : null;
      const next: Scene = {
        target: hit?.name ?? null,
        frame,
        card: placeCard(frame, size, view),
      };
      const key = JSON.stringify(next);
      if (key === last) return;
      last = key;
      // Während die nächste Seite lädt, bleibt die Karte stehen, statt kurz in die Mitte zu springen.
      setScene((prev) =>
        hit || late || !prev ? next : { ...next, card: prev.card },
      );
    };
    follow();
    return () => cancelAnimationFrame(frameId);
  }, [step, onPage, card]);
  return scene;
}

const GLIDE =
  "transition-[left,top,width,height] duration-300 ease-out motion-reduce:transition-none";

/** Alles außerhalb des Rahmens wird abgedunkelt. Ist das Element länger als der Rahmen, läuft er unten weich aus. */
function TourFrame({ cut, ...box }: Box & { cut: boolean }) {
  return (
    <div
      data-tour-frame
      className={cn(
        "absolute shadow-[0_0_0_200vmax_var(--overlay)]",
        cut ? "rounded-t-xl" : "rounded-xl",
        GLIDE,
      )}
      style={box}
    >
      {cut && (
        <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-b from-transparent to-overlay" />
      )}
      <div
        className={cn(
          "absolute inset-0 rounded-[inherit] border-[3px] border-primary",
          cut &&
            "border-b-0 [mask-image:linear-gradient(#000_calc(100%-4rem),transparent)]",
        )}
      />
    </div>
  );
}

function TourStage({
  steps,
  onEnd,
}: {
  steps: TourStep[];
  onEnd: (finished: boolean) => void;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const pathname = usePathname();
  const [index, setIndex] = useState(0);
  const [moved, setMoved] = useState(false);
  const step = steps[index];
  const isLast = index === steps.length - 1;
  const onPage = pathname === step.path;

  const card = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const scene = useScene(step, onPage, card);

  // Zur Seite des Schritts gehen. Verlässt jemand sie danach selbst (Zurück-Taste des Browsers), endet die Führung.
  const arrived = useRef<string | null>(null);
  useEffect(() => {
    if (onPage) arrived.current = step.id;
    else if (arrived.current === step.id) onEnd(false);
    else void navigate({ to: step.path });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur Schritt und Seite lösen etwas aus
  }, [step, onPage]);

  const go = (by: 1 | -1) => {
    if (by === 1 && isLast) return onEnd(true);
    setIndex((i) => Math.max(0, i + by));
    setMoved(true);
    // „Zurück“ verschwindet beim ersten Schritt, die Tastatur bleibt deshalb immer auf „Weiter“.
    nextButton.current?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" && !isLast) go(1);
    else if (e.key === "ArrowLeft" && index > 0) go(-1);
  };

  const special = scene?.target ? step.textFor?.[scene.target] : undefined;
  const title = t(special?.title ?? step.title);
  const text = t(special?.text ?? step.text);
  const position = t("app.tour.position", {
    current: index + 1,
    count: steps.length,
  });

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onEnd(false)}>
      <DialogPrimitive.Portal>
        {/* Die Seite dahinter ist während der Führung nur zum Ansehen da. */}
        <DialogPrimitive.Overlay className="fixed inset-0 z-[110] overflow-hidden">
          {scene?.frame ? (
            <TourFrame {...scene.frame} />
          ) : (
            <div className="absolute inset-0 bg-overlay" />
          )}
        </DialogPrimitive.Overlay>
        <DialogPrimitive.Content
          ref={card}
          onKeyDown={onKeyDown}
          onInteractOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            nextButton.current?.focus();
          }}
          className={cn(
            "fixed z-[111] max-h-[calc(100dvh-1.5rem)] w-[23rem] max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-xl shadow-black/15 focus:outline-none sm:p-5",
            GLIDE,
            !scene && "opacity-0",
          )}
          style={scene?.card}
        >
          <div className="flex items-end justify-between gap-2">
            <TourBed count={steps.length} index={index} className="min-w-0" />
            <Button
              variant="ghost"
              className="-mr-2 shrink-0 px-2 text-muted-foreground"
              onClick={() => onEnd(false)}
            >
              {t("app.tour.stop")}
            </Button>
          </div>
          <DialogPrimitive.Title className="mt-3 font-brand text-xl leading-snug">
            {title}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1.5 leading-relaxed text-muted-foreground">
            {text}
          </DialogPrimitive.Description>
          <div className="mt-4 flex items-center justify-end gap-2">
            <span
              aria-hidden
              className="mr-auto text-sm tabular-nums text-muted-foreground"
            >
              {t("app.tour.count", { current: index + 1, count: steps.length })}
            </span>
            {index > 0 && (
              <Button variant="outline" onClick={() => go(-1)}>
                {t("app.common.back")}
              </Button>
            )}
            <Button ref={nextButton} onClick={() => go(1)}>
              {t(isLast ? "app.tour.done" : "app.tour.next")}
            </Button>
          </div>
          {/* Der Fokus bleibt auf „Weiter“, deshalb wird jeder neue Schritt angesagt. */}
          <p className="sr-only" aria-live="polite">
            {moved ? `${position}. ${title}. ${text}` : position}
          </p>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/* ------------------------------------------------------------------ *
 * Angebot nach der Registrierung
 * ------------------------------------------------------------------ */

function TourOffer({
  audience,
  name,
  count,
  onAnswer,
}: {
  audience: TourAudience;
  name: string;
  count: number;
  onAnswer: (yes: boolean) => void;
}) {
  const { t } = useI18n();
  const formal = audience === "guardian";
  const startRef = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open onOpenChange={(open) => !open && onAnswer(false)}>
      {/* Das Kreuz liegt auf dem Bild und braucht deshalb eine eigene Fläche */}
      <DialogContent
        flush
        className="gap-0 p-0 sm:max-w-[440px] sm:p-0 [&>[data-close]>button]:size-10 [&>[data-close]>button]:rounded-full [&>[data-close]>button]:bg-background"
        onOpenAutoFocus={(event) => {
          // Sonst läge der Fokus auf dem Sprachschalter im Bild
          event.preventDefault();
          startRef.current?.focus();
        }}
      >
        {/* Derselbe Garten wie bei der Anmeldung, jetzt mit offener Tür und allen Blumen */}
        <div className="garden-scene relative aspect-[1250/674] shrink-0 overflow-hidden rounded-t-xl bg-[var(--s-sky)]">
          <GardenScene
            view="tablet"
            progress={1}
            blinds={false}
            className="size-full"
          />
          <LanguageSwitch className="absolute left-3 top-3 h-10" />
        </div>
        <div className="p-5 sm:p-6">
          <DialogTitle className="font-brand text-2xl leading-tight">
            {formal
              ? t("app.tour.offerTitleFormal")
              : name
                ? t("app.tour.offerTitleName", { name })
                : t("app.tour.offerTitle")}
          </DialogTitle>
          <DialogDescription className="mt-2 text-base leading-relaxed">
            {t(formal ? "app.tour.offerTextFormal" : "app.tour.offerText", {
              count,
            })}
          </DialogDescription>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button ref={startRef} onClick={() => onAnswer(true)}>
              {t("app.tour.start")}
            </Button>
            <Button variant="ghost" onClick={() => onAnswer(false)}>
              {t("app.tour.notNow")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ *
 * Anbieter und Startknopf
 * ------------------------------------------------------------------ */

interface AppTour {
  /** Führung, die zum Konto passt. null: keine (z. B. reine Admin-Konten) */
  audience: TourAudience | null;
  start: (audience?: TourAudience) => void;
}

const TourContext = createContext<AppTour>({ audience: null, start: () => {} });
export const useAppTour = () => useContext(TourContext);

const exists = (name: string) => findTarget([name]) !== null;

/** Wahr, sobald das erste Element der Führung zu sehen ist. Vorher wäre die Seite hinter dem Angebot noch leer. */
function useTargetReady(target: string | null): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    if (!target) return;
    const timer = setInterval(() => {
      if (!exists(target)) return;
      clearInterval(timer);
      setReady(true);
    }, 200);
    return () => clearInterval(timer);
  }, [target]);
  return ready;
}

export function AppTourProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const pathname = usePathname();
  const getRoles = useServerFn(getMyRoles);
  const { data } = useQuery({
    queryKey: ["my-roles"],
    queryFn: () => getRoles(),
  });
  const audience = data
    ? tourAudience(data.roles, user?.user_metadata?.signup_role)
    : null;
  const userId = user?.id;

  const [running, setRunning] = useState<{
    steps: TourStep[];
    home: TourAudience;
  } | null>(null);
  const [answered, setAnswered] = useState(false);
  useEffect(() => setAnswered(false), [userId]);

  const start = useCallback(
    (which: TourAudience | undefined = audience ?? undefined) => {
      if (!which) return;
      if (userId) writeTourState(userId, "seen");
      // Diese Führungen zeigen die normale Ansicht. Mit der gemerkten einfachen kämen sie nie auf die Übersicht.
      if (!which.startsWith("simple")) rememberSimpleView(userId, null);
      setRunning({ steps: tourSteps(which, exists), home: which });
    },
    [audience, userId],
  );
  const end = (finished: boolean) => {
    // Wer bis zum Schluss dabei war, steht wieder dort, wo es losging. Beim Abbrechen bleibt man, wo man ist.
    if (finished && running) void navigate({ to: tourHome(running.home) });
    setRunning(null);
  };

  const home = audience && pathname === tourHome(audience) ? audience : null;
  // Eltern, die über den Link einer Freigabe-Mail kommen, haben gerade etwas anderes vor.
  const busy =
    typeof window !== "undefined" &&
    /[?&](request|angebot)=/.test(window.location.search);
  const wanted =
    !!userId &&
    !!home &&
    !running &&
    !answered &&
    !busy &&
    shouldOfferTour(home, readTourState(userId), user?.created_at);
  const first =
    wanted && home ? tourSteps(home, () => true)[0].targets[0] : null;
  const ready = useTargetReady(first);

  const value = useMemo(() => ({ audience, start }), [audience, start]);
  return (
    <TourContext.Provider value={value}>
      {children}
      {wanted && ready && home && userId && (
        <TourOffer
          audience={home}
          name={data?.profile?.display_name?.trim().split(/\s+/)[0] ?? ""}
          count={tourSteps(home, exists).length}
          onAnswer={(yes) => {
            writeTourState(userId, "seen");
            setAnswered(true);
            if (yes) start(home);
          }}
        />
      )}
      {running && <TourStage steps={running.steps} onEnd={end} />}
    </TourContext.Provider>
  );
}

/** Startet die Führung von Hand. Ohne passende Führung erscheint nichts. */
export function TourStartButton({
  tour,
  ...props
}: { tour?: TourAudience } & Omit<ButtonProps, "onClick">) {
  const { t } = useI18n();
  const { audience, start } = useAppTour();
  if (!tour && !audience) return null;
  return (
    <Button
      variant="outline"
      data-tour="tour-start"
      {...props}
      onClick={() => start(tour)}
    >
      <Footprints aria-hidden />
      {t("app.tour.start")}
    </Button>
  );
}
