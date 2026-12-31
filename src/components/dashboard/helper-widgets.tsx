/**
 * Grafische Widgets des Helfer-Dashboards. Gleiche Bildsprache wie beim Kunden (dashboard-visuals.tsx),
 * aber mit eigenem Inhalt: Verdienst statt Budget, Anfragen und Einsätze statt Aufträge.
 *
 * Die Rechenlogik steckt in helper-dashboard-data.ts und customer-dashboard-data.ts (beide getestet).
 */

import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useDashboardDensity } from "@/components/dashboard/customizable-dashboard";
import {
  BudgetChart,
  DateChip,
  DateTile,
  LegendItem,
  LiveTile,
  MiniCalendar,
  ProgressRing,
  TrendChip,
} from "@/components/dashboard/dashboard-visuals";
import { useBerlinToday } from "@/hooks/use-berlin-today";
import { useI18n } from "@/lib/i18n";
import { formatBerlinTime } from "@/lib/berlin-time";
import { formatDayShort, GROUP_COLORS } from "@/lib/dashboard-format";
import { publicLocationLabel } from "@/lib/gig-location";
import {
  appointmentCalendar,
  pickNextAppointment,
  relativeDay,
  upcomingAppointments,
} from "@/lib/customer-dashboard-data";
import { toGigLike, type AgendaJob, type EarningsMonth } from "@/lib/helper-dashboard-data";

const money = (cents: number, locale: string) =>
  (cents / 100).toLocaleString(locale, { style: "currency", currency: "EUR" });

const CARD = "border-border bg-card";

/* ------------------------------------------------------------------ *
 * Kennzahlen: drei Zahlen in einer Zeile. Der Verdienst steht im eigenen Bereich darunter.
 * ------------------------------------------------------------------ */

export interface HelperStatsData {
  completionRate: number | null;
  completedCount: number;
  finishedCount: number;
  avgRating: number | null;
  ratingCount: number;
}

function Figure({ label, value, note }: { label: string; value: ReactNode; note: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 py-4 first:pt-0 last:pb-0 sm:px-6 sm:py-0 sm:first:pl-0 sm:last:pr-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-brand text-3xl tabular-nums">{value}</span>
        <span className="text-sm text-muted-foreground">{note}</span>
      </dd>
    </div>
  );
}

export function HelperStats({ stats, locale }: { stats: HelperStatsData; locale: string }) {
  const { t } = useI18n();
  const rate = stats.completionRate !== null ? Math.min(Math.max(stats.completionRate, 0), 1) : null;
  return (
    <Card className={CARD}>
      <CardContent className="pt-[var(--card-pad)]">
        <dl className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Figure
            label={t("dashboard.helper.stat.rating")}
            value={
              stats.avgRating
                ? stats.avgRating.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
                : "–"
            }
            note={
              stats.ratingCount > 0
                ? `${stats.ratingCount} ${t(stats.ratingCount === 1 ? "dashboard.helper.stat.ratingSubOne" : "dashboard.helper.stat.ratingSub")}`
                : t("dashboard.helper.stat.noRatings")
            }
          />
          <Figure
            label={t("dashboard.helper.stat.completedTotal")}
            value={stats.completedCount.toLocaleString(locale)}
            note={t("dashboard.helper.stat.total")}
          />
          <Figure
            label={t("dashboard.helper.stat.completionRate")}
            value={rate === null ? "–" : `${Math.round(rate * 100)} %`}
            note={`${stats.completedCount} / ${stats.finishedCount} ${t("dashboard.helper.stat.completionSub")}`}
          />
        </dl>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ *
 * Verdienst: 7 Tage oder 6 Monate, dazu offene Auszahlungen
 * ------------------------------------------------------------------ */

type Range = "week" | "months";

export function EarningsWidget({
  chart,
  months,
  stats,
  locale,
}: {
  chart: { label: string; euros: number }[];
  months: EarningsMonth[];
  stats: { earningsLast7Cents: number; earningsTrendPct: number | null; pendingPayoutCents: number };
  locale: string;
}) {
  const { t, tm } = useI18n();
  const [range, setRange] = useState<Range>("week");

  const rows = useMemo(
    () =>
      range === "week"
        ? chart.map((c, i) => ({
            key: `${c.label}-${i}`,
            label: c.label,
            title: c.label,
            paidCents: Math.round(c.euros * 100),
            plannedCents: 0,
            current: i === chart.length - 1,
          }))
        : months.map((m) => ({
            key: m.key,
            label: tm(m.label),
            title: tm(m.title),
            paidCents: m.cents,
            plannedCents: 0,
            current: m.current,
          })),
    [range, chart, months, tm],
  );
  const total = rows.reduce((n, r) => n + r.paidCents, 0);

  return (
    <Card id="earnings-chart" className={`h-full ${CARD}`}>
      <CardHeader className="gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="font-brand text-xl">
              {range === "week" ? t("dashboard.helper.chart.title") : t("app.helperWidgets.earningsOverTime")}
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              {range === "week" ? t("dashboard.helper.chart.sub") : t("app.helperWidgets.jobsConfirmedAsPaidPer")}
            </p>
          </div>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={range}
            onValueChange={(v) => v && setRange(v as Range)}
            aria-label={t("app.helperWidgets.earningsPeriod")}
          >
            <ToggleGroupItem value="week" className="px-3">
              {t("app.helperWidgets.7Days")}
            </ToggleGroupItem>
            <ToggleGroupItem value="months" className="px-3">
              {t("app.helperWidgets.6Months")}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          <div>
            <div className="flex items-center gap-2">
              <p className="font-brand text-3xl tabular-nums leading-tight">{money(total, locale)}</p>
              {range === "week" && (
                <TrendChip pct={stats.earningsTrendPct} label={t("dashboard.helper.stat.vsLastWeek")} />
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {range === "week" ? t("app.helperWidgets.confirmedAsPaidInThe") : t("app.helperWidgets.confirmedAsPaidIn6")}
            </p>
          </div>
          {stats.pendingPayoutCents > 0 && (
            <div>
              <p className="text-lg font-semibold tabular-nums leading-tight">
                {money(stats.pendingPayoutCents, locale)}
              </p>
              <p className="text-sm text-muted-foreground">{t("app.helperWidgets.notYetConfirmedAsPaid")}</p>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {total > 0 ? (
          <BudgetChart months={rows} hidePlanned labels={{ paid: t("app.common.paid"), planned: "" }} />
        ) : (
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            {t("app.helperWidgets.theresNothingInThisPeriod")}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ *
 * Auftrags-Status als Ring
 * ------------------------------------------------------------------ */

export function GigStatusWidget({ statuses }: { statuses: string[] }) {
  const { t } = useI18n();
  const compact = useDashboardDensity() === "compact";
  const completed = statuses.filter((s) => s === "completed").length;
  const active = statuses.filter((s) => s === "in_progress" || s === "assigned").length;
  const open = statuses.filter((s) => s === "open" || s === "negotiating").length;
  const counted = completed + active + open;
  const others = statuses.length - counted;

  return (
    <Card className={`h-full ${CARD}`}>
      <CardHeader>
        <CardTitle className="font-brand text-xl">{t("app.helperWidgets.jobStatus")}</CardTitle>
        <p className="text-sm text-muted-foreground">{t("app.helperWidgets.lastJobs", { count: statuses.length })}</p>
      </CardHeader>
      <CardContent>
        {statuses.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("app.helperWidgets.noJobsYet")}</p>
        ) : (
          <>
            <div className="flex items-center gap-6">
              <ProgressRing
                size={compact ? 96 : 120}
                center={counted}
                caption={counted === 1 ? t("app.common.job") : t("app.common.jobs")}
                segments={[
                  { key: "done", value: completed, color: GROUP_COLORS.done },
                  { key: "active", value: active, color: GROUP_COLORS.planned },
                  { key: "open", value: open, color: GROUP_COLORS.open },
                ]}
              />
              <ul className="min-w-0 max-w-44 flex-1 space-y-2">
                <LegendItem color={GROUP_COLORS.done} label={t("app.common.completed")} value={completed} />
                <LegendItem color={GROUP_COLORS.planned} label={t("app.helperWidgets.inProgress")} value={active} />
                <LegendItem color={GROUP_COLORS.open} label={t("app.helperWidgets.openNegotiating")} value={open} />
              </ul>
            </div>
            {others > 0 && (
              <p className="mt-4 text-xs text-muted-foreground">
                {t("app.helperWidgets.requestedOrCancelled", { x: others === 1 ? t("app.helperWidgets.1MoreJobIs") : t("app.helperWidgets.moreJobsAre", { others }) })}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ *
 * Einsätze: nächster Einsatz, danach, Mini-Kalender
 * ------------------------------------------------------------------ */

interface PendingRequest {
  id: string;
  title: string;
  status: string;
  scheduledAt: string | null;
  budgetCents: number;
}

export function ScheduleWidget({ agenda, requests }: { agenda: AgendaJob[]; requests: PendingRequest[] }) {
  const { t, tm, intl } = useI18n();
  const compact = useDashboardDensity() === "compact";
  const today = useBerlinToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- der Tageswechsel ist der Auslöser, nicht ein Wert im Rumpf
  const now = useMemo(() => new Date(), [today]);

  const items = useMemo(() => [...agenda, ...requests].map((i) => toGigLike(i)), [agenda, requests]);
  const next = useMemo(() => pickNextAppointment(items, now), [items, now]);
  const later = useMemo(() => upcomingAppointments(items, now, compact ? 1 : 2), [items, now, compact]);
  const calendar = useMemo(() => appointmentCalendar(items, now), [items, now]);

  const job = next?.source as AgendaJob | undefined;
  const when = next?.scheduled_at ?? null;
  const relative = when ? tm(relativeDay(when)) : "";

  return (
    <Card className={CARD}>
      <CardHeader>
        <CardTitle className="font-brand text-xl">{t("app.helperWidgets.nextJob")}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="@container">
          <div className="grid grid-cols-1 gap-x-10 gap-y-6 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
            <div className="min-w-0 space-y-4">
              {!job ? (
                <div className="text-muted-foreground">
                  <p>
                    {t("app.helperWidgets.noConfirmedJobYet", { x: requests.length > 0
                      ? t("app.helperWidgets.forYourAnswer", { x: requests.length === 1 ? t("app.helperWidgets.oneRequestIsWaiting") : t("app.helperWidgets.requestsAreWaiting", { count: requests.length }) })
                      : t("app.helperWidgets.asSoonAsYouAccept") })}
                  </p>
                  <Button asChild size="sm" variant="outline" className="mt-4">
                    <Link to="/marketplace">
                      {t("app.common.findJobs")}
                    </Link>
                  </Button>
                </div>
              ) : (
                <div className="flex items-start gap-4">
                  {when ? <DateTile iso={when} /> : <LiveTile />}
                  <div className="min-w-0">
                    <p className="font-brand text-2xl leading-tight">
                      {job.status === "in_progress" && !when
                        ? t("app.common.inProgressNow")
                        : relative || (when ? formatDayShort(when, intl) : "")}
                      {when ? t("app.helperWidgets.value", { when: formatBerlinTime(when, intl) }) : ""}
                    </p>
                    {job.status === "in_progress" && when && <p className="text-sm text-primary">{t("app.common.inProgressNow")}</p>}
                    <p className="mt-1.5 leading-snug">
                      {t("app.helperWidgets.for", { title: tm(job.title), customerName: job.customerName })}
                    </p>
                    <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
                      <MapPin className="mt-0.5 size-4 shrink-0" />
                      {job.address ?? publicLocationLabel(job.district)}
                    </p>
                    <Button asChild size="sm" variant="outline" className="mt-4">
                      <Link to="/gigs">{t("app.common.allJobs")}</Link>
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <div>
              <MiniCalendar days={calendar} />
              {calendar.every((d) => d.confirmed + d.requested === 0) && (
                <p className="mt-2 text-xs text-muted-foreground">{t("app.helperWidgets.nothingIsPlannedForThe")}</p>
              )}
            </div>
            {job && later.length > 0 && (
              <div className="border-t border-border pt-4 @2xl:col-span-2">
                <p className="mb-3 text-sm text-muted-foreground">{t("app.common.afterThat")}</p>
                <ul className="grid grid-cols-1 gap-x-10 gap-y-3 @xl:grid-cols-2">
                  {later.map((g) => {
                    const s = g.source as AgendaJob;
                    return (
                      <li key={g.id} className="flex items-center gap-3">
                        <DateChip iso={g.scheduled_at!} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{tm(s.title)}</p>
                          <p className="truncate text-sm text-muted-foreground">
                            {t("app.helperWidgets.for2", { scheduledat: formatBerlinTime(g.scheduled_at!, intl), customerName: s.customerName })}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
