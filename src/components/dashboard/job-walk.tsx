import { Check, Footprints, ListChecks, Send, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Sign } from "@/components/dashboard/walk-scene";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatBerlinTime } from "@/lib/berlin-time";
import { useI18n } from "@/lib/i18n";
import {
  NOTE_LENGTH,
  checkText,
  checksFor,
  openPoints,
  stopsFor,
  wishText,
  wishesOf,
  type CheckId,
  type StopId,
  type Visit,
} from "@/lib/job-walk";
import { sunset, timeHints } from "@/lib/sunlight";
import { cn } from "@/lib/utils";

/** Die Stationen in ihrer Reihenfolge */
export const walkRoute = (
  service: string,
  visit: Visit,
  mode: "brief" | "check",
): CheckId[] =>
  mode === "check"
    ? checksFor(service, visit)
    : stopsFor(service).map((s) => s.id);

export function walkSigns(
  service: string,
  visit: Visit,
  mode: "brief" | "check" | "look",
  t: ReturnType<typeof useI18n>["t"],
): Sign[] {
  if (mode === "look") return [];
  if (mode === "check")
    return checksFor(service, visit).map((id) => ({
      id,
      label: checkText(id, visit, t),
      state: visit.checks[id],
    }));
  const wishes = wishesOf(service, visit);
  return stopsFor(service).map(({ id }) => {
    const wish = wishes.find((w) => w.id === id);
    return {
      id,
      label: t(`app.walk.${id}`),
      text: wish && wishText(wish, t),
    };
  });
}

const CHOICE =
  "flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2 text-left font-medium leading-tight transition-[translate,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:translate-y-0.5 motion-reduce:transition-none";
const CHOSEN =
  "border-[#16241b] bg-primary text-primary-foreground shadow-[3px_3px_0_var(--edge-shadow)]";
const FREE = "border-input bg-card hover:border-foreground";

/** Eine Station: die Frage und ihre Antworten */
export function WalkStop({
  service,
  mode,
  at,
  visit,
  onChange,
  onClose,
}: {
  service: string;
  mode: "brief" | "check";
  at: CheckId;
  visit: Visit;
  onChange: (next: Partial<Visit>) => void;
  /** Zurück zum Auftrag. Alles Angegebene bleibt. */
  onClose: () => void;
}) {
  const { t } = useI18n();
  const title = useRef<HTMLHeadingElement>(null);
  // Vorleseprogramme und Tastatur gehen mit zur nächsten Station.
  useEffect(() => title.current?.focus({ preventScroll: true }), [at]);

  const ids = walkRoute(service, visit, mode);
  const wish = wishesOf(service, visit).find((w) => w.id === at);
  const options = stopsFor(service).find((s) => s.id === at)?.options ?? [];

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {t("app.walk.step", { n: ids.indexOf(at) + 1, count: ids.length })}
          </p>
          <Button
            variant="link"
            className="h-auto min-h-11 px-0"
            onClick={onClose}
          >
            {t("app.walk.finish")}
          </Button>
        </div>
        <h2
          ref={title}
          tabIndex={-1}
          id="walk-question"
          className="font-brand text-2xl leading-tight outline-none"
        >
          {mode === "check" ? checkText(at, visit, t) : t(`app.walk.${at}Ask`)}
        </h2>
        {mode === "check" && at !== "note" && wish && (
          <p className="text-muted-foreground">
            {t(`app.walk.${wish.id}`)}: {wishText(wish, t)}
          </p>
        )}
      </div>

      {mode === "check" ? (
        <div
          role="group"
          aria-labelledby="walk-question"
          className="grid grid-cols-2 gap-2.5"
        >
          {(["ok", "open"] as const).map((state) => {
            const on = visit.checks[at] === state;
            const Icon = state === "ok" ? Check : X;
            return (
              <button
                key={state}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  onChange({
                    checks: { ...visit.checks, [at]: on ? undefined : state },
                  })
                }
                className={cn(CHOICE, on ? CHOSEN : FREE)}
              >
                {t(state === "ok" ? "app.walk.ok" : "app.walk.missing")}
                <Icon aria-hidden="true" className="size-5 shrink-0" />
              </button>
            );
          })}
        </div>
      ) : at === "note" ? (
        <div className="space-y-2">
          <Label
            htmlFor="walk-note"
            className="font-normal text-muted-foreground"
          >
            {t("app.walk.noteHint")}
          </Label>
          <Textarea
            id="walk-note"
            rows={3}
            maxLength={NOTE_LENGTH}
            value={visit.note}
            onChange={(e) => onChange({ note: e.target.value })}
          />
        </div>
      ) : (
        <div
          role="group"
          aria-labelledby="walk-question"
          className="grid gap-2.5"
        >
          {options.map((option) => {
            const on = visit.wishes[at as StopId] === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  onChange({
                    wishes: { ...visit.wishes, [at]: on ? undefined : option },
                  })
                }
                className={cn(CHOICE, on ? CHOSEN : FREE)}
              >
                <span className="first-letter:uppercase">
                  {t(`app.walk.${at}.${option}`)}
                </span>
                {on && <Check aria-hidden="true" className="size-5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Der Rundgang auf einen Blick: was vereinbart ist oder was noch fehlt, und wie es weitergeht */
export function WalkSummary({
  service,
  mode,
  visit,
  text,
  openText,
  helperName,
  hasLast,
  sending,
  inlineSend,
  onStart,
  onLast,
  onSend,
}: {
  service: string;
  mode: "brief" | "check";
  visit: Visit;
  /** Wortlaut der Nachrichten, wie sie jetzt aussähen */
  text: string;
  openText: string;
  /** null: Es steht noch kein Helfer fest. */
  helperName: string | null;
  hasLast: boolean;
  sending: boolean;
  /** Steht der Knopf zum Schicken hier oder ist er unten die Hauptaktion? */
  inlineSend: boolean;
  onStart: (at?: CheckId) => void;
  onLast: () => void;
  onSend: (field: "sent" | "sentOpen") => void;
}) {
  const { t } = useI18n();
  const wishes = wishesOf(service, visit);
  const checks = checksFor(service, visit).filter((id) => visit.checks[id]);
  const open = openPoints(service, visit);
  const check = mode === "check";
  const empty = check ? !checks.length : !wishes.length;
  const name = helperName ?? "";

  const status = check
    ? open.length > 0 && visit.sentOpen === openText
      ? t("app.walk.sentOpen", { name })
      : null
    : wishes.length === 0
      ? null
      : !helperName
        ? t("app.walk.localLater")
        : visit.sent === text
          ? t("app.walk.sent", { name })
          : visit.sent
            ? t("app.walk.changed")
            : t("app.walk.local");

  return (
    <section
      aria-labelledby="walk-title"
      className={cn(
        "space-y-3",
        // Solange nichts angegeben ist, soll man die Stelle nicht übersehen.
        empty &&
          !check &&
          "rounded-xl border border-warning-line bg-warning-soft p-4",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 id="walk-title" className="font-brand text-lg">
          {t(check ? "app.walk.checkTitle" : "app.walk.title")}
        </h3>
        {!empty && (
          <Button
            variant="link"
            className="h-auto min-h-11 px-0"
            onClick={() => onStart()}
          >
            {t("app.walk.edit")}
          </Button>
        )}
      </div>

      {empty ? (
        <>
          <p className={check ? "text-muted-foreground" : undefined}>
            {t(check ? "app.walk.checkIntro" : "app.walk.intro")}
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            <Button
              variant={check ? "outline" : "default"}
              onClick={() => onStart()}
            >
              {check ? (
                <Footprints aria-hidden="true" className="size-4" />
              ) : (
                <ListChecks aria-hidden="true" className="size-4" />
              )}
              {t(check ? "app.walk.checkStart" : "app.walk.start")}
            </Button>
            {!check && hasLast && (
              <Button variant="link" className="px-0" onClick={onLast}>
                {t("app.walk.last")}
              </Button>
            )}
          </div>
        </>
      ) : (
        <ul className="divide-y divide-border border-y border-border">
          {check
            ? checks.map((id) => (
                <li
                  key={id}
                  className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm"
                >
                  <span>{checkText(id, visit, t)}</span>
                  <span className="flex shrink-0 items-center gap-1.5 font-semibold">
                    {visit.checks[id] === "ok" ? (
                      <Check
                        aria-hidden="true"
                        className="size-4 text-primary"
                      />
                    ) : (
                      <X
                        aria-hidden="true"
                        className="size-4 text-destructive"
                      />
                    )}
                    {t(
                      visit.checks[id] === "ok"
                        ? "app.walk.ok"
                        : "app.walk.missing",
                    )}
                  </span>
                </li>
              ))
            : wishes.map((w) => (
                <li
                  key={w.id}
                  className="flex min-h-11 items-center justify-between gap-4 py-2 text-sm"
                >
                  <span className="shrink-0 text-muted-foreground">
                    {t(`app.walk.${w.id}`)}
                  </span>
                  <span className="min-w-0 break-words text-right font-semibold">
                    {wishText(w, t)}
                  </span>
                </li>
              ))}
        </ul>
      )}

      {status && (
        <p
          role="status"
          className="flex items-center gap-1.5 text-sm text-muted-foreground"
        >
          {(visit.sent === text || check) && (
            <Check aria-hidden="true" className="size-4 text-primary" />
          )}
          {status}
        </p>
      )}
      {!check &&
        inlineSend &&
        helperName &&
        wishes.length > 0 &&
        visit.sent !== text && (
          <Button
            variant="outline"
            className="h-auto whitespace-normal"
            disabled={sending}
            onClick={() => onSend("sent")}
          >
            <Send aria-hidden="true" className="size-4" />
            {t(visit.sent ? "app.walk.resend" : "app.walk.send", { name })}
          </Button>
        )}
      {check &&
        helperName &&
        open.length > 0 &&
        visit.sentOpen !== openText && (
          <Button
            variant="outline"
            className="h-auto whitespace-normal"
            disabled={sending}
            onClick={() => onSend("sentOpen")}
          >
            <Send aria-hidden="true" className="size-4" />
            {t("app.walk.sendOpen", { name })}
          </Button>
        )}
    </section>
  );
}

/** Was zu dieser Uhrzeit zu bedenken ist. Das Bild darüber zeigt dasselbe als Licht. */
export function TimeNotes({
  service,
  date,
  minutes,
}: {
  service: string;
  date: Date;
  minutes: number;
}) {
  const { t, intl } = useI18n();
  const hints = timeHints(service, date, minutes);
  const five = 5 * 60_000;
  const set = new Date(Math.round(sunset(date).getTime() / five) * five);
  const morning = date.getTime() + minutes * 60_000 < set.getTime();
  return (
    <div
      className="space-y-1.5 text-sm text-muted-foreground"
      aria-live="polite"
    >
      <p>{t("app.walkHint.light")}</p>
      {hints.map((hint) => (
        <p key={hint} className="border-l-4 border-input pl-3 text-foreground">
          {hint === "quiet"
            ? t("app.walkHint.quiet")
            : morning
              ? t("app.walkHint.darkMorning")
              : t("app.walkHint.dark", { time: formatBerlinTime(set, intl) })}
        </p>
      ))}
    </div>
  );
}
