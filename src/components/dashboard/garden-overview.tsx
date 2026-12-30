import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { OverviewJob } from "@/components/dashboard/job-overview";
import { GardenCanvas } from "@/components/dashboard/job-stage";
import type { Zone } from "@/components/landing/garden-path";
import { useReturnFocus } from "@/components/guest/use-return-focus";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import {
  EMPTY_NOTES,
  ZONES,
  gardenState,
  isGardenNotes,
  resting,
  visibleGrowth,
  type GardenNotes,
  type ZoneState,
} from "@/lib/garden-growth";
import { ARRIVED, overviewView } from "@/lib/garden-work";
import { useI18n } from "@/lib/i18n";
import { SPOTS, jobSigns } from "@/lib/job-overview";
import { SERVICE_TYPES } from "@/lib/service-types";
import { useStoredState } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";

/** Womit der Auftrag vorausgefüllt wird */
const SERVICE: Record<Zone, string> = {
  lawn: "rasenmähen",
  leaves: "laub",
  bed: "blumenbeete",
  hedge: "heckenschnitt",
};
const DUE_TITLE: Record<Zone, string> = {
  lawn: "app.garden.dueLawn",
  leaves: "app.garden.dueLeaves",
  bed: "app.garden.dueBed",
  hedge: "app.garden.dueHedge",
};

const SIGN =
  "absolute min-h-11 max-w-[42%] -translate-x-1/2 -translate-y-full rounded-xl border-2 border-[#16241b] px-2.5 py-1 text-left text-[0.6875rem] font-medium leading-tight text-[#16241b] shadow-[3px_3px_0_#16241b] transition-transform hover:-translate-y-[calc(100%+2px)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:text-xs";

function useSignText() {
  const { t, intl } = useI18n();
  return (job: OverviewJob) =>
    job.headline === "ready" && job.scheduled_at
      ? new Date(job.scheduled_at).toLocaleDateString(intl, {
          timeZone: "Europe/Berlin",
          weekday: "short",
          day: "numeric",
          month: "short",
        })
      : t(`app.jobSign.${job.headline}`);
}

/**
 * Der eigene Garten: Laufende Aufträge hängen als Schild an dem, was bearbeitet wird. Alles andere wächst nach der Jahreszeit
 * (lib/garden-growth.ts) und lässt sich antippen: Helfer suchen, selbst gemacht oder gibt es hier nicht.
 */
export function GardenOverview(props: OverviewProps) {
  const { user } = useAuth();
  // key: Wird das Konto erst später bekannt oder gewechselt, gelten sofort die Angaben dieses Kontos.
  const owner = user?.id ?? "gast";
  return <Garden key={owner} owner={owner} {...props} />;
}

type OverviewProps = {
  /** Alle Aufträge, auch vergangene: Daraus ergibt sich, wann zuletzt etwas gemacht wurde. */
  jobs: (OverviewJob & { updated_at: string })[];
  /** Laufende Aufträge, die wichtigsten zuerst */
  active: OverviewJob[];
  onSelect: (id: string) => void;
};

function Garden({
  owner,
  jobs,
  active,
  onSelect,
}: OverviewProps & { owner: string }) {
  const { t, tm } = useI18n();
  const signText = useSignText();
  const [notes, setNotes] = useStoredState<GardenNotes>(
    `gm-garden:v1:${owner}`,
    EMPTY_NOTES,
    isGardenNotes,
  );
  const [zone, setZone] = useState<Zone | null>(null);
  const [now] = useState(() => new Date());

  const state = gardenState(jobs, notes, now);
  const grown = visibleGrowth(state);
  const [live] = useState(() => ({ grown }));
  const expected = active.some((j) =>
    ["ready", "check", "working"].includes(j.headline),
  );
  const view = useMemo(() => overviewView(live, expected), [live, expected]);

  const signs = jobSigns(active);
  const free = ZONES.filter((z) => !state[z].ordered && !state[z].none);
  const due = free.filter((z) => state[z].due);
  const hidden = ZONES.filter((z) => state[z].none);
  const waiting = active.filter((j) => j.urgent).length;

  /** Antwort übernehmen, mit der Möglichkeit, es sich anders zu überlegen */
  const answer = (next: GardenNotes, message: string) => {
    const before = notes;
    setNotes(next);
    setZone(null);
    toast.success(message, {
      action: { label: t("app.garden.undo"), onClick: () => setNotes(before) },
    });
  };

  const headline =
    waiting > 1
      ? t("app.jobOverview.waitingMany", { count: waiting })
      : waiting === 1
        ? t("app.jobOverview.waitingOne")
        : due.length > 1
          ? t("app.garden.dueMany")
          : due.length === 1
            ? t(DUE_TITLE[due[0]])
            : active.length > 0
              ? t("app.jobOverview.running")
              : jobs.length > 0
                ? t("app.jobOverview.allDone")
                : t("app.jobOverview.empty");

  const zoneFocus = useReturnFocus();

  return (
    <>
      <GardenCanvas
        view={view}
        live={live}
        grown={grown}
        from={0}
        to={expected ? ARRIVED : 0}
        story={`garten-${expected}`}
        className="-mx-4 md:mx-0"
      >
        {free.map((z) => {
          const { left, top, tilt } = SPOTS[z];
          return (
            <button
              key={z}
              type="button"
              onClick={() => setZone(z)}
              style={{ left: `${left}%`, top: `${top}%`, rotate: `${tilt}deg` }}
              className={
                state[z].due
                  ? cn(SIGN, "bg-white")
                  : "group absolute flex min-h-11 min-w-11 -translate-x-1/2 -translate-y-full items-center justify-center focus-visible:outline-none"
              }
            >
              {state[z].due ? (
                <>
                  <span className="block">{t(`app.garden.${z}`)}</span>
                  <span className="block whitespace-nowrap font-brand text-base leading-tight sm:text-lg">
                    {t("app.garden.due")}
                  </span>
                </>
              ) : (
                <span className="rounded-lg border-2 border-[#16241b] bg-white/90 px-2 py-0.5 text-xs font-semibold text-[#16241b] transition-colors group-hover:bg-white group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2">
                  {t(`app.garden.${z}`)}
                </span>
              )}
            </button>
          );
        })}
        {signs.map(({ job, more, left, top, tilt }) => (
          <button
            key={job.id}
            type="button"
            onClick={() => onSelect(job.id)}
            style={{ left: `${left}%`, top: `${top}%`, rotate: `${tilt}deg` }}
            className={cn(SIGN, job.urgent ? "bg-sun" : "bg-white")}
          >
            <span className="block truncate">
              {tm(
                SERVICE_TYPES.find((s) => s.value === job.service_type)
                  ?.label ?? job.title,
              )}
              {more > 0 && ` +${more}`}
            </span>
            <span className="block whitespace-nowrap font-brand text-base leading-tight sm:text-lg">
              {signText(job)}
            </span>
          </button>
        ))}
      </GardenCanvas>

      <h2 className={cn("plate mt-1 text-2xl", waiting > 0 && "plate-sun")}>
        <span>{headline}</span>
      </h2>
      <div className="mt-3 space-y-1 text-sm text-muted-foreground">
        {free.length > 0 && <p>{t("app.garden.hint")}</p>}
        {hidden.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-2">
            {t("app.garden.hidden", {
              names: hidden.map((z) => t(`app.garden.${z}`)).join(", "),
            })}
            <Button
              variant="link"
              className="h-auto px-0"
              onClick={() => setNotes({ ...notes, none: [] })}
            >
              {t("app.garden.back")}
            </Button>
          </p>
        )}
      </div>

      <Dialog open={!!zone} onOpenChange={(open) => !open && setZone(null)}>
        {zone && (
          <ZoneAnswers
            zone={zone}
            state={state[zone]}
            now={now}
            focus={zoneFocus}
            onDone={() =>
              answer(
                {
                  ...notes,
                  done: { ...notes.done, [zone]: new Date().toISOString() },
                },
                t("app.garden.doneToast"),
              )
            }
            onNone={() =>
              answer(
                { ...notes, none: [...notes.none, zone] },
                t("app.garden.noneToast"),
              )
            }
          />
        )}
      </Dialog>
    </>
  );
}

const DAY = 86_400_000;

/** "vor 3 Wochen": so genau, wie es für den Garten zählt */
function ago(iso: string, now: Date, intl: string) {
  const days = Math.max(0, Math.round((now.getTime() - Date.parse(iso)) / DAY));
  const format = new Intl.RelativeTimeFormat(intl, { numeric: "auto" });
  if (days < 14) return format.format(-days, "day");
  if (days < 60) return format.format(-Math.round(days / 7), "week");
  return format.format(-Math.round(days / 30.4), "month");
}

/** Was über einen Bereich bekannt ist, und die drei Antworten dazu */
function ZoneAnswers({
  zone,
  state,
  now,
  focus,
  onDone,
  onNone,
}: {
  zone: Zone;
  state: ZoneState;
  now: Date;
  focus: ReturnType<typeof useReturnFocus>;
  onDone: () => void;
  onNone: () => void;
}) {
  const { t, intl } = useI18n();
  const month = now.getMonth();
  return (
    <DialogContent {...focus} className="sm:max-w-md">
      <DialogTitle className="font-brand text-2xl">
        {t(`app.garden.${zone}`)}
      </DialogTitle>
      <DialogDescription asChild>
        <div className="space-y-2 text-base">
          <p className="font-medium text-foreground">
            {state.last
              ? t(
                  state.by === "self"
                    ? "app.garden.lastSelf"
                    : "app.garden.lastDone",
                  { when: ago(state.last, now, intl) },
                )
              : t("app.garden.unknown")}
          </p>
          {state.due ? (
            <p>{t("app.garden.estimateDue")}</p>
          ) : resting(zone, now) ? (
            <p>
              {t(
                zone === "leaves"
                  ? "app.garden.estimateRestingLeaves"
                  : "app.garden.estimateResting",
              )}
            </p>
          ) : (
            state.last && <p>{t("app.garden.estimateCalm")}</p>
          )}
          {zone === "hedge" && month >= 2 && month <= 8 && (
            <p>{t("app.garden.hedgeLaw")}</p>
          )}
        </div>
      </DialogDescription>
      <div className="grid gap-2 pt-1">
        <Button asChild size="lg">
          <Link to="/create-gig" search={{ service: SERVICE[zone] }}>
            {t("app.garden.findHelper")}
          </Link>
        </Button>
        <Button size="lg" variant="outline" onClick={onDone}>
          {t("app.garden.doneSelf")}
        </Button>
        <Button size="lg" variant="ghost" onClick={onNone}>
          {t("app.garden.none")}
        </Button>
      </div>
    </DialogContent>
  );
}
