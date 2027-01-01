import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  CircleHelp,
  LayoutDashboard,
  LogOut,
  UserRound,
} from "lucide-react";
import { LanguageSwitch } from "@/components/language-switch";
import { useUnsavedGuard } from "@/components/simple/unsaved";
import {
  BigButton,
  NoticeBar,
  NoticeContext,
  type Notice,
} from "@/components/simple/simple-parts";
import { useAuth } from "@/lib/auth";
import type { SimpleTarget } from "@/lib/simple-view";
import { useStoredState } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

/* Der Rahmen der einfachen Ansicht, gleich für Auftraggeber, Helfer und Eltern: Kopfzeile, Schriftgröße, vier Bereiche. */

/** Schriftgröße der ganzen Seite in Prozent. Alles ist in rem gesetzt und wächst deshalb mit. */
const TEXT_SIZES = [
  { percent: 100, label: "app.simpleView.normalText", className: "text-lg" },
  { percent: 115, label: "app.simpleView.largeText", className: "text-2xl" },
  { percent: 132, label: "app.simpleView.veryLargeText", className: "text-3xl" },
] as const;
const isTextSize = (v: unknown): v is number =>
  TEXT_SIZES.some((s) => s.percent === v);

/** Was seltener gebraucht wird, steht kleiner in der Kopfzeile. */
const EXTRA_PAGES = [
  { seite: "hilfe", label: "app.simpleView.help", icon: CircleHelp },
  { seite: "daten", label: "app.simpleView.myData", icon: UserRound },
] as const;

/** Gut lesbares App-Design auf <body> - so gilt es auch für Dialoge - und Schriftgröße auf <html>. */
function useSimpleLook(percent: number) {
  useLayoutEffect(() => {
    document.body.classList.add("gm-simple");
    return () => document.body.classList.remove("gm-simple");
  }, []);
  useLayoutEffect(() => {
    document.documentElement.style.fontSize = `${percent}%`;
    return () => {
      document.documentElement.style.fontSize = "";
    };
  }, [percent]);
}

const isIdList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

/** Abgesagte Termine, die jemand schon mit "OK, verstanden" weggelegt hat */
export function useSeenCancelled() {
  const [seen, setSeen] = useStoredState<string[]>(
    "gm-simple-cancelled-seen",
    [],
    isIdList,
  );
  return {
    seen,
    markSeen: (ids: string[]) =>
      setSeen((prev) => [...prev, ...ids].slice(-200)),
  };
}

const PLACE_KEYS = ["seite", "helfer", "teil", "person", "anfrage"] as const;
const placeOf = (target: SimpleTarget) =>
  PLACE_KEYS.map((k) => target[k] ?? "").join("|");

/** Wechseln zwischen den Seiten: wo es beginnt, was die Vorlesefunktion liest und wann Meldungen verschwinden. */
export function useSimpleFrame({
  target,
  onNavigate,
  jump = null,
}: {
  target: SimpleTarget;
  onNavigate: (target: SimpleTarget) => void;
  /** id des Abschnitts, zu dem diese Seite springt, statt oben zu beginnen */
  jump?: string | null;
}) {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [notice, setNotice] = useState<Notice | null>(null);
  const main = useRef<HTMLElement>(null);
  const place = placeOf(target);
  const shownPlace = useRef(place);

  // Jede Seite beginnt oben. Läuft vor den Effekten der Helferseite, die danach zu Formular oder Nachrichten springt.
  // Bei großer Schrift am Handy füllen die Knöpfe oben fast den Bildschirm. Nach dem Antippen stünde die neue Seite dann
  // unsichtbar darunter: Deshalb rückt alles über den vier Bereichen aus dem Bild.
  const areas = useRef<HTMLElement>(null);
  const toTop = useCallback(() => {
    window.scrollTo({ top: 0 });
    if (main.current && main.current.getBoundingClientRect().top > window.innerHeight / 2)
      areas.current?.scrollIntoView();
  }, []);
  useLayoutEffect(() => {
    if (shownPlace.current === place) return;
    shownPlace.current = place;
    toTop();
  }, [place, toTop]);

  // Nach einem Seitenwechsel steht der Fokus am Anfang der neuen Seite: Die Vorlesefunktion liest ihre Überschrift, und die
  // Tab-Taste macht dort weiter. Beim ersten Öffnen nicht, da liest sie ohnehin von oben.
  const focusedPlace = useRef(place);
  useEffect(() => {
    if (focusedPlace.current === place) return;
    focusedPlace.current = place;
    const start =
      (jump && document.getElementById(jump)) ||
      main.current?.querySelector("h1") ||
      main.current;
    if (!start) return;
    start.tabIndex = -1;
    start.focus({ preventScroll: true });
  }, [place, jump]);

  return {
    notice,
    setNotice,
    main,
    areas,
    /** Eine Rückmeldung ("Anfrage ist angekommen") soll den Seitenwechsel nach dem Abschicken überstehen. */
    show: onNavigate,
    /** Beim nächsten Antippen soll sie aber verschwinden. */
    go: (next: SimpleTarget) => {
      setNotice(null);
      // Schon dort: Dann wechselt nichts, und es geht nur wieder nach oben.
      if (placeOf(next) === place) toTop();
      else onNavigate(next);
    },
    leave: async () => {
      await signOut();
      // Gefragt wurde schon vorher. Jetzt ist die Sitzung zu Ende, und niemand soll auf der Seite hängen bleiben.
      void navigate({ to: "/", ignoreBlocker: true });
    },
  };
}

export interface SimpleArea {
  seite: SimpleTarget["seite"];
  label: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  /** Wie viel dort wartet */
  count?: number;
}

export function SimpleFrame({
  frame,
  seite,
  areas,
  activeArea,
  onLeave,
  onBack,
  banner,
  failed,
  onRetry,
  children,
}: {
  frame: ReturnType<typeof useSimpleFrame>;
  seite: SimpleTarget["seite"];
  /** Die vier Bereiche, die immer oben stehen */
  areas: readonly SimpleArea[];
  activeArea: SimpleTarget["seite"];
  /** Jemand möchte ausdrücklich zurück zur normalen Ansicht */
  onLeave: () => void;
  /** Auf einer Unterseite: zurück zur Liste */
  onBack?: () => void;
  banner?: ReactNode;
  failed: boolean;
  onRetry: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const guard = useUnsavedGuard();
  const { notice, setNotice, go, leave } = frame;
  const [textSize, setTextSize] = useStoredState<number>(
    "gm-simple-text-size",
    100,
    isTextSize,
  );
  useSimpleLook(textSize);

  return (
    <NoticeContext.Provider value={setNotice}>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-sidebar px-4 py-3 sm:gap-x-6 sm:px-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="font-brand text-2xl text-primary">
              GreenMatch
            </span>
            <LanguageSwitch className="h-12 text-lg [&_button]:min-w-12" />
          </div>
          <div
            role="group"
            aria-label={t("app.simpleView.textSize")}
            data-tour="simple-text-size"
            className="flex items-center gap-2"
          >
            <span aria-hidden className="hidden pr-1 text-lg font-semibold sm:inline">
              {t("app.simpleView.text")}
            </span>
            {TEXT_SIZES.map((s) => (
              <button
                key={s.percent}
                type="button"
                aria-label={t(s.label)}
                title={t(s.label)}
                aria-pressed={textSize === s.percent}
                onClick={() => setTextSize(s.percent)}
                className={cn(
                  "flex size-12 items-center justify-center rounded-xl border border-input font-bold leading-none",
                  s.className,
                  textSize === s.percent
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-secondary/60 hover:bg-accent",
                )}
              >
                A
              </button>
            ))}
          </div>
          <nav className="-mx-2 grid w-full grid-cols-2 items-center gap-x-2 font-semibold sm:mx-0 sm:flex sm:flex-wrap sm:w-auto sm:gap-x-6 sm:text-lg">
            {EXTRA_PAGES.map(({ seite: key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                aria-current={seite === key ? "page" : undefined}
                onClick={() => go({ seite: key })}
                className={cn(
                  "flex min-h-12 items-center gap-2 rounded-xl px-2 text-left sm:px-3 hover:bg-accent",
                  seite === key && "bg-accent underline underline-offset-4",
                )}
              >
                <Icon aria-hidden className="size-5 shrink-0 text-primary" />
                {t(label)}
              </button>
            ))}
            <Link
              to="/dashboard"
              onClick={(e) => {
                // Erst fragen, dann gehen: Wer doch beim Formular bleibt, behält auch die einfache Ansicht.
                e.preventDefault();
                guard(onLeave);
              }}
              className="flex min-h-12 items-center gap-2 rounded-xl px-2 sm:px-3 hover:bg-accent"
            >
              <LayoutDashboard aria-hidden className="size-5 shrink-0 text-primary" />
              {t("app.simpleView.toTheNormalView")}
            </Link>
            <button
              type="button"
              className="flex min-h-12 items-center gap-2 rounded-xl px-2 sm:px-3 hover:bg-accent"
              onClick={() => guard(() => void leave())}
            >
              <LogOut aria-hidden className="size-5 shrink-0 text-primary" />
              {t("app.common.signOut")}
            </button>
          </nav>
        </header>

        <nav
          ref={frame.areas}
          aria-label={t("app.common.sections")}
          className="border-b border-border bg-sidebar px-4 py-3 sm:px-6"
        >
          <ul className="mx-auto grid max-w-4xl grid-cols-2 gap-3 md:grid-cols-4">
            {areas.map(({ seite: key, label, icon: Icon, count = 0 }) => {
              const active = key === activeArea;
              return (
                <li key={label}>
                  <button
                    type="button"
                    data-tour={key && `simple-nav-${key}`}
                    aria-current={active ? "page" : undefined}
                    onClick={() => go(key ? { seite: key } : {})}
                    className={cn(
                      "relative flex min-h-14 h-full w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2 text-xl font-semibold leading-tight transition-colors md:flex-row md:gap-2",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input hover:bg-accent",
                    )}
                  >
                    <Icon aria-hidden className="size-6 shrink-0" />
                    <span className="max-w-full hyphens-auto [overflow-wrap:anywhere]">{t(label)}</span>
                    {count > 0 && (
                      <span
                        className="absolute -right-1 -top-2 flex size-7 items-center justify-center rounded-full bg-sun text-base font-bold text-foreground"
                        aria-label={t("app.simpleView.waitingForYou", { count })}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Auf schmalen Handys mit großer Schrift passen lange Wörter sonst nicht in die Zeile. */}
        <main ref={frame.main} className="hyphens-auto break-words outline-none sm:hyphens-manual [&_h1]:outline-none [&_section]:outline-none min-w-0 flex-1 px-4 pb-40 pt-8 sm:px-10">
          <div className="mx-auto max-w-4xl">
            {onBack && (
              <BigButton look="plain" className="mb-8" onClick={onBack}>
                <ArrowLeft aria-hidden className="size-6" />
                {t("app.simpleView.backToTheSelection")}
              </BigButton>
            )}
            {banner}
            {failed && (
              <div className="mx-auto mb-10 max-w-4xl space-y-4 rounded-3xl border border-destructive bg-card p-6">
                <p className="text-xl">
                  {t("app.simpleView.partOfThePageCouldnt")}
                </p>
                <BigButton onClick={onRetry}>
                  {t("app.common.tryAgain")}
                </BigButton>
              </div>
            )}
            {children}
          </div>
        </main>
        <NoticeBar notice={notice} onClose={() => setNotice(null)} />
      </div>
    </NoticeContext.Provider>
  );
}

/** Steht über jeder Seite, solange der Ausweis nicht geprüft ist. */
export function IdBanner({
  status,
  hint,
  reason,
  onStart,
}: {
  status: string;
  /** Was ohne die Prüfung nicht geht */
  hint: string;
  /** Warum der letzte Ausweis abgelehnt wurde */
  reason?: string | null;
  onStart: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="mx-auto mb-10 max-w-4xl space-y-3 rounded-3xl border border-warning-line bg-warning-soft p-6 text-xl">
      {status === "in_review" || status === "suspended" ? (
        <p>
          {t(
            status === "suspended"
              ? "app.simpleView.suspended"
              : "app.simpleView.wereCheckingYourIdRight",
          )}
        </p>
      ) : (
        <>
          <p>
            <strong>
              {t(
                status === "rejected"
                  ? "app.simpleView.idRejected"
                  : status === "reverification_required"
                    ? "app.simpleView.idAgain"
                    : "app.simpleView.yourIdIsStillMissing",
              )}
            </strong>{" "}
            {hint}
          </p>
          {reason && <p>{reason}</p>}
          <BigButton onClick={onStart}>{t("app.idCheck.start")}</BigButton>
        </>
      )}
    </div>
  );
}
