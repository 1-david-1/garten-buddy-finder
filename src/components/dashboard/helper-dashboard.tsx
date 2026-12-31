import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CalendarClock,
  MapPin,
  MessageSquare,
  Palmtree,
  Star,
  XCircle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ContractNotice } from "@/components/contract-notice";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import {
  CustomizableDashboard,
  type DashboardWidget,
} from "@/components/dashboard/customizable-dashboard";
import { GrowthChecklistWidget } from "@/components/dashboard/growth-checklist-widget";
import { PreJobChecklistWidget } from "@/components/dashboard/pre-job-checklist-widget";
import { useAppNavItems } from "@/lib/use-app-nav";
import { useAuth } from "@/lib/auth";
import {
  getHelperDashboard,
  setAvailability,
  setVacationMode,
} from "@/lib/helper-dashboard.functions";
import { SafetyActions } from "@/components/safety-actions";
import { FeedbackPrompt } from "@/components/feedback-prompt";
import { SafetyAbortButton } from "@/components/safety-abort-button";
import { cancelGig } from "@/lib/gigs.functions";
import { respondToBooking } from "@/lib/service-listings.functions";
import { startConversation } from "@/lib/messaging.functions";
import { createReview, getGigReview, updateReview } from "@/lib/reviews.functions";
import { berlinDayFrom } from "@/lib/berlin-time";
import { QueryErrorCard } from "@/components/query-error-card";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import { IdCheckNotice } from "@/components/verification-card";
import { publicLocationLabel } from "@/lib/gig-location";
import { useGuest } from "@/components/guest/guest-context";
import { useReturnFocus } from "@/components/guest/use-return-focus";
import { RecurringBlocksCard } from "@/components/booking/recurring-blocks-card";
import { ServiceTile } from "@/components/service-icon";
import { JourneyTrack } from "@/components/dashboard/dashboard-visuals";
import { gigJourney } from "@/lib/customer-dashboard-data";
import { HELPER_JOURNEY_LABELS } from "@/lib/helper-dashboard-data";
import { describeGigStatus, type PaymentState } from "@/lib/gig-status";
import {
  EarningsWidget,
  GigStatusWidget,
  HelperStats,
  ScheduleWidget,
} from "@/components/dashboard/helper-widgets";

interface RecentGig {
  id: string;
  title: string;
  serviceType: string;
  description: string | null;
  budgetCents: number;
  address: string | null;
  district: string | null;
  scheduledAt: string | null;
  status: string;
  paymentState: string | null;
  customerId: string;
  customerName: string;
}

/** Wie weit der Auftrag ist: angefragt, zugesagt, läuft, erledigt, ausgezahlt. */
function GigProgress({ gig }: { gig: RecentGig }) {
  const journey = gigJourney({ status: gig.status, payment_state: gig.paymentState });
  if (!journey || journey.finished) return null;
  const info = describeGigStatus(gig.status, "helper", {
    paymentState: gig.paymentState as PaymentState,
    hasScheduledDate: !!gig.scheduledAt,
  });
  return (
    <JourneyTrack className="mb-3 px-2" journey={journey} labels={HELPER_JOURNEY_LABELS} needsAction={info.needsAction} />
  );
}

interface PendingBooking {
  id: string;
  title: string;
  serviceType: string;
  budgetCents: number;
  address: string | null;
  district: string | null;
  scheduledAt: string | null;
  status: string;
  customerId: string;
  customerName: string;
  createdAt: string;
}

function useHelperDashboardData() {
  const getFn = useServerFn(getHelperDashboard);
  return useQuery({ queryKey: ["helper-dashboard"], queryFn: () => getFn() });
}

function formatEuros(cents: number, locale: string) {
  return (cents / 100).toLocaleString(locale, {
    style: "currency",
    currency: "EUR",
  });
}

const statusColors: Record<string, string> = {
  completed: "text-success border-success-line bg-success-soft",
  in_progress: "text-primary border-primary/30 bg-primary/10",
  assigned: "text-info border-info-line bg-info-soft",
  pending_helper: "text-info border-info-line bg-info-soft",
  negotiating: "text-warning border-warning-line bg-warning-soft",
  open: "text-muted-foreground border-muted/30 bg-muted/10",
  cancelled: "text-destructive border-destructive/40 bg-destructive/10",
  draft: "text-muted-foreground border-muted/30 bg-muted/10",
};

function ageFromISO(iso: string): number {
  const d = new Date(iso);
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--;
  return a;
}

export function HelperDashboard() {
  const guest = useGuest();
  const { t, tm, locale } = useI18n();
  const intlLocale = locale === "de" ? "de-DE" : "en-GB";
  const navigate = useNavigate();
  const { user } = useAuth();
  const q = useHelperDashboardData();
  const queryClient = useQueryClient();
  const [selectedGig, setSelectedGig] = useState<RecentGig | null>(null);

  const availabilityFn = useServerFn(setAvailability);
  const availabilityMutation = useMutation({
    mutationFn: (availableToday: boolean) =>
      availabilityFn({ data: { availableToday } }),
    onSuccess: (_, availableToday) => {
      queryClient.invalidateQueries({ queryKey: ["helper-dashboard"] });
      toast.success(
        availableToday
          ? t("app.helperDashboard.youreNowOnlineYoullBe")
          : t("app.helperDashboard.youreNowOffline"),
      );
    },
  });

  const [vacationReturnDateInput, setVacationReturnDateInput] = useState("");
  const vacationFn = useServerFn(setVacationMode);
  const vacationMutation = useMutation({
    mutationFn: (input: { vacationMode: boolean; returnDate: string | null }) =>
      vacationFn({ data: input }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["helper-dashboard"] }),
    onError: () => toast.error(t("dashboard.helper.error.generic")),
  });

  const respondFn = useServerFn(respondToBooking);
  const startConversationFn = useServerFn(startConversation);

  const respondMutation = useMutation({
    mutationFn: async (input: { gigId: string; accept: boolean; customerId: string; expectedScheduledAt?: string | null }) => {
      await respondFn({
        data: { gigId: input.gigId, accept: input.accept, expectedScheduledAt: input.expectedScheduledAt },
      });
      if (input.accept) {
        // Die Annahme gilt schon. Lässt sich der Chat gerade nicht öffnen, darf das nicht wie eine gescheiterte Annahme aussehen.
        const result = await startConversationFn({
          data: { otherUserId: input.customerId, gigId: input.gigId },
        }).catch(() => null);
        return { accepted: true, conversationId: result?.conversationId ?? null };
      }
      return { accepted: false, conversationId: null };
    },
    onSuccess: (result, variables) => {
      // Optimistisch aktualisieren
      queryClient.setQueryData(["helper-dashboard"], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          pendingBookings: old.pendingBookings?.filter((b: any) => b.id !== variables.gigId),
          recentGigs: variables.accept
            ? old.recentGigs?.map((gig: any) => (gig.id === variables.gigId ? { ...gig, status: "assigned" } : gig))
            : old.recentGigs?.filter((gig: any) => gig.id !== variables.gigId),
        };
      });

      void queryClient.invalidateQueries({ queryKey: ["helper-gigs"] });
      // Das Fenster zeigt sonst weiter „Annehmen“ und „Ablehnen“ für eine schon beantwortete Anfrage.
      setSelectedGig((gig) => (gig?.id === variables.gigId ? null : gig));

      if (variables.accept && result.conversationId) {
        toast.success(t("app.common.bookingRequestAcceptedOpeningChat"));
        queryClient.invalidateQueries({ queryKey: ["helper-dashboard"] });
        navigate({
          to: "/messages/$conversationId",
          params: { conversationId: result.conversationId },
        });
      } else {
        toast.success(t(variables.accept ? "app.common.bookingRequestAccepted" : "app.common.bookingRequestDeclined"));
        queryClient.invalidateQueries({ queryKey: ["helper-dashboard"] });
      }
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  // ── Kunde bewerten (nach abgeschlossenem Auftrag) ──
  const [customerReviewRating, setCustomerReviewRating] = useState(5);
  const [customerReviewComment, setCustomerReviewComment] = useState("");
  const getGigReviewFn = useServerFn(getGigReview);
  const createReviewFn = useServerFn(createReview);
  const updateReviewFn = useServerFn(updateReview);

  const customerReviewQuery = useQuery({
    queryKey: ["gig-review-of-customer", selectedGig?.id],
    queryFn: () =>
      getGigReviewFn({
        data: { gigId: selectedGig!.id, direction: "helper_to_customer" },
      }),
    enabled: !!selectedGig && selectedGig.status === "completed",
  });

  useEffect(() => {
    const existing = customerReviewQuery.data?.review;
    if (existing) {
      setCustomerReviewRating(existing.rating);
      setCustomerReviewComment(existing.comment ?? "");
    } else {
      setCustomerReviewRating(5);
      setCustomerReviewComment("");
    }
  }, [selectedGig?.id, customerReviewQuery.data]);

  const customerReviewMutation = useMutation({
    mutationFn: (vars: { gigId: string; rating: number; comment: string; isUpdate: boolean }) => {
      const payload = {
        gigId: vars.gigId,
        rating: vars.rating,
        comment: vars.comment,
      };
      return vars.isUpdate
        ? updateReviewFn({ data: payload })
        : createReviewFn({ data: payload });
    },
    onSuccess: (res, vars) => {
      toast.success(t("app.helperDashboard.reviewSaved"));
      queryClient.setQueryData(
        ["gig-review-of-customer", vars.gigId],
        (old: Awaited<ReturnType<typeof getGigReviewFn>> | undefined) => ({
          review: {
            ...(old?.review ?? { customer: null, helper: null }),
            ...res.review,
          },
        }),
      );
      queryClient.invalidateQueries({
        queryKey: ["gig-review-of-customer", vars.gigId],
      });
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? tm(err.message) : t("app.helperDashboard.theReviewCouldntBeSaved"),
      ),
  });

  // ── Auftrag stornieren ──
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  useEffect(() => {
    setShowCancelForm(false);
    setCancelReason("");
  }, [selectedGig?.id]);
  const cancelGigFn = useServerFn(cancelGig);
  const cancelMutation = useMutation({
    mutationFn: (input: { gigId: string; reason: string }) =>
      cancelGigFn({ data: input }),
    onSuccess: () => {
      toast.success(t("app.helperDashboard.jobCancelled"));
      queryClient.invalidateQueries({ queryKey: ["helper-dashboard"] });
      setSelectedGig(null);
    },
    onError: (err) =>
      toast.error(err instanceof Error ? tm(err.message) : t("app.helperDashboard.cancellationFailed")),
  });

  const detailFocus = useReturnFocus();
  const { navItems } = useAppNavItems();

  if (q.isLoadingError) {
    return (
      <DashboardShell
        title={t("dashboard.helper.title")}
        navItems={navItems}
        activeKey="dashboard"
      >
        <Alert variant="destructive">
          <AlertTitle>{t("dashboard.helper.error.title")}</AlertTitle>
          <AlertDescription>
            {tm((q.error as Error)?.message) ?? t("dashboard.helper.error.body")}
          </AlertDescription>
        </Alert>
      </DashboardShell>
    );
  }

  if (q.isLoading || !q.data) {
    return (
      <DashboardShell
        title={t("dashboard.helper.title")}
        navItems={navItems}
        activeKey="dashboard"
      >
        <div className="space-y-4 animate-pulse">
          <div className="h-8 w-48 rounded-xl bg-card" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-28 rounded-2xl bg-card" />
            ))}
          </div>
          <div className="h-64 rounded-2xl bg-card" />
        </div>
      </DashboardShell>
    );
  }

  const { profile, stats, chart, earningsMonths, recentGigs, agenda, pendingBookings } = q.data;
  const isYouth = profile.birthdate
    ? ageFromISO(profile.birthdate) < 18
    : false;

  // Für die Erinnerungen („Nichts vergessen“): bestätigte, noch nicht erledigte Einsätze, die nächsten zuerst
  // (kein Termin = ans Ende). Kommt aus der Agenda, damit auch bei vielen Terminen die nächsten dabei sind.
  const upcomingJobs = agenda.slice(0, 5).map((g) => ({
    id: g.id,
    serviceType: g.serviceType,
    description: g.description,
    // Genaue Adresse nur nach Annahme; sonst der Stadtteil
    address: g.address ?? publicLocationLabel(g.district),
    scheduledAt: g.scheduledAt,
    customerName: g.customerName,
  }));

  const widgets: DashboardWidget[] = [
    {
      id: "requests",
      title: t("app.helperDashboard.openBookingRequests"),
      description: t("app.helperDashboard.newRequestsFromCustomersWaiting"),
      defaultWidth: "full",
      essential: true,
      render: () =>
        pendingBookings && pendingBookings.length > 0 ? (
          <Card className="border-border bg-card">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="font-brand text-xl">{t("app.common.customersAreWaitingForYour")}</CardTitle>
              <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-sun px-2 text-sm font-semibold tabular-nums">
                {pendingBookings.length}
              </span>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border">
                {pendingBookings.map((booking: PendingBooking) => (
                  <li key={booking.id} className="space-y-4 py-5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <div className="min-w-0">
                        <h3 className="font-medium leading-snug">{tm(booking.title)}</h3>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                          {t("app.common.wouldLikeToBookYou", { customerName: booking.customerName })}
                          {booking.scheduledAt &&
                            `: ${new Date(booking.scheduledAt).toLocaleString(intlLocale, {
                              timeZone: "Europe/Berlin",
                              weekday: "short",
                              day: "2-digit",
                              month: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}`}
                        </p>
                      </div>
                      <p className="font-brand text-xl tabular-nums">{formatEuros(booking.budgetCents, intlLocale)}</p>
                    </div>
                    <ContractNotice partner="customer" />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disabled={respondMutation.isPending}
                        onClick={() =>
                          respondMutation.mutate({
                            gigId: booking.id,
                            accept: true,
                            expectedScheduledAt: booking.scheduledAt,
                            customerId: booking.customerId,
                          })
                        }
                      >
                        {booking.scheduledAt ? t("app.common.confirmAppointment") : t("app.common.acceptAndWrite")}
                      </Button>
                      <Button
                        variant="outline"
                        disabled={respondMutation.isPending}
                        onClick={() =>
                          respondMutation.mutate({
                            gigId: booking.id,
                            accept: false,
                            customerId: booking.customerId,
                          })
                        }
                      >
                        {t("app.common.decline")}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null,
    },
    {
      id: "stats",
      title: t("app.helperDashboard.keyFigures"),
      description: t("app.helperDashboard.ratingCompletedJobsAndCompletion"),
      defaultWidth: "full",
      essential: true,
      render: () => <HelperStats stats={stats} locale={intlLocale} />,
    },
    {
      id: "schedule",
      title: t("app.helperDashboard.yourJobs"),
      description: t("app.helperDashboard.yourNextJobWhatComes"),
      defaultWidth: "full",
      essential: true,
      render: () => <ScheduleWidget agenda={agenda} requests={pendingBookings} />,
    },
    {
      id: "earnings-chart",
      title: t("app.helperDashboard.earnings"),
      description: t("app.helperDashboard.jobsConfirmedAsPaidIn"),
      essential: true,
      render: () => (
        <EarningsWidget chart={chart} months={earningsMonths} stats={stats} locale={intlLocale} />
      ),
    },
    {
      id: "gig-status",
      title: t("app.helperDashboard.jobStatus"),
      description: t("app.helperDashboard.howManyOfYourRecent"),
      defaultVisible: false,
      render: () => <GigStatusWidget statuses={recentGigs.map((g) => g.status)} />,
    },
    {
      id: "pre-job",
      title: t("app.reminders.title"),
      description: t("app.reminders.description"),
      essential: true,
      render: () => (
        <Card className="h-full overflow-hidden border-border bg-card">
          <PreJobChecklistWidget jobs={upcomingJobs} intlLocale={intlLocale} />
        </Card>
      ),
    },
    {
      id: "recent-orders",
      title: t("app.helperDashboard.recentJobs"),
      description: t("app.helperDashboard.yourLatestJobsClickOne"),
      defaultWidth: "full",
      essential: true,
      render: () => (
        <Card
          id="recent-gigs"
          className="border-border bg-card"
        >
          <CardHeader>
            <CardTitle className="font-brand text-xl">
              {t("dashboard.helper.orders.title")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentGigs.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/20">
                  <MapPin className="size-7 text-muted-foreground/40" />
                </div>
                <p className="text-sm text-muted-foreground">
                  {t("dashboard.helper.orders.empty")}
                </p>
                <Button asChild variant="outline" size="sm">
                  <Link to="/marketplace">{t("app.common.findJobs")}</Link>
                </Button>
              </div>
            ) : (
              <ul className="-mx-2">
                {recentGigs.slice(0, 6).map((gig) => (
                  <li key={gig.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedGig(gig)}
                      className="flex w-full items-start gap-3 rounded-lg px-2 py-3 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ServiceTile type={gig.serviceType} className="size-11" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium leading-snug">{tm(gig.title)}</span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">
                          {gig.customerName}
                          {gig.scheduledAt && `, ${new Date(gig.scheduledAt).toLocaleDateString(intlLocale, { timeZone: "Europe/Berlin" })}`}
                        </span>
                        <Badge variant="outline" className={`mt-1.5 ${statusColors[gig.status] ?? ""}`}>
                          {t(`status.${gig.status}`)}
                        </Badge>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">
                        {formatEuros(gig.budgetCents, intlLocale)}
                      </span>
                    </button>
                    <GigProgress gig={gig} />
                  </li>
                ))}
              </ul>
            )}
            {recentGigs.length > 0 && (
              <div className="mt-2">
                <Button asChild variant="outline" size="sm">
                  <Link to="/gigs">
                    {t("app.helperDashboard.viewAllJobs")}
                  </Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ),
    },
    {
      id: "growth",
      title: t("app.common.winMoreCustomers"),
      description: t("app.helperDashboard.aSmallChecklistMeantTo"),
      render: () => (
        <Card className="h-full overflow-hidden border-border bg-card">
          <GrowthChecklistWidget userId={user?.id ?? "anon"} />
        </Card>
      ),
    },
    {
      id: "find-orders",
      title: t("app.helperDashboard.findNewJobs"),
      description: t("app.helperDashboard.quickAccessToTheMarketplace"),
      render: () => (
        <Card className="h-full border-border bg-card">
          <CardHeader>
            <CardTitle className="font-brand text-xl">{t("app.helperDashboard.newJobsNearYou")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">{t("app.helperDashboard.seeWhatCustomersAreLooking")}</p>
            <Button asChild className="mt-4">
              <Link to="/marketplace">{t("app.common.findJobs")}</Link>
            </Button>
          </CardContent>
        </Card>
      ),
    },
  ];

  return (
    <DashboardShell
      title={t("dashboard.helper.title")}
      navItems={navItems}
      activeKey="dashboard"
    >
      <div id="top">
        <h1 className="font-brand text-3xl">
          {t("dashboard.helper.greeting")}
          {profile.displayName ? `, ${profile.displayName.split(" ")[0]}` : ""}
        </h1>
        <p className="mt-1 text-muted-foreground">
          {pendingBookings.length === 0
            ? t("app.helperDashboard.noRequestIsWaitingFor")
            : pendingBookings.length === 1
              ? t("app.helperDashboard.oneRequestIsWaitingFor")
              : t("app.helperDashboard.requestsAreWaitingForYour", { count: pendingBookings.length })}
        </p>

        <FeedbackPrompt calm={pendingBookings.length === 0} className="mt-6" />

        {/* Wann bin ich buchbar? Alles dazu in einer Zeile, am Handy untereinander. */}
        <div data-tour="availability" className="mt-6 flex flex-col divide-y divide-border rounded-xl border border-border bg-card px-4 lg:flex-row lg:items-center lg:divide-x lg:divide-y-0 lg:px-0 [&>*]:min-h-14 lg:[&>*]:px-5">
          <label className="flex items-center justify-between gap-4 text-sm font-medium">
            {profile.availableToday ? t("dashboard.helper.available") : t("dashboard.helper.unavailable")}
            <Switch
              checked={profile.availableToday}
              onCheckedChange={(checked) => availabilityMutation.mutate(checked)}
              disabled={availabilityMutation.isPending || profile.vacationMode}
              aria-label={
                profile.availableToday ? t("dashboard.helper.available") : t("dashboard.helper.unavailable")
              }
            />
          </label>
          <div className="flex flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2 text-sm md:justify-start">
            <label className="flex min-h-11 flex-1 items-center justify-between gap-4 md:flex-none">
            <span className="font-medium">{t("dashboard.helper.vacation.label")}</span>
            <Switch
              checked={profile.vacationMode}
              disabled={vacationMutation.isPending}
              onCheckedChange={(checked) => {
                if (!checked) {
                  vacationMutation.mutate({ vacationMode: false, returnDate: null });
                  return;
                }
                vacationMutation.mutate({
                  vacationMode: true,
                  returnDate: vacationReturnDateInput || null,
                });
              }}
              aria-label={t("dashboard.helper.vacation.label")}
            />
            </label>
            {profile.vacationMode ? (
              <p className="text-muted-foreground">
                {profile.vacationReturnDate
                  ? `${t("dashboard.helper.vacation.backOn")} ${new Date(profile.vacationReturnDate).toLocaleDateString(intlLocale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" })}`
                  : t("dashboard.helper.vacation.activeNoDate")}
              </p>
            ) : (
              <label className="flex w-full items-center justify-between gap-3 text-muted-foreground md:w-auto">
                {t("dashboard.helper.vacation.returnDateLabel")}
                <Input
                  type="date"
                  min={berlinDayFrom(new Date(), 1).key}
                  value={vacationReturnDateInput}
                  onChange={(e) => setVacationReturnDateInput(e.target.value)}
                  className="h-10 w-40"
                />
              </label>
            )}
          </div>
          <div className="flex items-center">
            <RecurringBlocksCard variant="pill" pillLabel={t("dashboard.helper.blocks.button")} />
          </div>
        </div>
        {availabilityMutation.isError && (
          <p className="mt-2 text-sm text-destructive">{t("dashboard.helper.error.generic")}</p>
        )}

        {/* ── Alerts ── */}
        {profile.vacationMode && (
          <div>
            <Alert className="mt-6 border-primary/30 bg-primary/5">
              <Palmtree className="size-4 text-primary" />
              <AlertTitle>{t("dashboard.helper.vacation.bannerTitle")}</AlertTitle>
              <AlertDescription>{t("dashboard.helper.vacation.bannerBody")}</AlertDescription>
            </Alert>
          </div>
        )}
        {!guest && <IdCheckNotice className="mt-6" />}
        {isYouth && (
          <div>
            <Alert className="mt-6 border-primary/30 bg-primary/5">
              <CalendarClock className="size-4 text-primary" />
              <AlertTitle>{t("dashboard.helper.youth.title")}</AlertTitle>
              <AlertDescription>{t("dashboard.helper.youth.banner")}</AlertDescription>
            </Alert>
          </div>
        )}

        {/* ── Anpassbare Bereiche ── */}
        <CustomizableDashboard scope="helper" widgets={widgets} />
      </div>

      {/* ── Gig detail sheet ── */}
      <Sheet
        open={selectedGig !== null}
        onOpenChange={(open) => !open && setSelectedGig(null)}
      >
        <SheetContent {...detailFocus} className="w-full overflow-y-auto sm:max-w-md">
          {selectedGig && (
            <>
              <SheetHeader>
                <SheetTitle>{tm(selectedGig.title)}</SheetTitle>
                <SheetDescription>
                  {t("dashboard.helper.detail.title")}
                </SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-4 px-1 text-sm">
                <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
                  <span className="text-muted-foreground">
                    {t("dashboard.helper.detail.customer")}
                  </span>
                  <span className="min-w-0 break-words text-right font-medium">{selectedGig.customerName}</span>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
                  <span className="text-muted-foreground">
                    {t("dashboard.helper.detail.date")}
                  </span>
                  <span className="min-w-0 break-words text-right font-medium">
                    {selectedGig.scheduledAt
                      ? new Date(selectedGig.scheduledAt).toLocaleString(intlLocale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" })
                      : "—"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
                  <span className="text-muted-foreground">
                    {t("dashboard.helper.detail.address")}
                  </span>
                  <span className="min-w-0 break-words text-right font-medium">
                    {selectedGig.address ?? publicLocationLabel(selectedGig.district)}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-border pb-3">
                  <span className="text-muted-foreground">
                    {t("dashboard.helper.detail.amount")}
                  </span>
                  <span className="font-medium text-primary">
                    {formatEuros(selectedGig.budgetCents, intlLocale)}
                  </span>
                </div>
                <div className="flex items-center justify-between pb-3">
                  <span className="text-muted-foreground">
                    {t("dashboard.helper.orders.col.status")}
                  </span>
                  <Badge
                    variant="outline"
                    className={statusColors[selectedGig.status] ?? ""}
                  >
                    {t(`status.${selectedGig.status}`)}
                  </Badge>
                </div>
                {(selectedGig.status === "pending_helper" || selectedGig.status === "assigned") && (
                  <div className="mt-6">
                    <ContractNotice partner="customer" />
                  </div>
                )}
                {selectedGig.status === "pending_helper" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      className="flex-1 gap-1.5"
                      size="sm"
                      disabled={respondMutation.isPending}
                      onClick={() =>
                        respondMutation.mutate({
                          gigId: selectedGig.id,
                          accept: true,
                          expectedScheduledAt: selectedGig.scheduledAt,
                          customerId: selectedGig.customerId,
                        })
                      }
                    >
                      <MessageSquare className="size-3.5" />
                      {selectedGig.scheduledAt ? t("app.common.confirmAppointment") : t("app.helperDashboard.acceptAndChat")}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={respondMutation.isPending}
                      onClick={() =>
                        respondMutation.mutate({
                          gigId: selectedGig.id,
                          accept: false,
                          customerId: selectedGig.customerId,
                        })
                      }
                    >
                      {t("app.common.decline")}
                    </Button>
                  </div>
                )}

                {(selectedGig.status === "pending_helper" ||
                  selectedGig.status === "assigned" ||
                  selectedGig.status === "in_progress") && (
                  <SafetyAbortButton
                    gigId={selectedGig.id}
                    onDone={() => {
                      queryClient.invalidateQueries({ queryKey: ["helper-dashboard"] });
                      setSelectedGig(null);
                    }}
                  />
                )}

                <div className="mt-6 space-y-2">
                  <p className="text-xs text-muted-foreground">{t("app.common.safetyCustomer")}</p>
                  <SafetyActions
                    userId={selectedGig.customerId}
                    userName={selectedGig.customerName}
                    gigId={selectedGig.id}
                  />
                </div>

                {(selectedGig.status === "assigned" || selectedGig.status === "in_progress") && (
                  <div className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
                    <h4 className="mb-2 text-sm font-semibold text-destructive">
                      {t("app.common.cancelJob")}
                    </h4>
                    {showCancelForm ? (
                      <div className="space-y-2">
                        <Textarea
                          placeholder={t("app.helperDashboard.reasonForTheCancellation")}
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          rows={2}
                          className="text-sm"
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={cancelMutation.isPending || !cancelReason.trim()}
                            onClick={() =>
                              cancelMutation.mutate({
                                gigId: selectedGig.id,
                                reason: cancelReason,
                              })
                            }
                          >
                            {t("app.helperDashboard.confirmCancellation")}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setShowCancelForm(false)}
                          >
                            {t("app.common.cancel")}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="mb-3 text-xs text-muted-foreground">
                          {t("app.helperDashboard.willBeInformedAboutThe", { customerName: selectedGig.customerName })}
                        </p>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => setShowCancelForm(true)}
                        >
                          <XCircle className="mr-2 size-4" />
                          {t("app.common.cancelJob")}
                        </Button>
                      </>
                    )}
                  </div>
                )}

                {selectedGig.status === "completed" && (
                  <div className="mt-6 border-t border-border pt-4">
                    <p className="mb-2 text-sm font-medium">
                      {t("app.helperDashboard.review", { customerName: selectedGig.customerName })}
                    </p>
                    {customerReviewQuery.isLoadingError ? (
                      <QueryErrorCard error={customerReviewQuery.error} />
                    ) : customerReviewQuery.isLoading ? (
                      <p className="text-xs text-muted-foreground">{t("app.helperDashboard.loading")}</p>
                    ) : (
                      <>
                        <div role="group" aria-label={t("app.common.rating")} className="flex">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setCustomerReviewRating(star)}
                              className="flex size-11 items-center justify-center rounded-md"
                              aria-label={t("app.myGigs.of5Stars", { star })}
                              aria-pressed={star === customerReviewRating}
                            >
                              <Star
                                className={`size-6 ${
                                  star <= customerReviewRating
                                    ? "fill-star text-star"
                                    : "text-muted-foreground"
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                        <Textarea
                          className="mt-2"
                          placeholder={t("app.helperDashboard.howWasWorkingWithThe")}
                          rows={2}
                          value={customerReviewComment}
                          onChange={(e) => setCustomerReviewComment(e.target.value)}
                        />
                        <Button
                          size="sm"
                          className="mt-2"
                          disabled={customerReviewMutation.isPending}
                          onClick={() =>
                            customerReviewMutation.mutate({
                              gigId: selectedGig.id,
                              rating: customerReviewRating,
                              comment: customerReviewComment,
                              isUpdate: Boolean(customerReviewQuery.data?.review),
                            })
                          }
                        >
                          {customerReviewQuery.data?.review
                            ? t("app.common.updateReview")
                            : t("app.common.writeAReview")}
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </DashboardShell>
  );
}
