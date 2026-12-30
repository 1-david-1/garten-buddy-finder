import { ChevronRight, ListChecks } from "lucide-react";
import { EDGE } from "@/components/landing/scroll";
import { ServiceTile } from "@/components/service-icon";
import { formatBerlinDate } from "@/lib/berlin-time";
import { useI18n } from "@/lib/i18n";
import type { JobHeadline } from "@/lib/job-scene";
import { cn } from "@/lib/utils";

export type OverviewJob = {
  id: string;
  title: string;
  service_type: string;
  status: string;
  scheduled_at: string | null;
  budget_cents: number;
  helper_name?: string | null;
  headline: JobHeadline;
  urgent: boolean;
  /** Der Auftraggeber könnte dem Helfer noch sagen, worauf es ankommt. */
  wishesMissing?: boolean;
};

/** Alle Aufträge untereinander. Eine Zeile öffnet den Auftrag, dort steht die eine Aktion. */
export function JobList({
  jobs,
  onSelect,
}: {
  jobs: OverviewJob[];
  onSelect: (id: string) => void;
}) {
  const { t, tm, intl } = useI18n();
  return (
    <ul
      className={`divide-y divide-border overflow-hidden rounded-2xl bg-card ${EDGE}`}
    >
      {jobs.map((job) => {
        const facts = [
          job.scheduled_at
            ? formatBerlinDate(job.scheduled_at, intl)
            : job.status !== "cancelled" && t("app.common.noAppointmentYet"),
          job.helper_name,
        ].filter(Boolean);
        return (
          <li key={job.id}>
            <button
              type="button"
              onClick={() => onSelect(job.id)}
              className="flex w-full items-center gap-3 px-3.5 py-3.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <ServiceTile type={job.service_type} className="size-12" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 hyphens-auto [hyphenate-limit-chars:12_4_4] font-semibold [overflow-wrap:anywhere] leading-snug">
                    {tm(job.title)}
                  </span>
                  <span className="shrink-0 font-brand tabular-nums">
                    {(job.budget_cents / 100).toLocaleString(intl, {
                      style: "currency",
                      currency: "EUR",
                    })}
                  </span>
                </span>
                {facts.length > 0 && (
                  <span className="block text-sm text-muted-foreground">
                    {facts.join(" · ")}
                  </span>
                )}
                <span
                  className={cn(
                    "mt-1 inline-block text-sm",
                    job.urgent
                      ? "rounded-md bg-sun px-2 py-0.5 font-semibold text-[#16241b]"
                      : "text-muted-foreground",
                  )}
                >
                  {t(`app.jobHeadline.${job.headline}`)}
                </span>
                {job.wishesMissing && (
                  <span className="mt-1 flex items-center gap-1.5 text-sm font-medium text-primary">
                    <ListChecks aria-hidden className="size-4 shrink-0" />
                    {t("app.walk.missingHint")}
                  </span>
                )}
              </span>
              <ChevronRight
                aria-hidden
                className="size-5 shrink-0 text-muted-foreground"
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
