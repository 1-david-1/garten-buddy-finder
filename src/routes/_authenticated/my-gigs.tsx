import { RescheduleBox } from "@/components/booking/reschedule-box";
import { SafetyActions } from "@/components/safety-actions";
import { CancelGigSection } from "@/components/cancel-gig-section";
import { SafetyAbortButton } from "@/components/safety-abort-button";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  Plus,
  MapPin,
  XCircle,
  Users,
  Star,
} from "lucide-react";
import { JobSteps } from "@/components/dashboard/job-stage";
import {
  TimeNotes,
  WalkStop,
  WalkSummary,
  walkRoute,
  walkSigns,
} from "@/components/dashboard/job-walk";
import { WalkScene } from "@/components/dashboard/walk-scene";
import { TrustBadge } from "@/components/trust-badge";
import { GardenOverview } from "@/components/dashboard/garden-overview";
import { JobList } from "@/components/dashboard/job-overview";
import { sortJobs } from "@/lib/job-overview";
import { isUrgent, jobAction, jobHeadline } from "@/lib/job-scene";
import { openPoints, openText, sentToHelper, shownWork, visitMode, type CheckId,
  tooLong,
  wishesOf,
} from "@/lib/job-walk";
import { objectOf } from "@/lib/garden-scenes";
import { lightAt } from "@/lib/sunlight";
import { useTheme } from "@/lib/theme";
import { useReturnFocus } from "@/components/guest/use-return-focus";
import { useVisits } from "@/lib/use-visits";
import { useRescheduleProposals } from "@/lib/use-reschedule";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { Badge } from "@/components/ui/badge";
import { ContractNotice } from "@/components/contract-notice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { getMyGigs, completeGig, proposeGigDate, type GigReviewRef } from "@/lib/gigs.functions";
import {
  getNegotiationsForGig,
  counterBid,
  acceptBid as acceptNegBid,
  declineBid,
} from "@/lib/negotiations.functions";
import { createReview, updateReview, getGigReview } from "@/lib/reviews.functions";
import { startConversation } from "@/lib/messaging.functions";
import { toast } from "sonner";
import type { Tables } from "@/integrations/supabase/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { describeGigStatus } from "@/lib/gig-status";
import { isPaymentReleasable } from "@/lib/partners";
import { publicLocationLabel } from "@/lib/gig-location";
import { berlinDateTimeLocalValue, berlinInputToIso, formatBerlinDateTime } from "@/lib/berlin-time";
import { parseEuroToCents } from "@/lib/money";
import { toastForPayout } from "@/lib/payout-toast";
import { useI18n } from "@/lib/i18n";

/** Auftrag aus getMyGigs: Zeile aus der Datenbank plus Zahlungsstatus, Name des Helfers und Bewertungs-Richtungen */
type MyGig = Omit<Tables<"gigs">, "cancelled_at" | "cancelled_by" | "original_budget_cents" | "cancellation_reason"> & {
  payment_state?: string | null;
  helper_name?: string | null;
  pending_offers: number;
  reviews?: GigReviewRef[] | null;
};

export const Route = createFileRoute("/_authenticated/my-gigs")({
  component: MyGigsPage,
  validateSearch: (search: Record<string, unknown>): {
    gig?: string;
    tab?: "active" | "past";
    /** Gleich bei den Wünschen an den Helfer anfangen */
    wishes?: true;
  } => ({
    ...(typeof search.gig === "string" ? { gig: search.gig } : {}),
    ...(search.wishes ? { wishes: true as const } : {}),
    ...(search.tab === "past" || search.tab === "active" ? { tab: search.tab } : {}),
  }),
});

const NIGHT = lightAt(new Date("2027-01-01T00:00:00Z"));

function formatEuros(cents: number, intl: string) {
  return (cents / 100).toLocaleString(intl, {
    style: "currency",
    currency: "EUR",
  });
}

function MyGigsPage() {
  const { t, tm, intl } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { gig: searchGig, tab: searchTab, wishes: searchWishes } = Route.useSearch();
  const [selectedGig, setSelectedGig] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>(searchTab === "past" ? "past" : "active");
  const [reviewGig, setReviewGig] = useState<{
    id: string;
    helperId: string;
    helperName: string;
    title?: string;
  } | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [counterAmount, setCounterAmount] = useState("");
  const [counterNegId, setCounterNegId] = useState<string | null>(null);
  const [dateProposal, setDateProposal] = useState("");
  const [isEditingReview, setIsEditingReview] = useState(false);
  const [isLoadingReview, setIsLoadingReview] = useState(false);

  const getMyGigsFn = useServerFn(getMyGigs);
  const getNegotiationsFn = useServerFn(getNegotiationsForGig);
  const completeGigFn = useServerFn(completeGig);
  const proposeDateFn = useServerFn(proposeGigDate);
  const counterBidFn = useServerFn(counterBid);
  const acceptBidFn = useServerFn(acceptNegBid);
  const declineBidFn = useServerFn(declineBid);
  const createReviewFn = useServerFn(createReview);
  const updateReviewFn = useServerFn(updateReview);
  const getGigReviewFn = useServerFn(getGigReview);

  const gigsQuery = useQuery({
    queryKey: ["my-gigs"],
    queryFn: () => getMyGigsFn(),
  });

  const activeReviewGigIdRef = useRef<string | null>(null);
  const handleReview = useCallback(
    async (helperId: string, helperName: string, gigId: string, gigTitle?: string) => {
      activeReviewGigIdRef.current = gigId;
      setReviewGig({ id: gigId, helperId, helperName, title: gigTitle });
      setReviewRating(5);
      setReviewComment("");
      setIsEditingReview(false);
      setIsLoadingReview(true);
      try {
        const reviewData = await getGigReviewFn({ data: { gigId } });
        if (activeReviewGigIdRef.current !== gigId) return;
        const existingReview = reviewData.review;

        if (existingReview) {
          setReviewRating(existingReview.rating);
          setReviewComment(existingReview.comment ?? "");
          setIsEditingReview(true);
        }
      } catch {
        if (activeReviewGigIdRef.current === gigId) {
          setReviewGig(null);
          toast.error(t("app.myGigs.theReviewCouldntBeLoaded"));
        }
      } finally {
        if (activeReviewGigIdRef.current === gigId) {
          setIsLoadingReview(false);
        }
      }
    },
    [getGigReviewFn, t],
  );

  // Wenn ein Auftrag per Search-Param kommt (?gig=ID&tab=past), direkt zum
  // passenden Bereich wechseln und die Bewertung bzw. den Auftrag oeffnen.
  useEffect(() => {
    if (searchTab === "past" || searchTab === "active") {
      setActiveTab(searchTab);
    }
  }, [searchTab]);

  const handledDeepLinkRef = useRef<string | null>(null);
  const openWishes = useRef(false);
  useEffect(() => {
    if (!searchGig) {
      handledDeepLinkRef.current = null;
      return;
    }
    if (handledDeepLinkRef.current === searchGig || !gigsQuery.data) return;

    const gig = gigsQuery.data.gigs.find((g) => g.id === searchGig);
    if (!gig) {
      if (!gigsQuery.isFetching) {
        handledDeepLinkRef.current = searchGig;
        navigate({ to: "/my-gigs", search: {}, replace: true });
      }
      return;
    }

    handledDeepLinkRef.current = searchGig;
    const isUnpaidCompleted = gig.status === "completed" && isPaymentReleasable(gig.payment_state);
    const isPast = ["completed", "cancelled"].includes(gig.status) && !isUnpaidCompleted;
    if (isPast) {
      setActiveTab("past");
    }

    if (gig.status === "completed" && gig.assigned_helper_id && !isUnpaidCompleted) {
      void handleReview(gig.assigned_helper_id, gig.helper_name ?? t("app.common.helper"), gig.id, gig.title);
    } else {
      setSelectedGig(gig.id);
      openWishes.current = !!searchWishes;
    }

    // Search-Params entfernen, damit ein Reload nicht nochmal triggert
    navigate({ to: "/my-gigs", search: {}, replace: true });
  }, [searchGig, searchWishes, gigsQuery.data, gigsQuery.isFetching, handleReview, navigate, t]);

  const selectedGigData = gigsQuery.data?.gigs.find(
    (g) => g.id === selectedGig,
  );

  const negotiationsQuery = useQuery({
    queryKey: ["negotiations", selectedGig],
    queryFn: () => getNegotiationsFn({ data: { gigId: selectedGig! } }),
    enabled: !!selectedGig,
  });

  // Vor dem Freigeben der Zahlung wird immer nachgefragt (die Bestätigung lässt sich nicht zurücknehmen)
  const [confirmGigId, setConfirmGigId] = useState<string | null>(null);

  const completeMutation = useMutation({
    mutationFn: (gigId: string) => completeGigFn({ data: { gigId } }),
    onSuccess: (res) => {
      toastForPayout(res.payout, res.newlyCompleted, t);
      queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
      queryClient.invalidateQueries({ queryKey: ["my-partners"] });
      setConfirmGigId(null);
      setSelectedGig(null);
    },
    onError: (err) => {
      toast.error(tm((err as Error).message));
      setConfirmGigId(null);
      // Nach einem Fehler den tatsächlichen Stand laden - nichts bleibt veraltet stehen
      queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
    },
  });

  const proposeDateMutation = useMutation({
    mutationFn: (input: { gigId: string; scheduledAt: string }) =>
      proposeDateFn({ data: input }),
    onSuccess: (res) => {
      toast.success(t("app.common.suggestedAppointmentSent"));
      if (res?.guardian) toast.info(tm(res.guardian.message));
      queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
      setDateProposal("");
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const counterMutation = useMutation({
    mutationFn: ({ negId, cents }: { negId: string; cents: number }) =>
      counterBidFn({ data: { negotiationId: negId, counterBidCents: cents } }),
    onSuccess: () => {
      toast.success(t("app.myGigs.counterofferSent"));
      queryClient.invalidateQueries({
        queryKey: ["negotiations", selectedGig],
      });
      queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
      setCounterNegId(null);
      setCounterAmount("");
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const acceptMutation = useMutation({
    mutationFn: (negId: string) =>
      acceptBidFn({ data: { negotiationId: negId } }),
    onSuccess: (res) => {
      toast.success(t("app.myGigs.bidAcceptedTheHelperHas"));
      if (res?.guardian) toast.info(tm(res.guardian.message));
      queryClient.invalidateQueries({
        queryKey: ["negotiations", selectedGig],
      });
      queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const startConversationFn = useServerFn(startConversation);
  const messageMutation = useMutation({
    mutationFn: (input: { helperId: string; gigId: string }) =>
      startConversationFn({
        data: { otherUserId: input.helperId, gigId: input.gigId },
      }),
    onSuccess: (result) => {
      navigate({
        to: "/messages/$conversationId",
        params: { conversationId: result.conversationId },
      });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const declineMutation = useMutation({
    mutationFn: (negId: string) =>
      declineBidFn({ data: { negotiationId: negId } }),
    onSuccess: () => {
      toast.success(t("app.myGigs.offerDeclined"));
      queryClient.invalidateQueries({
        queryKey: ["negotiations", selectedGig],
      });
      queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const reviewMutation = useMutation({
    mutationFn: (vars: { gigId: string; rating: number; comment: string; isEditing: boolean }) => {
      const payload = {
        gigId: vars.gigId,
        rating: vars.rating,
        comment: vars.comment,
      };
      return vars.isEditing
        ? updateReviewFn({ data: payload })
        : createReviewFn({ data: payload });
    },
    onSuccess: (res, vars) => {
      toast.success(vars.isEditing ? t("app.myGigs.reviewUpdated") : t("app.myGigs.reviewSubmitted"));
      activeReviewGigIdRef.current = null;
      setReviewGig(null);
      setReviewRating(5);
      setReviewComment("");
      setIsEditingReview(false);
      // Cache sofort aktualisieren und im Hintergrund neu laden, damit der Bewertungs-Button im Dashboard sofort verschwindet
      queryClient.setQueryData(
        ["my-gigs"],
        (old: Awaited<ReturnType<typeof getMyGigsFn>> | undefined) => {
          if (!old) return old;
          return {
            ...old,
            gigs: old.gigs.map((g) => {
              if (g.id !== vars.gigId) return g;
              const existing = Array.isArray(g.reviews) ? g.reviews : [];
              if (existing.some((r) => r.direction === "customer_to_helper")) {
                return g;
              }
              return {
                ...g,
                reviews: [...existing, { id: res.review.id, direction: "customer_to_helper" }],
              };
            }),
          };
        },
      );
      queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
      queryClient.invalidateQueries({ queryKey: ["marketplace-helpers"] });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const proposals = useRescheduleProposals().data?.proposals;
  /** Der Helfer hat einen anderen Termin vorgeschlagen und wartet auf Antwort. */
  const isMoved = (gigId: string) => !!proposals?.some((p) => p.gigId === gigId && !p.mine);

  // Was die Auftragsansicht zeigt: Überschrift, Satz, Preisschild und die eine Hauptaktion
  const view = (() => {
    const gig = selectedGigData;
    if (!gig) return null;
    const now = new Date();
    const offers = (negotiationsQuery.data?.negotiations ?? []).filter((n) => n.status === "pending").length;
    const state = { status: gig.status, paymentState: gig.payment_state, scheduledAt: gig.scheduled_at, moved: isMoved(gig.id) };
    const headline = jobHeadline({ ...state, pendingOffers: offers }, now);
    const next = (status: string) => {
      const info = describeGigStatus(status, "customer", { hasScheduledDate: !!gig.scheduled_at });
      return info.next ? tm(info.next) : null;
    };
    const sentence = {
      offers: next("open"),
      choose: t("app.jobView.chooseSentence"),
      waitAccept: next("pending_helper"),
      ready: t("app.jobView.readySentence"),
      working: next("in_progress"),
      check: t("app.myGigs.payTheHelperDirectlyThen"),
      pay: t("app.myGigs.theJobIsCompletedPay"),
      moved: null,
      date: null,
      clarify: null,
      done: null,
      cancelled: null,
    }[headline];
    const tag = gig.helper_name
      ? headline === "waitAccept"
        ? t("app.jobView.asked", { name: gig.helper_name })
        : gig.helper_name
      : offers > 0
        ? t("app.jobView.offerCount", { count: offers })
        : t("app.jobView.yourPrice");
    return {
      headline,
      sentence,
      tag,
      urgent: isUrgent(headline),
      action: jobAction({ ...state, hasHelper: !!gig.assigned_helper_id }, now),
    };
  })();
  const messageHelper = () =>
    messageMutation.mutate({ helperId: selectedGigData!.assigned_helper_id!, gigId: selectedGigData!.id });

  // Der Rundgang: Station, an der man gerade steht. null: Er läuft nicht.
  const visits = useVisits(gigsQuery.data?.gigs ?? []);
  const [stop, setStop] = useState<CheckId | null>(null);
  useEffect(() => {
    // Von der Übersicht aus geht es direkt zur ersten Frage, wenn es zu diesem Auftrag noch etwas zu fragen gibt.
    if (!selectedGig) return setStop(null);
    const first = openWishes.current && view && selectedGigData && visitMode(view.headline) === "brief";
    openWishes.current = false;
    setStop(first ? walkRoute(selectedGigData.service_type, visits.of(selectedGigData.id), "brief")[0] : null);
    setDateProposal("");
    // Nur beim Wechsel des Auftrags
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGig]);
  const jobFocus = useReturnFocus();
  const confirmFocus = useReturnFocus();
  const reviewFocus = useReturnFocus();
  const { theme } = useTheme();
  // Licht wie zur gewählten Uhrzeit, sonst wie zum Termin, sonst wie jetzt.
  const planned = berlinInputToIso(dateProposal) || selectedGigData?.scheduled_at || "";
  const plannedAt = planned ? new Date(planned).getTime() : NaN;
  const light = useMemo(() => {
    if (plannedAt > Date.now()) return lightAt(new Date(plannedAt));
    return theme === "dark" ? NIGHT : lightAt(new Date());
  }, [plannedAt, theme]);
  const walk = (() => {
    const gig = selectedGigData;
    if (!gig || !view) return null;
    const visit = sentToHelper(visits.of(gig.id), gig.assigned_helper_id);
    const mode = visitMode(view.headline);
    const at = mode === "look" ? null : stop;
    const ids = mode === "look" ? [] : walkRoute(gig.service_type, visit, mode);
    return {
      visit,
      mode,
      at,
      ids,
      shown: shownWork(gig.service_type, visit, view.headline, at),
      brief: visits.brief(gig),
      open: visits.open(gig),
      // Steht der Helfer fest, ist das Schicken des Rundgangs die wichtigere Nachricht.
      unsent: mode === "brief" && !!gig.assigned_helper_id && !!visits.brief(gig) && visits.brief(gig) !== visit.sent,
    };
  })();
  const walkSignsNow = useMemo(
    () => (selectedGigData && walk ? walkSigns(selectedGigData.service_type, walk.visit, walk.mode, t) : []),
    // Nur bei neuen Angaben neu, sonst würden die Schilder bei jedem Tastendruck neu gesetzt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedGigData?.id, selectedGigData?.service_type, walk?.visit, walk?.mode, t],
  );
  /** Wünsche schicken. Steht irgendwo zu viel, geht es erst dorthin zurück. */
  const sendWishes = () => {
    if (!walk || !selectedGigData) return;
    const long = tooLong(selectedGigData.service_type, walk.visit);
    if (long) {
      setStop(long);
      toast.error(t("app.walk.tooLong"));
      return;
    }
    visits.send.mutate({ job: selectedGigData, field: "sent", body: walk.brief });
  };
  const goToStop = (step: number) => {
    if (!walk?.at) return;
    setStop(walk.ids[walk.ids.indexOf(walk.at) + step] ?? null);
  };

  const { navItems } = useAppNavItems();

  const gigs = gigsQuery.data?.gigs ?? [];
  // Ein abgeschlossener Auftrag mit noch nicht freigegebener Zahlung wartet auf dich und bleibt deshalb unter "Aktiv".
  const awaitsPayment = (g: MyGig) => g.status === "completed" && isPaymentReleasable(g.payment_state);
  const activeGigs = gigs.filter(
    (g) => !["completed", "cancelled"].includes(g.status) || awaitsPayment(g),
  );
  const pastGigs = gigs.filter(
    (g) => ["completed", "cancelled"].includes(g.status) && !awaitsPayment(g),
  );
  const toJob = (gig: MyGig) => {
    const headline = jobHeadline(
      {
        status: gig.status,
        paymentState: gig.payment_state,
        scheduledAt: gig.scheduled_at,
        // Nur Gebote, über die du entscheiden musst: Nach deinem Gegenangebot ist der Helfer dran.
        pendingOffers: gig.pending_offers,
        moved: isMoved(gig.id),
      },
      new Date(),
    );
    return {
      ...gig,
      headline,
      urgent: isUrgent(headline),
      wishesMissing: visitMode(headline) === "brief" && wishesOf(gig.service_type, visits.of(gig.id)).length === 0,
    };
  };
  const activeJobs = sortJobs(activeGigs.map(toJob));
  const pastJobs = pastGigs.map(toJob);
  const confirmGig = gigs.find((g) => g.id === confirmGigId) ?? null;
  // Bezahlt bestätigen lässt sich nicht zurücknehmen: Was beim Rundgang fehlte, steht deshalb hier noch einmal.
  const confirmOpen = confirmGig
    ? openPoints(confirmGig.service_type, visits.of(confirmGig.id)).map((id) => openText(id, confirmGig.service_type, visits.of(confirmGig.id), t))
    : [];

  return (
    <DashboardShell
      title={t("app.common.myJobs")}
      navItems={navItems}
      activeKey="my-gigs"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="font-brand text-3xl">{t("app.common.myJobs")}</h1>
        {gigs.length > 0 && (
          // Am Handy steht derselbe Knopf schon in der Leiste unten.
          <Button asChild className="max-md:hidden">
            <Link to="/create-gig">
              <Plus className="size-4" />
              {t("app.myGigs.newJob")}
            </Link>
          </Button>
        )}
      </div>

      {gigsQuery.isLoading ? (
        <p className="mt-6 text-sm text-muted-foreground">{t("app.common.loading2")}</p>
      ) : !gigsQuery.data ? (
        <div role="alert" className="mt-6 space-y-3">
          <p className="text-muted-foreground">{t("app.customerDashboard.thisCouldntBeLoadedRight")}</p>
          <Button variant="outline" onClick={() => void gigsQuery.refetch()}>
            {t("app.customerDashboard.tryAgain")}
          </Button>
        </div>
      ) : (
        <div className="mt-2 grid items-start gap-x-10 gap-y-6 lg:grid-cols-[1.15fr_1fr]">
          <div className="min-w-0 lg:sticky lg:top-20">
            <GardenOverview jobs={gigs.map(toJob)} active={activeJobs} onSelect={setSelectedGig} />
          </div>

          {gigs.length === 0 ? (
            <div className="space-y-4 lg:self-center">
              <p className="leading-relaxed text-muted-foreground">{t("app.myGigs.postYourFirstJobAnd")}</p>
              <Button asChild size="lg" className="max-sm:w-full">
                <Link to="/create-gig">
                  <Plus className="size-4" />
                  {t("app.common.postYourFirstJob")}
                </Link>
              </Button>
            </div>
          ) : (
            <Tabs value={activeTab} onValueChange={setActiveTab} className="min-w-0">
              <TabsList className="mb-4">
                <TabsTrigger value="active">{t("app.common.active")}</TabsTrigger>
                <TabsTrigger value="past">{t("app.myGigs.past")}</TabsTrigger>
              </TabsList>
              <TabsContent value="active">
                {activeJobs.length === 0 ? (
                  <p className="py-4 text-sm text-muted-foreground">{t("app.myGigs.noActiveJobs")}</p>
                ) : (
                  <JobList jobs={activeJobs} onSelect={setSelectedGig} />
                )}
              </TabsContent>
              <TabsContent value="past">
                {pastJobs.length === 0 ? (
                  <p className="py-4 text-sm text-muted-foreground">{t("app.common.noCompletedJobsYet")}</p>
                ) : (
                  <JobList jobs={pastJobs} onSelect={setSelectedGig} />
                )}
              </TabsContent>
            </Tabs>
          )}
        </div>
      )}

      {/* Auftragsansicht: Man steht im Garten vor dem, was gemacht wird. Darunter (breit: daneben) nur, was jetzt zählt */}
      <Dialog
        open={!!selectedGig}
        onOpenChange={(open) => !open && setSelectedGig(null)}
      >
        <DialogContent
          flush
          {...jobFocus}
          onEscapeKeyDown={(e) => {
            if (!walk?.at) return;
            e.preventDefault();
            setStop(null);
          }}
          className="flex scroll-pb-24 flex-col gap-0 overflow-x-hidden bg-background p-0 sm:max-w-lg sm:p-0 lg:h-[min(48rem,calc(100%-3rem))] lg:max-w-5xl lg:flex-row lg:overflow-hidden lg:[&>[data-close]]:absolute lg:[&>[data-close]]:inset-x-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:rounded-none max-sm:border-0 [&>[data-close]>button]:size-11 [&>[data-close]>button]:rounded-full [&>[data-close]>button]:border-2 [&>[data-close]>button]:border-[#16241b] [&>[data-close]>button]:bg-white [&>[data-close]>button]:text-[#16241b] [&>[data-close]>button_svg]:opacity-100"
        >
          {!(selectedGigData && view && walk) && (
            <DialogHeader className="px-5 pr-16 pt-4">
              <DialogTitle className="font-brand text-xl">{t("app.common.jobDetails")}</DialogTitle>
            </DialogHeader>
          )}
          <DialogDescription className="sr-only">{t("app.myGigs.manageOffersAndCompleteThe")}</DialogDescription>

          {selectedGigData && view && walk && (
            <>
              {view.headline !== "cancelled" && (
                <WalkScene
                  key={selectedGigData.id}
                  id={selectedGigData.id}
                  service={selectedGigData.service_type}
                  at={walk.at ?? objectOf(selectedGigData.service_type)}
                  active={!!walk.at}
                  signs={walkSignsNow}
                  light={light}
                  look={walk.shown.look}
                  onPick={setStop}
                  // Beim Beantworten zählen die Fragen, da darf das Bild kleiner sein.
                  className={`${walk.at ? "h-[32svh] min-h-40" : "h-[29svh] min-h-40"} max-h-[27rem] w-full shrink-0 lg:h-full lg:max-h-none lg:w-[56%]`}
                >
                  {walk.at && (walk.shown.preview || walk.at === walk.ids[0]) && (
                    <p className="pointer-events-none absolute bottom-3 left-4 rounded-lg bg-[#16241b]/85 px-2.5 py-1 text-xs font-medium text-white will-change-transform">
                      {t(walk.shown.preview ? "app.walk.preview" : "app.walk.lookHint")}
                    </p>
                  )}
                </WalkScene>
              )}

              <div className="flex min-w-0 grow flex-col lg:overflow-y-auto lg:scroll-pb-24">
              {/* Titel, Preis und Stand stehen unter dem Bild, nicht darauf: Auf manchen Geräten legt sich das bewegte Bild über alles, was darauf liegt. */}
              <DialogHeader className={`px-5 text-left lg:pr-16 lg:pt-5 ${view.headline === "cancelled" ? "pr-16 pt-4" : "pt-4"}`}>
                <DialogTitle
                  className={walk.at ? "text-sm font-medium leading-snug text-muted-foreground" : "break-words font-brand text-2xl leading-tight"}
                >
                  {tm(selectedGigData.title)}
                </DialogTitle>
                {!walk.at && view.headline !== "cancelled" && (
                  <p data-price className="flex flex-wrap items-baseline gap-x-2 text-muted-foreground">
                    <span className="font-brand text-xl text-foreground">{formatEuros(selectedGigData.budget_cents, intl)}</span>
                    {view.tag}
                  </p>
                )}
              </DialogHeader>
              {walk.at && walk.mode !== "look" ? (
                <>
                  <div className="px-5 pb-6 pt-1">
                    <WalkStop
                      service={selectedGigData.service_type}
                      mode={walk.mode}
                      at={walk.at}
                      visit={walk.visit}
                      onChange={(next) => visits.change(selectedGigData.id, next)}
                      onAnswered={() => goToStop(1)}
                      onClose={() => setStop(null)}
                    />
                  </div>
                  <div className="sticky bottom-0 mt-auto flex gap-3 border-t border-border bg-background px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                    {walk.ids[0] !== walk.at && (
                      <Button size="lg" variant="outline" className="min-w-0 flex-1 px-3" onClick={() => goToStop(-1)}>
                        {t("app.walk.back")}
                      </Button>
                    )}
                    <Button
                      size="lg"
                      className="min-w-0 flex-1 px-3"
                      disabled={walk.mode === "brief" && tooLong(selectedGigData.service_type, walk.visit) === walk.at}
                      onClick={() => goToStop(1)}
                    >
                      {t(walk.ids.at(-1) === walk.at ? "app.walk.done" : "app.walk.next")}
                    </Button>
                  </div>
                </>
              ) : (
              <>
              <div className="min-w-0 space-y-6 px-5 pb-6 pt-4">
                <div className="space-y-3">
                  <h2 className={`plate text-2xl ${view.urgent ? "plate-sun" : ""}`}>
                    <span>{t(`app.jobHeadline.${view.headline}`)}</span>
                  </h2>
                  {view.sentence && <p className="leading-relaxed text-muted-foreground">{view.sentence}</p>}
                </div>

                {walk.mode !== "look" && (
                  <WalkSummary
                    service={selectedGigData.service_type}
                    mode={walk.mode}
                    visit={walk.visit}
                    text={walk.brief}
                    openText={walk.open}
                    helperName={selectedGigData.assigned_helper_id ? (selectedGigData.helper_name ?? t("app.common.helper")) : null}
                    hasLast={!!visits.last(selectedGigData)}
                    sending={visits.send.isPending}
                    inlineSend={view.action !== "message"}
                    onStart={(at) => setStop(at ?? walk.ids[0])}
                    onLast={() => visits.change(selectedGigData.id, visits.last(selectedGigData) ?? {})}
                    onSend={(field) =>
                      field === "sent" ? sendWishes() : visits.send.mutate({ job: selectedGigData, field, body: walk.open })
                    }
                  />
                )}

                <JobSteps
                  status={selectedGigData.status}
                  paymentState={selectedGigData.payment_state}
                  urgent={view.urgent}
                />

                {view.headline === "moved" && (
                  <RescheduleBox gigId={selectedGigData.id} status={selectedGigData.status} scheduledAt={selectedGigData.scheduled_at} />
                )}

              {["pending_helper", "assigned"].includes(selectedGigData.status) && !selectedGigData.scheduled_at && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-3">
                  <h4 className="text-sm font-semibold text-primary">{t("app.myGigs.sendSuggestedAppointment")}</h4>
                  <p className="text-xs text-muted-foreground">
                    {t("app.myGigs.thePriceIsAgreedNow")}
                  </p>
                  <div className="flex gap-2">
                    <Input
                      type="datetime-local"
                      min={berlinDateTimeLocalValue(new Date())}
                      value={dateProposal}
                      onChange={(e) => setDateProposal(e.target.value)}
                      className="h-9 min-w-0 text-sm pointer-coarse:h-11"
                    />
                    <Button
                      size="sm"
                      disabled={!dateProposal || proposeDateMutation.isPending}
                      onClick={() =>
                        proposeDateMutation.mutate({
                          gigId: selectedGigData.id,
                          scheduledAt: berlinInputToIso(dateProposal) ?? dateProposal,
                        })
                      }
                    >
                      {t("app.common.send")}
                    </Button>
                  </div>
                  {plannedAt > 0 && (
                    <TimeNotes service={selectedGigData.service_type} date={new Date(plannedAt)} minutes={selectedGigData.duration_minutes} />
                  )}
                </div>
              )}

              {["open", "negotiating"].includes(selectedGigData.status) && (
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
                  <Users className="size-4 text-primary" />
                  {t("app.myGigs.incomingOffers")}
                  {(negotiationsQuery.data?.negotiations?.length ?? 0) > 0 && (
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary font-bold">
                      {negotiationsQuery.data?.negotiations?.length}
                    </span>
                  )}
                </h3>

                {negotiationsQuery.isLoading ? (
                  <p className="text-sm text-muted-foreground">
                    {t("app.myGigs.loadingOffers")}
                  </p>
                ) : negotiationsQuery.isLoadingError ? (
                  <div role="alert" className="space-y-3 text-sm">
                    <p className="text-muted-foreground">{t("app.customerDashboard.thisCouldntBeLoadedRight")}</p>
                    <Button variant="outline" onClick={() => void negotiationsQuery.refetch()}>
                      {t("app.customerDashboard.tryAgain")}
                    </Button>
                  </div>
                ) : !negotiationsQuery.data?.negotiations?.length ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">
                    {t("app.myGigs.noOffersYet")}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {negotiationsQuery.data.negotiations.map((neg) => (
                      <div
                        key={neg.id}
                        className="rounded-xl border border-border bg-card p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <Avatar className="size-9">
                              <AvatarFallback className="bg-primary/15 text-primary text-xs">
                                {(neg.profiles?.display_name ?? "?")
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-sm font-medium">
                                {neg.profiles?.display_name ?? t("app.common.helper")}
                              </p>
                              {neg.profiles?.city && (
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                  <MapPin className="size-3" />
                                  {neg.profiles.city}
                                </p>
                              )}
                              {neg.trust_level && (
                                <div className="mt-2">
                                  <TrustBadge level={neg.trust_level} />
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-lg font-bold text-primary">
                              {formatEuros(
                                neg.counter_bid_cents ?? neg.bid_cents, intl,
                              )}
                            </p>
                            {neg.counter_bid_cents && (
                              <p className="text-xs text-muted-foreground line-through">
                                {t("app.myGigs.originally", { bidcents: formatEuros(neg.bid_cents, intl) })}
                              </p>
                            )}
                          </div>
                        </div>

                        {neg.message && (
                          <p className="text-sm text-muted-foreground bg-muted/30 rounded-lg p-2">
                            {t("app.common.quotedMessage", { text: neg.message })}
                          </p>
                        )}

                        {neg.status === "pending" && <ContractNotice partner="helper" />}
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={
                              neg.status === "accepted"
                                ? "border-success-line text-success"
                                : neg.status === "declined"
                                  ? "border-destructive/40 text-destructive"
                                  : neg.status === "countered"
                                    ? "border-warning-line text-warning"
                                    : "border-muted-foreground/40 text-muted-foreground"
                            }
                          >
                            {neg.status === "pending" && t("app.common.pending")}
                            {neg.status === "countered" && t("app.myGigs.counterofferInProgress")}
                            {neg.status === "accepted" && t("app.myGigs.accepted")}
                            {neg.status === "declined" && t("app.common.declined")}
                            {neg.status === "withdrawn" && t("app.common.withdrawn")}
                          </Badge>
                        </div>

                        {neg.status === "countered" && (
                          <div className="space-y-2">
                            <p className="text-xs text-muted-foreground">
                              {t("app.myGigs.theHelperHasYourCounteroffer")}
                            </p>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => declineMutation.mutate(neg.id)}
                              disabled={declineMutation.isPending}
                            >
                              <XCircle className="size-3.5 mr-1" />
                              {t("app.myGigs.endNegotiation")}
                            </Button>
                          </div>
                        )}
                        {neg.status === "pending" ? (
                          <div className="flex gap-2 flex-wrap">
                            {counterNegId === neg.id ? (
                              <div className="flex w-full flex-wrap gap-2">
                                <Input
                                  type="number"
                                  aria-label={t("app.common.amount")}
                                  className="min-w-0 basis-full"
                                  placeholder={t("app.common.amount")}
                                  value={counterAmount}
                                  onChange={(e) =>
                                    setCounterAmount(e.target.value)
                                  }
                                />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setCounterNegId(null)}
                                >
                                  {t("app.common.cancel")}
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() =>
                                  {
                                    const cents = parseEuroToCents(counterAmount);
                                    if (cents === null) toast.error(t("app.common.pleaseEnterAnAmountFor"));
                                    else counterMutation.mutate({ negId: neg.id, cents });
                                  }
                                  }
                                  disabled={
                                    !counterAmount || counterMutation.isPending
                                  }
                                >
                                  {t("app.common.send")}
                                </Button>
                              </div>
                            ) : (
                              <>
                                <Button
                                  size="sm"
                                  onClick={() => acceptMutation.mutate(neg.id)}
                                  disabled={acceptMutation.isPending}
                                >
                                  {t("app.common.accept")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setCounterAmount("");
                                    setCounterNegId(neg.id);
                                  }}
                                >
                                  {t("app.common.counteroffer")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => declineMutation.mutate(neg.id)}
                                  disabled={declineMutation.isPending}
                                >
                                  <XCircle className="size-3.5 mr-1" />
                                  {t("app.common.decline")}
                                </Button>
                              </>
                            )}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              )}

                <div className="text-sm">
                  <p className="font-medium">
                    {selectedGigData.scheduled_at
                      ? formatBerlinDateTime(selectedGigData.scheduled_at, intl)
                      : t("app.common.noAppointmentYet")}
                    {" · "}
                    {t("app.myGigs.hours", { x: (selectedGigData.duration_minutes / 60).toLocaleString(intl) })}
                  </p>
                  <p className="text-muted-foreground">
                    {selectedGigData.address
                      ? `${selectedGigData.address}, ${selectedGigData.postal_code ?? ""}`
                      : publicLocationLabel(selectedGigData.district)}
                  </p>
                  {selectedGigData.scheduled_at && plannedAt > Date.now() && (
                    <div className="mt-2">
                      <TimeNotes service={selectedGigData.service_type} date={new Date(plannedAt)} minutes={selectedGigData.duration_minutes} />
                    </div>
                  )}
                </div>

                {selectedGigData.scheduled_at && view.headline !== "moved" && (
                  <RescheduleBox gigId={selectedGigData.id} status={selectedGigData.status} scheduledAt={selectedGigData.scheduled_at} />
                )}

                {selectedGigData.description && (
                  <details className="group border-y border-border">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium">
                      {t("app.jobView.details")}
                      <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
                    </summary>
                    <p className="pb-3 text-sm text-muted-foreground">{tm(selectedGigData.description)}</p>
                  </details>
                )}

                {selectedGigData.assigned_helper_id && (view.action !== "message" || walk.unsent) && (
                  <Button variant="outline" className="mr-4" onClick={messageHelper} disabled={messageMutation.isPending}>
                    {t("app.myGigs.messageTheHelper")}
                  </Button>
                )}
                {selectedGigData.status === "assigned" && view.action !== "complete" && (
                  <Button variant="link" className="h-auto min-h-11 px-0" onClick={() => setConfirmGigId(selectedGigData.id)}>
                    {t("app.jobView.finishEarly")}
                  </Button>
                )}

              {selectedGigData.assigned_helper_id && (
                <div className="space-y-3 rounded-xl border border-border p-3">
                  <p className="text-xs text-muted-foreground">{t("app.common.safety")}</p>
                  <SafetyActions
                    userId={selectedGigData.assigned_helper_id}
                    userName={selectedGigData.helper_name ?? t("app.common.helper")}
                    gigId={selectedGigData.id}
                  />
                  {(selectedGigData.status === "pending_helper" ||
                    selectedGigData.status === "assigned" ||
                    selectedGigData.status === "in_progress") && (
                    <SafetyAbortButton
                      gigId={selectedGigData.id}
                      onDone={() => queryClient.invalidateQueries({ queryKey: ["my-gigs"] })}
                    />
                  )}
                </div>
              )}

              {["open", "negotiating", "pending_helper", "assigned", "in_progress"].includes(selectedGigData.status) && (
                <CancelGigSection
                  key={selectedGigData.id}
                  gigId={selectedGigData.id}
                  hasHelper={!!selectedGigData.assigned_helper_id}
                  onDone={() => {
                    setSelectedGig(null);
                    queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
                  }}
                />
              )}
              </div>

              {view.action && view.action !== "date" && (
                <div className="sticky bottom-0 mt-auto border-t border-border bg-background px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                  <Button
                    size="lg"
                    className="h-auto min-h-12 w-full whitespace-normal py-2"
                    disabled={completeMutation.isPending || messageMutation.isPending || visits.send.isPending}
                    onClick={() => {
                      if (view.action === "message" && walk.unsent) sendWishes();
                      else if (view.action === "complete") setConfirmGigId(selectedGigData.id);
                      else if (view.action === "message") messageHelper();
                      else {
                        setSelectedGig(null);
                        void handleReview(
                          selectedGigData.assigned_helper_id!,
                          selectedGigData.helper_name ?? t("app.common.helper"),
                          selectedGigData.id,
                          selectedGigData.title,
                        );
                      }
                    }}
                  >
                    {view.action === "message" &&
                      (walk.unsent
                        ? t(walk.visit.sent ? "app.walk.resend" : "app.walk.send", {
                            name: selectedGigData.helper_name ?? t("app.common.helper"),
                          })
                        : t("app.myGigs.messageTheHelper"))}
                    {view.action === "review" &&
                      (selectedGigData.reviews?.some((r) => r.direction === "customer_to_helper")
                        ? t("app.myGigs.editReview")
                        : t("app.myGigs.review"))}
                    {view.action === "complete" &&
                      (selectedGigData.status === "completed"
                        ? t("app.common.confirmPayment")
                        : t("app.common.completeConfirmPayment"))}
                  </Button>
                </div>
              )}
              </>
              )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Bestätigung vor der Freigabe der Zahlung */}
      <AlertDialog
        open={!!confirmGig}
        onOpenChange={(open) => !open && !completeMutation.isPending && setConfirmGigId(null)}
      >
        <AlertDialogContent {...confirmFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmGig?.status === "completed" ? t("app.common.confirmPayment2") : t("app.common.completeJobAndConfirmPayment")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmGig?.status === "completed"
                ? t("app.myGigs.youConfirmThatYouHave", { x: confirmGig?.helper_name ?? t("app.myGigs.theHelper"), title: confirmGig?.title, formatEuros: formatEuros(confirmGig?.budget_cents ?? 0, intl) })
                : t("app.myGigs.onlyConfirmOnceIsDone", { title: confirmGig?.title, x: confirmGig?.helper_name ?? t("app.myGigs.theHelper"), formatEuros: formatEuros(confirmGig?.budget_cents ?? 0, intl) })}
              {confirmOpen.length > 0 && (
                <span className="mt-3 block border-l-4 border-destructive pl-3 font-medium text-foreground">
                  {t("app.walk.confirmOpen", { points: confirmOpen.join(", ") })}
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={completeMutation.isPending}>{t("app.common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={completeMutation.isPending}
              onClick={(e) => {
                // Dialog bleibt offen, bis das Ergebnis da ist (Doppelklick-sicher)
                e.preventDefault();
                if (confirmGig) completeMutation.mutate(confirmGig.id);
              }}
            >
              {completeMutation.isPending ? t("app.common.saving") : t("app.common.yesPaid")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Review Dialog */}
      <Dialog
        open={!!reviewGig}
        onOpenChange={(open) => {
          if (!open) {
            activeReviewGigIdRef.current = null;
            setReviewGig(null);
            setIsLoadingReview(false);
          }
        }}
      >
        <DialogContent {...reviewFocus}>
          <DialogHeader>
            <DialogTitle>
              {isEditingReview ? t("app.myGigs.editReview") : t("app.common.writeAReview")}
            </DialogTitle>
            <DialogDescription>
              {reviewGig?.title
                ? t("app.myGigs.reviewTheWorkOf", { title: reviewGig.title, helperName: reviewGig.helperName })
                : t("app.myGigs.reviewTheWorkOf2", { helperName: reviewGig?.helperName })}
            </DialogDescription>
          </DialogHeader>

          {isLoadingReview ? (
            <p className="text-sm text-muted-foreground py-4">{t("app.common.loading2")}</p>
          ) : (
            <div className="space-y-4">
              <div>
                <Label className="text-sm">{t("app.common.rating")}</Label>
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={t("app.myGigs.of5Stars", { star })}
                      aria-pressed={star === reviewRating}
                      onClick={() => setReviewRating(star)}
                      className={`flex size-11 items-center justify-center rounded-md ${
                        star <= reviewRating ? "text-star" : "text-border"
                      }`}
                    >
                      <Star className="size-7" fill="currentColor" />
                    </button>
                  ))}
                  <span className="ml-2 text-sm text-muted-foreground self-center">
                    {reviewRating}/5
                  </span>
                </div>
              </div>

              <div>
                <Label htmlFor="review-comment" className="text-sm">
                  {t("app.myGigs.commentOptional")}
                </Label>
                <Textarea
                  id="review-comment"
                  placeholder={t("app.myGigs.howWasTheWorkWhat")}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="mt-1"
                  rows={3}
                />
              </div>

              <Button
                className="w-full"
                onClick={() =>
                  reviewGig &&
                  reviewMutation.mutate({
                    gigId: reviewGig.id,
                    rating: reviewRating,
                    comment: reviewComment,
                    isEditing: isEditingReview,
                  })
                }
                disabled={reviewMutation.isPending}
              >
                <Star className="size-4" />
                {reviewMutation.isPending
                  ? t("app.common.saving2")
                  : isEditingReview
                    ? t("app.common.updateReview")
                    : t("app.myGigs.submitReview")}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
