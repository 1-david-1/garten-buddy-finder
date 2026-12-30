import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, ClipboardCheck } from "lucide-react";
import { useId, useState } from "react";
import { useI18n } from "@/lib/i18n";
import {
  progress,
  remindersFor,
  type Reminder,
  type Section,
  type WalkMessages,
} from "@/lib/job-reminders";
import { getWalkMessages } from "@/lib/job-reminders.functions";
import { useChecklist } from "@/lib/use-checklist";
import { cn } from "@/lib/utils";

const TITLES: Record<Section["id"], string> = {
  open: "app.reminders.sectionOpen",
  before: "app.reminders.sectionBefore",
  work: "app.reminders.sectionWork",
  leave: "app.reminders.sectionLeave",
};

export type ReminderJob = { id: string; serviceType: string; customerName: string };

/** Was die Auftraggeber zu den Aufträgen dieses Helfers geschickt haben */
export function useWalkMessages() {
  const load = useServerFn(getWalkMessages);
  const { data, isFetching } = useQuery({
    queryKey: ["walk-messages"],
    queryFn: () => load(),
  });
  return {
    /** Geladen ist nichts mehr zu erwarten, und zu diesem Auftrag fehlt die Antwort. */
    failed: (gigId: string) => !isFetching && !data?.[gigId],
    /** undefined: nicht bekannt, auch bei einem eben erst zugesagten Auftrag */
    of: (gigId: string): WalkMessages | undefined => data?.[gigId],
  };
}
type Walks = ReturnType<typeof useWalkMessages>;

function useReminders(job: ReminderJob, walks: Walks) {
  const { t } = useI18n();
  // Dieselben Haken unter „Meine Einsätze“ und auf der Startseite
  const { checked, toggle } = useChecklist(`job-reminders:${job.id}`);
  const sections = remindersFor(
    { service: job.serviceType, name: job.customerName, walk: walks.of(job.id) },
    t,
  );
  return { sections, checked, toggle, known: !!walks.of(job.id) };
}

function Points({
  points,
  labelledBy,
  checked,
  onToggle,
  strong,
}: {
  points: Reminder[];
  labelledBy: string;
  checked: Record<string, boolean>;
  onToggle: (key: string) => void;
  strong?: boolean;
}) {
  return (
    <ul aria-labelledby={labelledBy}>
      {points.map(({ key, text }) => (
        <li key={key}>
          <label
            className={cn(
              "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 text-sm leading-snug has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              strong ? "font-medium hover:bg-foreground/5" : "hover:bg-muted",
            )}
          >
            <input
              type="checkbox"
              checked={!!checked[key]}
              onChange={() => onToggle(key)}
              className="size-5 shrink-0 accent-primary outline-none"
            />
            <span
              className={cn(
                "min-w-0 whitespace-pre-line break-words",
                checked[key] && "text-muted-foreground line-through",
              )}
            >
              {text}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function Failed({ job }: { job: ReminderJob }) {
  const { t } = useI18n();
  return (
    <p role="status" className="rounded-lg border border-warning-line px-3 py-2 text-sm">
      {t("app.reminders.failed", { name: job.customerName })}
    </p>
  );
}

function Sections({
  job,
  sections,
  checked,
  toggle,
}: Pick<ReturnType<typeof useReminders>, "sections" | "checked" | "toggle"> & { job: ReminderJob }) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="@container">
      <div className="grid gap-x-6 gap-y-6 @3xl:grid-cols-3">
        {sections.map((s) => (
          <section
            key={s.id}
            aria-labelledby={`${id}-${s.id}`}
            className={cn("min-w-0 space-y-2", s.id === "open" && "@3xl:col-span-3")}
          >
            <h4 id={`${id}-${s.id}`} className="px-3.5 font-brand text-lg leading-tight">
              {t(TITLES[s.id])}
            </h4>
            {/* Butterblume: Das hat der Auftraggeber selbst gesagt, daran misst er die Arbeit. */}
            {s.wishes.length > 0 && (
              <div className="rounded-xl border border-warning-line bg-warning-soft p-1.5">
                <p
                  id={`${id}-${s.id}-wishes`}
                  className="mx-0.5 mb-1 mt-0.5 w-fit max-w-full break-words rounded-lg bg-sun px-2 py-0.5 text-sm font-semibold text-[#16241b]"
                >
                  {t(s.id === "open" ? "app.reminders.openFrom" : "app.reminders.wishesFrom", {
                    name: job.customerName,
                  })}
                </p>
                <Points
                  strong
                  points={s.wishes}
                  labelledBy={`${id}-${s.id}-wishes`}
                  checked={checked}
                  onToggle={toggle}
                />
              </div>
            )}
            {s.general.length > 0 && (
              <div className="px-1.5">
                <p
                  id={`${id}-${s.id}-general`}
                  className={cn(
                    "px-2 pt-1 text-sm text-muted-foreground",
                    s.wishes.length === 0 && "sr-only",
                  )}
                >
                  {t("app.reminders.general")}
                </p>
                <Points
                  points={s.general}
                  labelledBy={`${id}-${s.id}-general`}
                  checked={checked}
                  onToggle={toggle}
                />
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

function Progress({
  sections,
  checked,
  known,
}: Pick<ReturnType<typeof useReminders>, "sections" | "checked" | "known">) {
  const { t } = useI18n();
  const { done, count } = progress(sections, checked);
  return (
    <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
      {/* „Alles erledigt“ erst, wenn auch die Wünsche da sind */}
      {known && done === count ? t("app.reminders.done") : t("app.reminders.progress", { done, count })}
    </span>
  );
}

/** Die ganze Liste mit Überschrift, für die Startseite. Je Auftrag mit eigenem key einsetzen. */
export function JobReminders({ job, walks }: { job: ReminderJob; walks: Walks }) {
  const reminders = useReminders(job, walks);
  return (
    <div className="space-y-4">
      <p className="px-3.5">
        <Progress {...reminders} />
      </p>
      {walks.failed(job.id) && <Failed job={job} />}
      <Sections job={job} {...reminders} />
    </div>
  );
}

/**
 * Zum Aufklappen in der Auftragsliste. finished: Der Auftrag ist abgeschlossen, aber noch nicht bezahlt. Dann zählt nur, was dem
 * Auftraggeber noch fehlt.
 */
export function JobRemindersFold({
  job,
  walks,
  startOpen,
  finished = false,
}: {
  job: ReminderJob & { title: string };
  walks: Walks;
  startOpen: boolean;
  finished?: boolean;
}) {
  const { t, tm } = useI18n();
  const id = useId();
  const { sections: all, ...ticks } = useReminders(job, walks);
  const sections = finished ? all.filter((s) => s.id === "open") : all;
  const [chosen, setChosen] = useState<boolean | null>(null);
  const isOpen = chosen ?? (startOpen || all.some((s) => s.id === "open"));
  const failed = walks.failed(job.id);
  if (!sections.length) return failed ? <Failed job={job} /> : null;
  return (
    // Am Handy über die ganze Breite, auch unter dem Bild der Leistung
    <div className="rounded-xl border border-border max-sm:-ml-14">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setChosen(!isOpen)}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ClipboardCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-medium">
            {t("app.reminders.title")}
            <span className="sr-only">, {tm(job.title)}</span>
          </span>
          <Progress sections={sections} checked={ticks.checked} known={ticks.known} />
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn("size-5 shrink-0 transition-transform motion-reduce:transition-none", isOpen && "rotate-180")}
        />
      </button>
      {/* Auch zugeklappt zu sehen, sonst wirkt die Liste vollständig. */}
      {failed && (
        <div className="px-3 pb-3 pt-1">
          <Failed job={job} />
        </div>
      )}
      <div id={id} hidden={!isOpen} className="px-1.5 pb-3 pt-2 sm:px-3">
        <Sections job={job} sections={sections} checked={ticks.checked} toggle={ticks.toggle} />
      </div>
    </div>
  );
}
