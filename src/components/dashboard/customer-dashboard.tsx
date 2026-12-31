import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Heart,
  IdCard,
  ListChecks,
  MapPin,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  UserRound,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { BookingScheduler } from "@/components/booking/booking-scheduler";
import {
  CustomizableDashboard,
  useDashboardDensity,
  type DashboardWidget,
} from "@/components/dashboard/customizable-dashboard";
import { useGuest } from "@/components/guest/guest-context";
import { useReturnFocus } from "@/components/guest/use-return-focus";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { getHelperBookingInfo } from "@/lib/booking.functions";
import { BOOKING_WINDOW_DAYS, buildSchedule } from "@/lib/booking-slots";
import { useBerlinToday } from "@/hooks/use-berlin-today";
import { useAppNavItems } from "@/lib/use-app-nav";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { ServiceIcon, ServiceTile } from "@/components/service-icon";
import { cn } from "@/lib/utils";
import { formatBerlinDate, formatBerlinTime } from "@/lib/berlin-time";
import { describeGigStatus, TONE_CLASSES, type PaymentState } from "@/lib/gig-status";
import { useStoredState } from "@/lib/use-stored-state";
import { SERVICE_TYPES } from "@/lib/service-types";
import { getAvailableHelpers } from "@/lib/marketplace.functions";
import { createDirectBookingRequest, getMyGigs } from "@/lib/gigs.functions";
import { getMyConversations } from "@/lib/messaging.functions";
import { getMyFavorites, getMyProfile, toggleFavorite } from "@/lib/profile.functions";
import {
  appointmentCalendar,
  countGigGroups,
  deriveCustomerTasks,
  gigJourney,
  monthlyBudget,
  pickNextAppointment,
  relativeDay,
  serviceBreakdown,
  sumBudget,
  upcomingAppointments,
} from "@/lib/customer-dashboard-data";
import {
  BudgetChart,
  DateChip,
  DateTile,
  JourneyTrack,
  LegendItem,
  LiveTile,
  MiniCalendar,
  ProgressRing,
  RatingStars,
  ServiceBar,
} from "@/components/dashboard/dashboard-visuals";
import { euros, formatDayShort, GROUP_COLORS, tintFor } from "@/lib/dashboard-format";
import { FeedbackPrompt } from "@/components/feedback-prompt";
import { IdCheckNotice, useVerification } from "@/components/verification-card";
import { TrustBadge } from "@/components/trust-badge";
import type { TrustLevel } from "@/lib/trust";

type AgeBadge = "helper_youth" | "helper_adult" | "helper_pro";

interface DisplayHelper {
  id: string;
  name: string;
  title: string | null;
  location: string | null;
  postalCode: string | null;
  rating: number | null;
  reviewCount: number;
  imageUrl: string | null;
  ageBadge: AgeBadge;
  serviceTypes: string[];
  fromPriceCents: number | null;
  bio: string | null;
  availableToday: boolean;
  trustLevel: TrustLevel | null;
}

const ageBadgeLabel: Record<AgeBadge, string> = {
  helper_youth: "app.customerDashboard.1317WithConsent",
  helper_adult: "18+",
  helper_pro: "app.customerDashboard.pro",
};

const serviceLabel = (value: string) =>
  SERVICE_TYPES.find((s) => s.value === value)?.label ?? value;

/* ------------------------------------------------------------------ *
 * Kleine Bausteine
 * ------------------------------------------------------------------ */

function WidgetCard({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="h-full border-border bg-card">
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 pb-3">
        <CardTitle className="font-brand text-xl">{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function Loading() {
  const { t } = useI18n();
  return (
    <div className="space-y-2" aria-busy="true" aria-label={t("app.customerDashboard.loading")}>
      <div className="h-12 animate-pulse rounded-lg bg-muted" />
      <div className="h-12 animate-pulse rounded-lg bg-muted" />
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
      <span>{t("app.customerDashboard.thisCouldntBeLoadedRight")}</span>
      <Button size="sm" variant="outline" onClick={onRetry}>
        {t("app.customerDashboard.tryAgain")}
      </Button>
    </div>
  );
}

function EmptyHint({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
      <p>{children}</p>
      {action}
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-10 pointer-coarse:min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-primary bg-secondary font-medium text-foreground"
          : "border-border bg-card text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ *
 * Bereiche
 * ------------------------------------------------------------------ */

type GigsQuery = ReturnType<typeof useGigsQuery>;

function useGigsQuery() {
  const fn = useServerFn(getMyGigs);
  return useQuery({ queryKey: ["my-gigs"], queryFn: () => fn() });
}

/** "Jetzt" für die Grafiken - wechselt mit dem deutschen Kalendertag, nicht bei jedem Rendern. */
function useDayNow(): Date {
  const today = useBerlinToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- der Tageswechsel ist der Auslöser, nicht ein Wert im Rumpf
  return useMemo(() => new Date(), [today]);
}

function AttentionWidget({
  gigsQuery,
  unreadMessages,
  idMissing,
}: {
  gigsQuery: GigsQuery;
  unreadMessages: number;
  /** Ohne geprüften Ausweis ist nicht „alles erledigt“. */
  idMissing: boolean;
}) {
  const { t, tm } = useI18n();
  const compact = useDashboardDensity() === "compact";
  const limit = compact ? 3 : 5;
  const tasks = useMemo(
    () => deriveCustomerTasks(gigsQuery.data?.gigs ?? [], unreadMessages),
    [gigsQuery.data, unreadMessages],
  );
  const shown = tasks.slice(0, limit);
  const open = tasks.filter((t) => t.tone === "action").length;

  return (
    <WidgetCard
      title={t("app.customerDashboard.whatToDoNow")}
      action={
        open > 0 ? (
          <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-sun px-2 text-sm font-semibold tabular-nums">
            {open}
            <span className="sr-only">{" "}{t("app.customerDashboard.open")}</span>
          </span>
        ) : undefined
      }
    >
      {gigsQuery.isLoading ? (
        <Loading />
      ) : gigsQuery.isLoadingError ? (
        <LoadError onRetry={() => gigsQuery.refetch()} />
      ) : tasks.length === 0 ? (
        <p className="flex items-center gap-2.5 py-2 text-muted-foreground">
          {idMissing ? (
            <IdCard aria-hidden className="size-5 shrink-0 text-warning" />
          ) : (
            <CheckCircle2 className="size-5 shrink-0 text-primary" />
          )}
          {t(idMissing ? "app.idCheck.onlyThis" : "app.customerDashboard.allDoneNothingIsWaiting")}
        </p>
      ) : (
        <>
          <ul className="divide-y divide-border">
            {shown.map((task, index) => {
              const gig = gigsQuery.data?.gigs.find((g) => task.key.endsWith(g.id));
              return (
                <li key={task.key} className="flex gap-3 py-4 first:pt-1 last:pb-0">
                  {gig ? (
                    <ServiceTile type={gig.service_type} className="size-11" />
                  ) : (
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-secondary" aria-hidden>
                      <MessageSquare className="size-5" />
                    </span>
                  )}
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-3">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-medium leading-snug">{tm(task.title)}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">{tm(task.hint)}</p>
                    </div>
                    <Button asChild size="sm" variant={index === 0 && task.tone === "action" ? "default" : "outline"}>
                      <Link
                        to={task.target === "messages" ? "/messages" : "/my-gigs"}
                        search={task.gigId ? { gig: task.gigId, tab: task.tab } : undefined}
                      >
                        {tm(task.cta)}
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          {tasks.length > shown.length && (
            <Link
              to="/my-gigs"
              className="mt-4 inline-block text-sm font-medium text-primary underline underline-offset-4 hover:text-foreground"
            >
              {t("app.customerDashboard.viewMore", { x: tasks.length - shown.length })}
            </Link>
          )}
        </>
      )}
    </WidgetCard>
  );
}

function GettingStartedWidget({ gigsQuery, profileName }: { gigsQuery: GigsQuery; profileName: string | null }) {
  const { t } = useI18n();
  // Nur für neue Kunden: sobald es einen Auftrag gibt, verschwindet der Bereich von selbst.
  if (!gigsQuery.data || gigsQuery.data.gigs.length > 0) return null;
  const steps = [
    {
      done: !!profileName,
      title: t("app.customerDashboard.fillInYourProfile"),
      body: t("app.customerDashboard.aNameAndAShort"),
      to: "/profile" as const,
      cta: t("app.customerDashboard.openProfile"),
    },
    {
      done: false,
      title: t("app.customerDashboard.postAJobOrBook"),
      body: t("app.customerDashboard.describeTheWorkChooseA"),
      to: "/create-gig" as const,
      cta: t("app.common.postAJob"),
    },
    {
      done: false,
      title: t("app.customerDashboard.confirmTheAppointmentAndLeave"),
      body: t("app.customerDashboard.youPayTheHelperDirectly"),
      to: "/my-gigs" as const,
      cta: t("app.common.myJobs"),
    },
  ];
  return (
    <WidgetCard title={t("app.customerDashboard.howToGetStarted")}>
      <ol className="divide-y divide-border">
        {steps.map((step, i) => (
          <li
            key={step.title}
            className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-1 last:pb-0"
          >
            <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
              <span
                className={cn(
                  "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-medium",
                  step.done
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-muted-foreground",
                )}
                aria-hidden
              >
                {step.done ? <Check className="size-4" /> : i + 1}
              </span>
              <div className="min-w-0">
                <p className="font-medium">{step.title}</p>
                <p className="text-sm text-muted-foreground">{step.body}</p>
              </div>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link to={step.to}>{step.cta}</Link>
            </Button>
          </li>
        ))}
      </ol>
    </WidgetCard>
  );
}

function NextAppointmentWidget({ gigsQuery }: { gigsQuery: GigsQuery }) {
  const { t, tm, intl } = useI18n();
  const compact = useDashboardDensity() === "compact";
  // Bleibt die Seite über Mitternacht offen, zählt der neue Tag.
  const today = useBerlinToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const next = useMemo(() => pickNextAppointment(gigsQuery.data?.gigs ?? []), [gigsQuery.data, today]);
  const later = useMemo(
    () => upcomingAppointments(gigsQuery.data?.gigs ?? [], new Date(), compact ? 1 : 2),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gigsQuery.data, compact, today],
  );
  const when = next?.scheduled_at ? new Date(next.scheduled_at) : null;
  const relative = next?.scheduled_at ? tm(relativeDay(next.scheduled_at)) : "";

  return (
    <WidgetCard title={t("app.customerDashboard.nextAppointment")}>
      {gigsQuery.isLoading ? (
        <Loading />
      ) : gigsQuery.isLoadingError ? (
        <LoadError onRetry={() => gigsQuery.refetch()} />
      ) : !next ? (
        <EmptyHint
          action={
            <Button asChild size="sm" variant="outline">
              <Link to="/create-gig">
                <Plus className="size-4" />
                {t("app.common.postAJob")}
              </Link>
            </Button>
          }
        >
          {t("app.customerDashboard.noAppointmentPlannedYetAs")}
        </EmptyHint>
      ) : (
        <div className="space-y-5">
          <div className="flex items-start gap-4">
            {when ? <DateTile iso={next.scheduled_at!} /> : <LiveTile />}
            <div className="min-w-0">
              <p className="font-brand text-2xl leading-tight">
                {next.status === "in_progress" && !when
                  ? t("app.common.inProgressNow")
                  : relative || (next.scheduled_at ? formatDayShort(next.scheduled_at, intl) : "")}
                {next.scheduled_at ? t("app.customerDashboard.value", { scheduledat: formatBerlinTime(next.scheduled_at, intl) }) : ""}
              </p>
              {next.status === "in_progress" && when && <p className="text-sm text-primary">{t("app.common.inProgressNow")}</p>}
              <p className="mt-1.5 leading-snug">
                {tm(next.title)}
                {next.helper_name ? t("app.common.with", { helpername: next.helper_name }) : ""}
              </p>
              {next.address && (
                <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="mt-0.5 size-4 shrink-0" />
                  {next.address}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {next.status !== "in_progress" && next.assigned_helper_id && (
                  <Button asChild size="sm">
                    <Link to="/my-gigs" search={{ gig: next.id, wishes: true }}>
                      <ListChecks aria-hidden className="size-4" />
                      {t("app.walk.start")}
                    </Link>
                  </Button>
                )}
                <Button asChild size="sm" variant="outline">
                  <Link to="/my-gigs" search={{ gig: next.id }}>{t("app.customerDashboard.viewDetails")}</Link>
                </Button>
              </div>
            </div>
          </div>
          {later.length > 0 && (
            <div className="border-t border-border pt-4">
              <p className="mb-3 text-sm text-muted-foreground">{t("app.common.afterThat")}</p>
              <ul className="space-y-3">
                {later.map((g) => (
                  <li key={g.id} className="flex items-center gap-3">
                    <DateChip iso={g.scheduled_at!} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{tm(g.title)}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {t("app.customerDashboard.value2", { scheduledat: formatBerlinTime(g.scheduled_at!, intl), x: g.helper_name ? t("app.common.with", { helpername: g.helper_name }) : "" })}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </WidgetCard>
  );
}

function MyGigsWidget({ gigsQuery }: { gigsQuery: GigsQuery }) {
  const { t, tm, intl } = useI18n();
  const compact = useDashboardDensity() === "compact";
  const gigs = gigsQuery.data?.gigs ?? [];
  const groups = countGigGroups(gigs);
  // Was noch läuft oder auf dich wartet, steht vorn; Abgeschlossenes danach (jeweils in der alten Reihenfolge).
  const listed = gigs.filter((g) => g.status !== "cancelled" && g.status !== "draft");
  const isFinished = (g: (typeof gigs)[number]) => gigJourney(g)?.finished ?? true;
  const recent = [...listed.filter((g) => !isFinished(g)), ...listed.filter(isFinished)].slice(0, compact ? 3 : 4);

  return (
    <WidgetCard
      title={t("app.common.myJobs")}
      action={
        <Button asChild size="sm" variant="ghost" className="gap-1">
          <Link to="/my-gigs">
            {t("app.common.all")}
            <ChevronRight className="size-4" />
          </Link>
        </Button>
      }
    >
      {gigsQuery.isLoading ? (
        <Loading />
      ) : gigsQuery.isLoadingError ? (
        <LoadError onRetry={() => gigsQuery.refetch()} />
      ) : gigs.length === 0 ? (
        <EmptyHint
          action={
            <Button asChild size="sm">
              <Link to="/create-gig">
                <Plus className="size-4" />
                {t("app.common.postYourFirstJob")}
              </Link>
            </Button>
          }
        >
          {t("app.customerDashboard.youDontHaveAJob")}
        </EmptyHint>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted-foreground">
            {t("app.customerDashboard.jobCounts", { open: groups.open, planned: groups.planned, done: groups.done })}
          </p>
          <ul className="-mx-2">
            {recent.map((g) => {
              const info = describeGigStatus(g.status, "customer", {
                paymentState: g.payment_state as PaymentState,
                hasScheduledDate: !!g.scheduled_at,
              });
              const journey = gigJourney(g);
              return (
                <li key={g.id}>
                  <Link
                    to="/my-gigs"
                    search={{ gig: g.id }}
                    className="block rounded-lg px-2 py-3 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex items-start gap-3">
                      <ServiceTile type={g.service_type} className="size-11" />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium leading-snug">{tm(g.title)}</p>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                          {g.scheduled_at ? formatBerlinDate(g.scheduled_at, intl) : t("app.common.noAppointmentYet")}
                        </p>
                        <Badge variant="outline" className={cn("mt-1.5", TONE_CLASSES[info.tone])}>
                          {tm(info.label)}
                        </Badge>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums">{euros(g.budget_cents, intl)}</span>
                    </div>
                    {journey && !journey.finished && (
                      <JourneyTrack className="mt-3" journey={journey} needsAction={info.needsAction} compact={compact} />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </WidgetCard>
  );
}

function OverviewWidget({ gigsQuery }: { gigsQuery: GigsQuery }) {
  const { t } = useI18n();
  const compact = useDashboardDensity() === "compact";
  const now = useDayNow();
  const gigs = useMemo(() => gigsQuery.data?.gigs ?? [], [gigsQuery.data]);
  const groups = useMemo(() => countGigGroups(gigs), [gigs]);
  const calendar = useMemo(() => appointmentCalendar(gigs, now), [gigs, now]);
  const total = groups.open + groups.planned + groups.done;
  // Neue Kunden sehen hier noch nichts - "So startest du" erklärt den Anfang.
  if (gigsQuery.data && total === 0) return null;
  const confirmedDates = calendar.reduce((n, d) => n + d.confirmed, 0);
  const requestedDates = calendar.reduce((n, d) => n + d.requested, 0);

  return (
    <WidgetCard title={t("app.customerDashboard.atAGlance")}>
      {gigsQuery.isLoading ? (
        <Loading />
      ) : gigsQuery.isLoadingError ? (
        <LoadError onRetry={() => gigsQuery.refetch()} />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <section aria-labelledby="overview-gigs">
            <h3 id="overview-gigs" className="mb-3 text-xs font-medium text-muted-foreground">
              {t("app.common.jobs")}
            </h3>
            <div className="flex items-center gap-5">
              <ProgressRing
                size={compact ? 96 : 120}
                center={total}
                caption={total === 1 ? t("app.common.job") : t("app.common.jobs")}
                segments={[
                  { key: "open", value: groups.open, color: GROUP_COLORS.open },
                  { key: "planned", value: groups.planned, color: GROUP_COLORS.planned },
                  { key: "done", value: groups.done, color: GROUP_COLORS.done },
                ]}
              />
              <ul className="min-w-0 max-w-36 flex-1 space-y-2">
                <LegendItem color={GROUP_COLORS.open} label={t("app.common.open")} value={groups.open} />
                <LegendItem color={GROUP_COLORS.planned} label={t("app.common.planned")} value={groups.planned} />
                <LegendItem color={GROUP_COLORS.done} label={t("app.common.done")} value={groups.done} />
              </ul>
            </div>
          </section>

          <section
            aria-labelledby="overview-calendar"
            className="border-t border-border pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0"
          >
            <h3 id="overview-calendar" className="mb-3 text-xs font-medium text-muted-foreground">
              {t("app.customerDashboard.appointmentsThisWeekAndNext")}
            </h3>
            <MiniCalendar days={calendar} />
            {confirmedDates + requestedDates === 0 && (
              <p className="mt-2 text-xs text-muted-foreground">{t("app.customerDashboard.noAppointmentComingUpRight")}</p>
            )}
          </section>
        </div>
      )}
    </WidgetCard>
  );
}

function BudgetWidget({ gigsQuery }: { gigsQuery: GigsQuery }) {
  const { t, intl } = useI18n();
  const now = useDayNow();
  const gigs = useMemo(() => gigsQuery.data?.gigs ?? [], [gigsQuery.data]);
  const totals = useMemo(() => sumBudget(gigs), [gigs]);
  const months = useMemo(() => monthlyBudget(gigs, now), [gigs, now]);
  const services = useMemo(() => serviceBreakdown(gigs), [gigs]);
  const hasMoney = months.some((m) => m.paidCents + m.plannedCents > 0);
  // Ohne echte Aufträge (auch ohne stornierte) gibt es nichts zu zeigen.
  if (gigsQuery.data && services.length === 0) return null;

  return (
    <WidgetCard title={t("app.customerDashboard.budgetOverTime")}>
      {gigsQuery.isLoading ? (
        <Loading />
      ) : gigsQuery.isLoadingError ? (
        <LoadError onRetry={() => gigsQuery.refetch()} />
      ) : (
        // Container-Abfrage statt Bildschirmbreite: halbe Breite stapelt, volle Breite steht nebeneinander.
        <div className="@container">
          <div className="grid gap-x-10 gap-y-6 @2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @2xl:content-start">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 @2xl:col-start-2 @2xl:row-start-1">
              <div>
                <p className="text-xs text-muted-foreground">{t("app.customerDashboard.paidInTotal")}</p>
                <p className="text-2xl font-semibold tabular-nums leading-tight">{euros(totals.paidCents, intl)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">{t("app.customerDashboard.stillPlanned")}</p>
                <p className="text-lg font-semibold tabular-nums leading-tight">{euros(totals.plannedCents, intl)}</p>
              </div>
            </div>

            <div className="@2xl:col-start-1 @2xl:row-span-2 @2xl:row-start-1">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">{t("app.customerDashboard.threeMonthsBackTwoAhead")}</p>
                <ul className="flex gap-4">
                  <LegendItem color="var(--primary)" label={t("app.common.paid")} />
                  <LegendItem color="var(--primary)" label={t("app.common.planned")} hatched />
                </ul>
              </div>
              {hasMoney ? (
                <BudgetChart months={months} />
              ) : (
                <EmptyHint>
                  {t("app.customerDashboard.thereIsNoBudgetIn")}
                </EmptyHint>
              )}
            </div>

            <div className="@2xl:col-start-2 @2xl:row-start-2">
              <p className="mb-2 text-xs text-muted-foreground">{t("app.customerDashboard.whatYouBookHelpersFor")}</p>
              <ServiceBar shares={services} />
            </div>
          </div>
        </div>
      )}
    </WidgetCard>
  );
}

function MessagesWidget({
  query,
}: {
  query: ReturnType<typeof useConversationsQuery>;
}) {
  const { t } = useI18n();
  const compact = useDashboardDensity() === "compact";
  const conversations = (query.data?.conversations ?? []).slice(0, compact ? 3 : 4);
  const unread = (query.data?.conversations ?? []).reduce((n, c) => n + c.unreadCount, 0);

  return (
    <WidgetCard
      title={t("app.common.messages")}
      action={
        <Button asChild size="sm" variant="ghost" className="gap-1">
          <Link to="/messages">
            {unread > 0 ? t("app.customerDashboard.new", { unread }) : t("app.common.all")}
            <ChevronRight className="size-4" />
          </Link>
        </Button>
      }
    >
      {query.isLoading ? (
        <Loading />
      ) : query.isLoadingError ? (
        <LoadError onRetry={() => query.refetch()} />
      ) : conversations.length === 0 ? (
        <EmptyHint>
          {t("app.customerDashboard.noConversationsYetWriteTo")}
        </EmptyHint>
      ) : (
        <ul className="-mx-2">
          {conversations.map((c) => (
            <li key={c.id}>
              <Link
                to="/messages/$conversationId"
                params={{ conversationId: c.id }}
                className="flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Avatar className="size-11">
                  <AvatarFallback className="text-sm" style={tintFor(c.otherUser.displayName)}>
                    {c.otherUser.displayName.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate", c.unreadCount > 0 ? "font-semibold" : "font-medium")}>
                    {c.otherUser.displayName}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">
                    {c.lastMessage ? c.lastMessage.body.replace(/\s+/g, " ") : t("app.customerDashboard.noMessageYet")}
                  </p>
                </div>
                {c.unreadCount > 0 && (
                  <span
                    className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground"
                    aria-label={t("app.customerDashboard.unread", { unreadCount: c.unreadCount })}
                  >
                    {c.unreadCount}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </WidgetCard>
  );
}

function FavoritesWidget({
  favoritesQuery,
  helpersById,
  onBook,
}: {
  favoritesQuery: ReturnType<typeof useFavoritesQuery>;
  helpersById: Map<string, DisplayHelper>;
  onBook: (helper: DisplayHelper) => void;
}) {
  const { t } = useI18n();
  const compact = useDashboardDensity() === "compact";
  const favorites = (favoritesQuery.data?.favorites ?? []).slice(0, compact ? 3 : 4);

  return (
    <WidgetCard title={t("app.customerDashboard.myFavorites")}>
      {favoritesQuery.isLoading ? (
        <Loading />
      ) : favoritesQuery.isLoadingError ? (
        <LoadError onRetry={() => favoritesQuery.refetch()} />
      ) : favorites.length === 0 ? (
        <EmptyHint>
          {t("app.customerDashboard.tapTheHeartInThe")}
        </EmptyHint>
      ) : (
        <ul className="divide-y divide-border">
          {favorites.map((f) => {
            const profile = f.profiles;
            const bookable = helpersById.get(f.helper_id);
            return (
              <li
                key={f.helper_id}
                className="flex items-center gap-3 py-3 first:pt-1 last:pb-0"
              >
                <Avatar className="size-11">
                  <AvatarFallback className="text-sm" style={tintFor(profile?.display_name ?? t("app.common.helper"))}>
                    {(profile?.display_name ?? t("app.common.helper")).slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{profile?.display_name ?? t("app.common.helper")}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                    {profile?.city ?? t("app.customerDashboard.placeUnknown")}
                    {profile?.available_today && (
                      <span className="inline-flex items-center gap-1 text-success">
                        <span className="size-1.5 rounded-full bg-success" />
                        {t("app.customerDashboard.availableToday")}
                      </span>
                    )}
                  </p>
                </div>
                {bookable ? (
                  <Button size="sm" onClick={() => onBook(bookable)}>
                    {t("app.common.book")}
                  </Button>
                ) : (
                  <Button asChild size="sm" variant="outline">
                    <Link to="/helpers/$helperId" params={{ helperId: f.helper_id }}>
                      {t("app.customerDashboard.profile")}
                    </Link>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </WidgetCard>
  );
}

/* ------------------------------------------------------------------ *
 * Helfer finden (Suche mit gemerkten Filtern)
 * ------------------------------------------------------------------ */

interface SearchFilters {
  category: string;
  location: string;
  minRating: string;
  onlyAvailableToday: boolean;
  sort: "available" | "rating" | "price";
}

const DEFAULT_FILTERS: SearchFilters = {
  category: "all",
  location: "",
  minRating: "0",
  onlyAvailableToday: false,
  sort: "available",
};

function isSearchFilters(v: unknown): v is SearchFilters {
  if (!v || typeof v !== "object") return false;
  const f = v as Record<string, unknown>;
  return (
    typeof f.category === "string" &&
    typeof f.location === "string" &&
    typeof f.minRating === "string" &&
    typeof f.onlyAvailableToday === "boolean" &&
    (f.sort === "available" || f.sort === "rating" || f.sort === "price")
  );
}

function FindHelpersWidget({
  query,
  helpers,
  favoriteIds,
  onToggleFavorite,
  onBook,
  ownPage = false,
}: {
  /** Auf der eigenen Seite steht "Helfer finden" schon als Überschrift. */
  ownPage?: boolean;
  query: ReturnType<typeof useHelpersQuery>;
  helpers: DisplayHelper[];
  favoriteIds: Set<string>;
  onToggleFavorite: (helperId: string, add: boolean) => void;
  onBook: (helper: DisplayHelper) => void;
}) {
  const { t, tm } = useI18n();
  const { user } = useAuth();
  const guest = useGuest(); // Gäste bekommen keine Postleitzahlen, also suchen sie nur nach dem Ort
  const compact = useDashboardDensity() === "compact";
  const pageSize = compact ? 9 : 6;
  const [filters, setFilters, resetFilters] = useStoredState<SearchFilters>(
    `gm-helper-search:v1:${user?.id ?? "anon"}`,
    DEFAULT_FILTERS,
    isSearchFilters,
  );
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const patch = (p: Partial<SearchFilters>) => {
    setFilters((f) => ({ ...f, ...p }));
    setVisibleCount(pageSize);
  };
  const filtersActive = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);

  const filtered = useMemo(() => {
    const needle = filters.location.trim().toLowerCase();
    const list = helpers.filter((h) => {
      if (filters.category !== "all" && !h.serviceTypes.includes(filters.category)) return false;
      if (needle && !`${h.location ?? ""} ${h.postalCode ?? ""}`.toLowerCase().includes(needle)) return false;
      if ((h.rating ?? 0) < Number(filters.minRating)) return false;
      if (filters.onlyAvailableToday && !h.availableToday) return false;
      return true;
    });
    const rating = (h: DisplayHelper) => h.rating ?? -1;
    const price = (h: DisplayHelper) => h.fromPriceCents ?? Number.MAX_SAFE_INTEGER;
    return list.sort((a, b) => {
      if (filters.sort === "rating") return rating(b) - rating(a);
      if (filters.sort === "price") return price(a) - price(b);
      return Number(b.availableToday) - Number(a.availableToday) || rating(b) - rating(a);
    });
  }, [helpers, filters]);

  const shown = filtered.slice(0, visibleCount);

  return (
    <div data-tour="helper-search">
      <WidgetCard
        title={t(ownPage ? "app.customerDashboard.whatWorkNeedsToBe" : "app.customerDashboard.findHelpers")}
        action={
          filtersActive ? (
            <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => { resetFilters(); setVisibleCount(pageSize); }}>
              <RotateCcw className="size-3.5" />
              {t("app.customerDashboard.resetFilters")}
            </Button>
          ) : undefined
        }
      >
        <div className="space-y-4">
          <div className="-mx-4 flex no-scrollbar gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={t("app.customerDashboard.whatWorkNeedsToBe")}>
            <Chip active={filters.category === "all"} onClick={() => patch({ category: "all" })}>
              {t("app.common.allServices")}
            </Chip>
            {SERVICE_TYPES.map((s) => (
              <Chip
                key={s.value}
                active={filters.category === s.value}
                onClick={() => patch({ category: filters.category === s.value ? "all" : s.value })}
              >
                <ServiceIcon type={s.value} className="size-5" />
                {tm(s.label)}
              </Chip>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4 min-[480px]:[&>*:first-child]:col-span-2 lg:[&>*:first-child]:col-span-1 min-[480px]:[&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
            <div>
              <Label htmlFor="helper-location" className="mb-1.5 block text-sm text-muted-foreground">
                {t(guest ? "guest.place" : "app.customerDashboard.placeOrPostalCode")}
              </Label>
              <Input
                id="helper-location"
                placeholder={t(guest ? "guest.place.example" : "app.customerDashboard.eGFreiburgOr79100")}
                value={filters.location}
                onChange={(e) => patch({ location: e.target.value })}
              />
            </div>
            <div>
              <Label className="mb-1.5 block text-sm text-muted-foreground">
                {t("app.customerDashboard.minimumRating")}
              </Label>
              <Select value={filters.minRating} onValueChange={(v) => patch({ minRating: v })}>
                <SelectTrigger aria-label={t("app.customerDashboard.minimumRating")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">{t("app.common.all")}</SelectItem>
                  <SelectItem value="4">{t("app.customerDashboard.4Stars")}</SelectItem>
                  <SelectItem value="4.5">{t("app.customerDashboard.45Stars")}</SelectItem>
                  <SelectItem value="4.8">{t("app.customerDashboard.48Stars")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block text-sm text-muted-foreground">{t("app.customerDashboard.sortBy")}</Label>
              <Select
                value={filters.sort}
                onValueChange={(v) => patch({ sort: v as SearchFilters["sort"] })}
              >
                <SelectTrigger aria-label={t("app.customerDashboard.sorting")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="available">{t("app.customerDashboard.availableToday")}</SelectItem>
                  <SelectItem value="rating">{t("app.common.rating")}</SelectItem>
                  <SelectItem value="price">{t("app.common.price2")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Chip
                active={filters.onlyAvailableToday}
                onClick={() => patch({ onlyAvailableToday: !filters.onlyAvailableToday })}
              >
                <span className="mr-1.5 inline-block size-2 rounded-full bg-success" />
                {t("app.customerDashboard.onlyAvailableToday")}
              </Chip>
            </div>
          </div>

          <p className="text-sm text-muted-foreground" aria-live="polite">
            {query.isLoading ? t("app.common.loadingHelpers") : t("app.customerDashboard.helpers", { count: filtered.length })}
            {filters.category !== "all" && !query.isLoading && (
              t("app.customerDashboard.whoOfferThisService")
            )}
          </p>

          {query.isLoadingError ? (
            <LoadError onRetry={() => query.refetch()} />
          ) : query.isLoading ? (
            <Loading />
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <Search className="size-8 text-muted-foreground/50" />
              <p className="max-w-sm text-sm text-muted-foreground">
                {t("app.customerDashboard.noMatchingHelperFoundLoosen")}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {filtersActive && (
                  <Button size="sm" variant="outline" onClick={() => { resetFilters(); setVisibleCount(pageSize); }}>
                    {t("app.customerDashboard.resetFilters")}
                  </Button>
                )}
                <Button asChild size="sm">
                  <Link to="/create-gig">{t("app.common.postAJob")}</Link>
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
                {shown.map((h) => (
                  <HelperCard
                    key={h.id}
                    helper={h}
                    isFavorite={favoriteIds.has(h.id)}
                    onToggleFavorite={() => onToggleFavorite(h.id, !favoriteIds.has(h.id))}
                    onBook={() => onBook(h)}
                  />
                ))}
              </div>
              {filtered.length > shown.length && (
                <div className="text-center">
                  <Button variant="outline" size="sm" onClick={() => setVisibleCount((n) => n + pageSize)}>
                    {t("app.customerDashboard.showMoreMore", { x: filtered.length - shown.length })}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </WidgetCard>
    </div>
  );
}

function HelperCard({
  helper: h,
  isFavorite,
  onToggleFavorite,
  onBook,
}: {
  helper: DisplayHelper;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onBook: () => void;
}) {
  const { t, tm, intl } = useI18n();
  const guest = useGuest();
  return (
    <Card
      className={cn("border-border bg-card transition hover:border-primary/60", guest && "cursor-pointer")}
      // Gäste tippen oft einfach auf die Person. Knöpfe und Links auf der Karte melden sich selbst.
      onClick={guest ? (e) => {
              const el = e.target as Element;
              // Auch Klicks in Fenstern, die von hier aufgehen, kommen hier an: Sie zählen nicht.
              if (e.currentTarget.contains(el) && !el.closest("a,button")) guest.ask("person");
            } : undefined}
    >
      <CardContent className="flex h-full flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <Avatar className="size-12">
            {h.imageUrl && <AvatarImage src={h.imageUrl} alt={h.name} />}
            <AvatarFallback style={tintFor(guest ? h.id : h.name)}>
              {guest ? <UserRound className="size-6" aria-hidden /> : h.name.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-semibold">{h.name}</h3>
            {h.title && <p className="truncate text-sm text-muted-foreground">{h.title}</p>}
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              {h.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3" />
                  {h.location}
                </span>
              )}
              {h.rating !== null ? (
                <span className="inline-flex items-center gap-1.5">
                  <RatingStars rating={h.rating} />
                  <span className="tabular-nums">
                    {h.rating.toLocaleString(intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ({h.reviewCount})
                  </span>
                </span>
              ) : (
                <span>{t("app.common.noReviewsYet")}</span>
              )}
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0"
            aria-pressed={isFavorite}
            aria-label={isFavorite ? t("app.customerDashboard.removeFromFavorites", { name: h.name }) : t("app.customerDashboard.addToFavorites", { name: h.name })}
            onClick={onToggleFavorite}
          >
            <Heart className={cn("size-4", isFavorite && "fill-primary text-primary")} />
          </Button>
        </div>

        {h.trustLevel && (
          <div>
            <TrustBadge level={h.trustLevel} />
          </div>
        )}

        <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
          {h.availableToday && (
            <span className="inline-flex items-center gap-1.5 font-medium text-success">
              <span className="size-2 rounded-full bg-success" aria-hidden />
              {t("app.customerDashboard.availableToday")}
            </span>
          )}
          <span>{t(ageBadgeLabel[h.ageBadge])}</span>
        </p>

        {h.serviceTypes.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label={t("app.customerDashboard.services")}>
            {h.serviceTypes.slice(0, 6).map((s) => (
              <li key={s} title={tm(serviceLabel(s))}>
                <ServiceTile type={s} className="size-9" />
                <span className="sr-only">{tm(serviceLabel(s))}</span>
              </li>
            ))}
            {h.serviceTypes.length > 6 && (
              <li className="self-center text-sm text-muted-foreground">+{h.serviceTypes.length - 6}</li>
            )}
          </ul>
        )}

        {h.bio && <p className="line-clamp-2 text-sm text-muted-foreground">{h.bio}</p>}

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className="font-semibold">
            {h.fromPriceCents !== null ? (
              <>
                <span className="text-sm font-normal text-muted-foreground">{t("app.customerDashboard.from")}{" "}</span>
                {euros(h.fromPriceCents, intl)}
              </>
            ) : (
              <span className="text-sm font-normal text-muted-foreground">{t("app.customerDashboard.priceOnRequest")}</span>
            )}
          </span>
          <div className="flex gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/helpers/$helperId" params={{ helperId: h.id }}>
                {t("app.customerDashboard.profile")}
              </Link>
            </Button>
            <Button size="sm" onClick={onBook}>
              {t("app.common.book")}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ *
 * Daten-Abfragen (teilen sich Cache-Schlüssel mit den übrigen Seiten)
 * ------------------------------------------------------------------ */

function useHelpersQuery() {
  const fn = useServerFn(getAvailableHelpers);
  return useQuery({ queryKey: ["marketplace-helpers"], queryFn: () => fn() });
}

function useConversationsQuery() {
  const fn = useServerFn(getMyConversations);
  return useQuery({ queryKey: ["dashboard-conversations"], queryFn: () => fn() });
}

function useFavoritesQuery() {
  const fn = useServerFn(getMyFavorites);
  return useQuery({ queryKey: ["my-favorites"], queryFn: () => fn() });
}

function useProfileQuery() {
  const fn = useServerFn(getMyProfile);
  return useQuery({ queryKey: ["my-profile"], queryFn: () => fn() });
}

/* ------------------------------------------------------------------ *
 * Dashboard
 * ------------------------------------------------------------------ */

/** view="helpers" ist die eigene Seite "Helfer finden" (/helpers): dieselbe Suche und Buchung wie unten auf der Übersicht. */
export function CustomerDashboard({ view = "overview" }: { view?: "overview" | "helpers" }) {
  const { t, tm } = useI18n();
  const { navItems } = useAppNavItems();
  const queryClient = useQueryClient();

  const helpersQuery = useHelpersQuery();
  const gigsQuery = useGigsQuery();
  const conversationsQuery = useConversationsQuery();
  const favoritesQuery = useFavoritesQuery();
  const profileQuery = useProfileQuery();

  const createBookingRequest = useServerFn(createDirectBookingRequest);
  const toggleFavoriteFn = useServerFn(toggleFavorite);

  const [selectedHelper, setSelectedHelper] = useState<DisplayHelper | null>(null);
  const bookingFocus = useReturnFocus();
  const [bookingDayOffset, setBookingDayOffset] = useState(0);

  const bookingMutation = useMutation({
    mutationFn: (input: {
      helperId: string;
      serviceType: string;
      description: string;
      address: string;
      district?: string;
      scheduledAt: string;
      budgetCents: number;
      listingId?: string;
    }) => createBookingRequest({ data: input }),
    onSuccess: (res) => {
      toast.success(t("app.customerDashboard.bookingRequestSentTheHelper"));
      if (res.guardian) toast.info(tm(res.guardian.message));
      setSelectedHelper(null);
      queryClient.invalidateQueries({ queryKey: ["marketplace-helpers"] });
      queryClient.invalidateQueries({ queryKey: ["helper-booking-info"] });
      queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
    },
    onError: (error: unknown) => {
      toast.error(
        error instanceof Error ? tm(error.message) : t("app.customerDashboard.theBookingRequestCouldntBe"),
      );
    },
  });

  const favoriteMutation = useMutation({
    mutationFn: (input: { helperId: string; add: boolean }) => toggleFavoriteFn({ data: input }),
    onSuccess: (_res, vars) => {
      toast.success(vars.add ? t("app.customerDashboard.addedToYourFavorites") : t("app.customerDashboard.removedFromYourFavorites"));
      queryClient.invalidateQueries({ queryKey: ["my-favorites"] });
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? tm(error.message) : t("app.customerDashboard.unfortunatelyThatDidntWork"));
    },
  });

  // Echte Daten des Helfers für die Buchungsmaske: freie Zeiten, Urlaub, Angebote mit Preis.
  const getBookingInfo = useServerFn(getHelperBookingInfo);
  // Wechselt der Tag (Tab über Nacht offen), werden Kalender und Freizeiten neu berechnet und neu geladen.
  const today = useBerlinToday();
  const bookingInfoQuery = useQuery({
    queryKey: ["helper-booking-info", selectedHelper?.id, today],
    queryFn: () => getBookingInfo({ data: { helperId: selectedHelper!.id } }),
    enabled: !!selectedHelper,
    staleTime: 15_000,
  });
  const bookingInfo = bookingInfoQuery.data;

  const helpers: DisplayHelper[] = useMemo(
    () =>
      (helpersQuery.data?.helpers ?? []).map((h) => ({
        id: h.id,
        name: h.displayName,
        title: h.businessName,
        location: h.city,
        postalCode: h.postalCode,
        rating: h.rating,
        reviewCount: h.reviewCount,
        imageUrl: null,
        ageBadge: h.role,
        serviceTypes: h.serviceTypes,
        fromPriceCents: h.fromPriceCents,
        bio: h.bio,
        availableToday: h.availableToday,
        trustLevel: h.trustLevel,
      })),
    [helpersQuery.data],
  );
  const helpersById = useMemo(() => new Map(helpers.map((h) => [h.id, h])), [helpers]);
  const favoriteIds = useMemo(
    () => new Set((favoritesQuery.data?.favorites ?? []).map((f) => f.helper_id)),
    [favoritesQuery.data],
  );

  const guest = useGuest();
  const openBooking = (helper: DisplayHelper) => {
    if (guest) return guest.ask("person");
    setBookingDayOffset(0);
    setSelectedHelper(helper);
  };

  const unreadMessages = (conversationsQuery.data?.conversations ?? []).reduce(
    (n, c) => n + c.unreadCount,
    0,
  );
  const openTasks = deriveCustomerTasks(gigsQuery.data?.gigs ?? [], unreadMessages).filter(
    (task) => task.tone === "action",
  ).length;

  const verification = useVerification({ enabled: !guest }).data;
  const idMissing =
    !!verification && ["not_started", "rejected", "reverification_required"].includes(verification.status);

  const displayName = profileQuery.data?.profile?.display_name ?? null;
  const firstName = displayName?.trim().split(/\s+/)[0] ?? "";

  const widgets: DashboardWidget[] = [
    {
      id: "attention",
      title: t("app.customerDashboard.whatToDoNow"),
      description: t("app.customerDashboard.checkBidsArrangeAppointmentsLeave"),
      defaultWidth: "full",
      essential: true,
      render: () => <AttentionWidget gigsQuery={gigsQuery} unreadMessages={unreadMessages} idMissing={idMissing} />,
    },
    {
      id: "overview",
      title: t("app.customerDashboard.atAGlance"),
      description: t("app.customerDashboard.yourJobsAsARing"),
      defaultWidth: "full",
      essential: true,
      render: () => <OverviewWidget gigsQuery={gigsQuery} />,
    },
    {
      id: "getting-started",
      title: t("app.customerDashboard.howToGetStarted"),
      description: t("app.customerDashboard.threeShortStepsToYour"),
      defaultWidth: "full",
      render: () => <GettingStartedWidget gigsQuery={gigsQuery} profileName={displayName} />,
    },
    {
      id: "next-appointment",
      title: t("app.customerDashboard.nextAppointment"),
      description: t("app.customerDashboard.yourNextConfirmedJobAt"),
      essential: true,
      render: () => <NextAppointmentWidget gigsQuery={gigsQuery} />,
    },
    {
      id: "my-gigs",
      title: t("app.common.myJobs"),
      description: t("app.customerDashboard.howManyJobsAreOpen"),
      essential: true,
      render: () => <MyGigsWidget gigsQuery={gigsQuery} />,
    },
    {
      id: "budget",
      title: t("app.customerDashboard.budgetOverTime"),
      description: t("app.customerDashboard.paidAndPlannedPerMonth"),
      defaultWidth: "full",
      defaultVisible: false,
      render: () => <BudgetWidget gigsQuery={gigsQuery} />,
    },
    {
      id: "messages",
      title: t("app.common.messages"),
      description: t("app.customerDashboard.yourLatestConversationsUnreadOnes"),
      render: () => <MessagesWidget query={conversationsQuery} />,
    },
    {
      id: "favorites",
      title: t("app.customerDashboard.myFavorites"),
      description: t("app.customerDashboard.helpersYouveSavedReadyTo"),
      render: () => (
        <FavoritesWidget favoritesQuery={favoritesQuery} helpersById={helpersById} onBook={openBooking} />
      ),
    },
    {
      id: "find-helpers",
      title: t("app.customerDashboard.findHelpers"),
      description: t("app.customerDashboard.searchByServicePlaceAnd"),
      defaultWidth: "full",
      essential: true,
      render: () => (
        <FindHelpersWidget
          ownPage={view === "helpers"}
          query={helpersQuery}
          helpers={helpers}
          favoriteIds={favoriteIds}
          onToggleFavorite={(helperId, add) => favoriteMutation.mutate({ helperId, add })}
          onBook={openBooking}
        />
      ),
    },
  ];

  return (
    <DashboardShell
      title={
        view === "helpers"
          ? t("app.customerDashboard.findHelpers")
          : t("dashboard.nav.dashboard") || t("app.customerDashboard.dashboard")
      }
      navItems={navItems}
      activeKey={view === "helpers" ? "find-helpers" : "dashboard"}
    >
      {view === "helpers" ? (
        <>
          <h1 className="font-brand text-3xl">{t("app.customerDashboard.findHelpers")}</h1>
          <p className="mb-6 mt-1 max-w-prose text-muted-foreground">
            {t("app.customerDashboard.findHelpersIntro")}{" "}
            <Link to="/create-gig" className="font-medium text-primary underline underline-offset-4 hover:text-foreground">
              {t("app.common.postAJob")}
            </Link>
          </p>
          {!guest && <IdCheckNotice className="mb-6" />}
          {widgets.find((w) => w.id === "find-helpers")?.render()}
        </>
      ) : (
        <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-brand text-3xl">{firstName ? t("app.customerDashboard.helloName", { name: firstName }) : t("app.customerDashboard.hello")}</h1>
          <p className="mt-1 text-muted-foreground">
            {gigsQuery.isLoading
              ? t("app.customerDashboard.loadingYourOverview")
              : openTasks > 0
                ? openTasks === 1
                  ? t("app.customerDashboard.oneThingIsWaitingFor")
                  : t("app.customerDashboard.thingsAreWaitingForYou", { openTasks })
                : gigsQuery.isSuccess && !idMissing && t("app.customerDashboard.nothingIsOpenRightNow")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2" data-tour="two-ways">
          <Button asChild className="gap-1.5">
            <Link to="/helpers">
              <Search className="size-4" />
              {t("app.customerDashboard.findHelpers")}
            </Link>
          </Button>
          <Button asChild className="gap-1.5">
            <Link to="/create-gig">
              <Plus className="size-4" />
              {t("app.common.postAJob")}
            </Link>
          </Button>
        </div>
      </div>

      {!guest && <IdCheckNotice className="mt-6" />}

      <FeedbackPrompt calm={gigsQuery.isSuccess && conversationsQuery.isSuccess && openTasks === 0 && !idMissing} className="mt-6" />

      <CustomizableDashboard scope="customer" widgets={widgets} />
        </>
      )}

      <Dialog
        open={!!selectedHelper}
        onOpenChange={(open) => !open && setSelectedHelper(null)}
      >
        <DialogContent flush {...bookingFocus} className="max-w-3xl overflow-y-auto p-0 sm:p-0 sm:max-h-[90vh]">
          <DialogTitle className="sr-only">{t("app.customerDashboard.bookAnAppointment")}</DialogTitle>
          {selectedHelper && bookingInfoQuery.isLoading && (
            <p className="p-8 text-center text-sm text-muted-foreground">{t("app.customerDashboard.loadingAvailability")}</p>
          )}
          {selectedHelper && bookingInfoQuery.isLoadingError && (
            <p className="p-8 text-center text-sm text-destructive">
              {t("app.customerDashboard.availabilityCouldntBeLoadedPlease")}
            </p>
          )}
          {selectedHelper && bookingInfo && !bookingInfo.bookable && (
            <div className="p-8 text-center">
              <p className="font-semibold">{t("app.customerDashboard.cantBeBookedAtThe", { name: selectedHelper.name })}</p>
              <p className="mt-2 text-sm text-muted-foreground">{tm(bookingInfo.reason)}</p>
            </div>
          )}
          {selectedHelper && bookingInfo?.bookable && (
            <BookingScheduler
              helper={{
                id: selectedHelper.id,
                name: bookingInfo.helperName || selectedHelper.name,
                title: selectedHelper.title ?? "",
                location: selectedHelper.location ?? "",
                rating: selectedHelper.rating ?? 0,
                reviewCount: selectedHelper.reviewCount,
                imageUrl: selectedHelper.imageUrl ?? "",
                hourlyRate: 0,
              }}
              services={bookingInfo.services}
              weekSchedule={buildSchedule(bookingInfo, bookingDayOffset)}
              onWeekChange={(direction) =>
                setBookingDayOffset((o) =>
                  Math.max(0, Math.min(BOOKING_WINDOW_DAYS - 6, o + (direction === "next" ? 6 : -6))),
                )
              }
              onBookingRequest={(data) => {
                if (bookingMutation.isPending) return;
                bookingMutation.mutate(
                  {
                    helperId: data.helperId,
                    serviceType: data.serviceType,
                    description: data.listingId
                      ? "Buchung über „Helfer finden“"
                      : `Anfrage über „Helfer finden“ (Preisvorschlag des Kunden)`,
                    address: data.address,
                    ...(data.district ? { district: data.district } : {}),
                    scheduledAt: data.scheduledAt,
                    budgetCents: data.budgetCents,
                    ...(data.listingId ? { listingId: data.listingId } : {}),
                  },
                  { onSuccess: data.onBooked },
                );
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
