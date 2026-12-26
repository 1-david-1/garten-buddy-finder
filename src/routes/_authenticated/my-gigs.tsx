import { RescheduleBox } from "@/components/booking/reschedule-box";
import { SafetyActions } from "@/components/safety-actions";
import { CancelGigSection } from "@/components/cancel-gig-section";
import { SafetyAbortButton } from "@/components/safety-abort-button";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  MapPin,
  Calendar,
  Euro,
  CheckCircle2,
  XCircle,
  Clock,
  Users,
  Star,
} from "lucide-react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ContractNotice } from "@/components/contract-notice";
import { ServiceTile } from "@/components/service-icon";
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
import { describeGigStatus, describePayment, TONE_CLASSES, type PaymentState } from "@/lib/gig-status";
import { isPaymentReleasable } from "@/lib/partners";
import { publicLocationLabel } from "@/lib/gig-location";
import { berlinDateTimeLocalValue, formatBerlinDate } from "@/lib/berlin-time";
import { parseEuroToCents } from "@/lib/money";
import { toastForPayout } from "@/lib/payout-toast";
import { useI18n } from "@/lib/i18n";

/** Auftrag aus getMyGigs: Zeile aus der Datenbank plus Zahlungsstatus, Name des Helfers und Bewertungs-Richtungen */
type MyGig = Omit<Tables<"gigs">, "cancelled_at" | "cancelled_by" | "cancellation_reason"> & {
  payment_state?: string | null;
  helper_name?: string | null;
  reviews?: GigReviewRef[] | null;
};

export const Route = createFileRoute("/_authenticated/my-gigs")({
  component: MyGigsPage,
  validateSearch: (search: Record<string, unknown>): {
    gig?: string;
    tab?: "active" | "past";
  } => ({
    ...(typeof search.gig === "string" ? { gig: search.gig } : {}),
    ...(search.tab === "past" || search.tab === "active" ? { tab: search.tab } : {}),
  }),
});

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
  const { gig: searchGig, tab: searchTab } = Route.useSearch();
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
    }

    // Search-Params entfernen, damit ein Reload nicht nochmal triggert
    navigate({ to: "/my-gigs", search: {}, replace: true });
  }, [searchGig, gigsQuery.data, gigsQuery.isFetching, handleReview, navigate, t]);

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
  const confirmGig = gigs.find((g) => g.id === confirmGigId) ?? null;

  return (
    <DashboardShell
      title={t("app.common.myJobs")}
      navItems={navItems}
      activeKey="my-gigs"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="font-brand text-3xl">{t("app.common.myJobs")}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {t("app.myGigs.hereYouSeeWhatsIn")}
          </p>
        </div>
        <Button asChild>
          <Link to="/create-gig">
            <Plus className="size-4" />
            {t("app.myGigs.newJob")}
          </Link>
        </Button>
      </div>

      {gigsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>
      ) : gigs.length === 0 ? (
        <Card className="border-border bg-card">
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <ServiceTile type="blumenbeete" className="size-20" />
            <h3 className="font-semibold">{t("app.myGigs.noJobsYet")}</h3>
            <p className="text-sm text-muted-foreground max-w-sm">
              {t("app.myGigs.postYourFirstJobAnd")}
            </p>
            <Button asChild className="mt-2">
              <Link to="/create-gig">
                <Plus className="size-4" />
                {t("app.common.postYourFirstJob")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-4">
            <TabsTrigger value="active">
              {t("app.common.active")}{" "}
              {activeGigs.length > 0 && (
                <span className="ml-1.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-xs text-primary font-semibold">
                  {activeGigs.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="past">{t("app.myGigs.past")}</TabsTrigger>
          </TabsList>

          <TabsContent value="active">
            <div className="space-y-3">
              {activeGigs.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  {t("app.myGigs.noActiveJobs")}
                </p>
              ) : (
                activeGigs.map((gig) => (
                  <GigCard
                    key={gig.id}
                    gig={gig}
                    onSelect={setSelectedGig}
                    onComplete={() => setConfirmGigId(gig.id)}
                    isCompleting={completeMutation.isPending}
                    onReview={(helperId, helperName) =>
                      handleReview(helperId, helperName, gig.id, gig.title)
                    }
                  />
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="past">
            <div className="space-y-3">
              {pastGigs.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  {t("app.common.noCompletedJobsYet")}
                </p>
              ) : (
                pastGigs.map((gig) => (
                  <GigCard
                    key={gig.id}
                    gig={gig}
                    onSelect={setSelectedGig}
                    onComplete={() => {}}
                    isCompleting={false}
                    onReview={(helperId, helperName) =>
                      handleReview(helperId, helperName, gig.id, gig.title)
                    }
                  />
                ))
              )}
            </div>
          </TabsContent>
        </Tabs>
      )}

      {/* Gig Details + Negotiations Dialog */}
      <Dialog
        open={!!selectedGig}
        onOpenChange={(open) => !open && setSelectedGig(null)}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {selectedGigData?.title ?? t("app.common.jobDetails")}
            </DialogTitle>
            <DialogDescription>
              {t("app.myGigs.manageOffersAndCompleteThe")}
            </DialogDescription>
          </DialogHeader>

          {selectedGigData && (
            <div className="space-y-4">
              {/* Gig-Info */}
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <MapPin className="size-3.5" />
                  {selectedGigData.address
                    ? `${selectedGigData.address}, ${selectedGigData.postal_code ?? ""}`
                    : publicLocationLabel(selectedGigData.district)}
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="size-3.5" />
                  {selectedGigData.scheduled_at
                    ? formatBerlinDate(selectedGigData.scheduled_at, intl)
                    : t("app.common.flexible")}
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Euro className="size-3.5" />
                  {t("app.common.budget", { budgetcents: formatEuros(selectedGigData.budget_cents, intl) })}
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Clock className="size-3.5" />
                  {t("app.myGigs.hours", { x: selectedGigData.duration_minutes / 60 })}
                </div>
              </div>

              {selectedGigData.description && (
                <p className="text-sm text-muted-foreground rounded-lg border border-border bg-muted/50 p-3">
                  {tm(selectedGigData.description)}
                </p>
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
                      className="h-9 text-sm"
                    />
                    <Button
                      size="sm"
                      disabled={!dateProposal || proposeDateMutation.isPending}
                      onClick={() =>
                        proposeDateMutation.mutate({
                          gigId: selectedGigData.id,
                          scheduledAt: new Date(dateProposal).toISOString(),
                        })
                      }
                    >
                      {t("app.common.send")}
                    </Button>
                  </div>
                </div>
              )}

              {selectedGigData.assigned_helper_id && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    messageMutation.mutate({
                      helperId: selectedGigData.assigned_helper_id!,
                      gigId: selectedGigData.id,
                    })
                  }
                  disabled={messageMutation.isPending}
                >
                  {t("app.myGigs.messageTheHelper")}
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

              {/* Angebote */}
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
                              <div className="flex gap-2 w-full">
                                <Input
                                  type="number"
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
                                  onClick={() => setCounterNegId(neg.id)}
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

              {/* Auftrag abschließen */}
              {(["assigned", "in_progress"].includes(selectedGigData.status) || awaitsPayment(selectedGigData)) && (
                <div className="rounded-xl border border-success-line bg-success-soft p-4">
                  <h4 className="text-sm font-semibold text-success mb-2">
                    {selectedGigData.status === "completed" ? t("app.myGigs.paymentNotConfirmedYet") : t("app.myGigs.workDone")}
                  </h4>
                  <p className="text-xs text-muted-foreground mb-3">
                    {selectedGigData.status === "completed"
                      ? t("app.myGigs.theJobIsCompletedPay")
                      : t("app.myGigs.payTheHelperDirectlyThen")}
                  </p>
                  <Button
                    size="sm"
                    
                    onClick={() => setConfirmGigId(selectedGigData.id)}
                    disabled={completeMutation.isPending}
                  >
                    <CheckCircle2 className="size-4" />
                    {selectedGigData.status === "completed" ? t("app.common.confirmPayment") : t("app.common.completeConfirmPayment")}
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Bestätigung vor der Freigabe der Zahlung */}
      <AlertDialog
        open={!!confirmGig}
        onOpenChange={(open) => !open && !completeMutation.isPending && setConfirmGigId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmGig?.status === "completed" ? t("app.common.confirmPayment2") : t("app.common.completeJobAndConfirmPayment")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmGig?.status === "completed"
                ? t("app.myGigs.youConfirmThatYouHave", { x: confirmGig?.helper_name ?? t("app.myGigs.theHelper"), title: confirmGig?.title, formatEuros: formatEuros(confirmGig?.budget_cents ?? 0, intl) })
                : t("app.myGigs.onlyConfirmOnceIsDone", { title: confirmGig?.title, x: confirmGig?.helper_name ?? t("app.myGigs.theHelper"), formatEuros: formatEuros(confirmGig?.budget_cents ?? 0, intl) })}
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
        <DialogContent>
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
                <div className="flex gap-2 mt-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={t("app.myGigs.of5Stars", { star })}
                      aria-pressed={star === reviewRating}
                      onClick={() => setReviewRating(star)}
                      className={`flex size-10 items-center justify-center rounded-md ${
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

function GigCard({
  gig,
  onSelect,
  onComplete,
  isCompleting,
  onReview,
}: {
  gig: MyGig;
  onSelect: (id: string) => void;
  onComplete: () => void;
  isCompleting: boolean;
  onReview: (helperId: string, helperName: string) => void;
}) {
  const { t, tm, intl } = useI18n();
  const paymentState = gig.payment_state as PaymentState;
  const info = describeGigStatus(gig.status, "customer", { paymentState, hasScheduledDate: !!gig.scheduled_at });
  const payment = describePayment(paymentState, "customer");
  const canComplete =
    ["assigned", "in_progress"].includes(gig.status) || (gig.status === "completed" && isPaymentReleasable(paymentState));
  const hasCustomerReview =
    Array.isArray(gig.reviews) && gig.reviews.some((r) => r.direction === "customer_to_helper");

  const place = gig.address ? `${gig.address}, ${gig.postal_code ?? ""}` : publicLocationLabel(gig.district);
  const canReview = gig.status === "completed" && !!gig.assigned_helper_id;

  return (
    <Card
      className={`cursor-pointer bg-card transition-colors hover:border-primary ${
        info.needsAction ? "border-warning-line" : "border-border"
      }`}
      onClick={() => onSelect(gig.id)}
    >
      <CardContent className="flex gap-3 pt-[var(--card-pad)] sm:gap-4">
        <ServiceTile type={gig.service_type} className="size-11 sm:size-14" />
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="min-w-0 font-semibold leading-snug">
              {/* Der Titel ist der eigentliche Knopf (Tastatur, Screenreader); die Karte ist nur eine größere Klickfläche */}
              <button
                type="button"
                className="rounded-sm text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(gig.id);
                }}
              >
                {tm(gig.title)}
              </button>
            </h3>
            <p className="shrink-0 font-semibold tabular-nums">{formatEuros(gig.budget_cents, intl)}</p>
          </div>

          <div className="space-y-0.5 text-sm text-muted-foreground">
            <p>
              {gig.scheduled_at ? formatBerlinDate(gig.scheduled_at, intl) : t("app.common.noAppointmentYet")}
              {gig.duration_minutes ? t("app.myGigs.aboutHrs", { x: (gig.duration_minutes / 60).toLocaleString(intl) }) : ""}
              {gig.helper_name ? t("app.common.with", { helpername: gig.helper_name }) : ""}
            </p>
            <p>{place}</p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline" className={TONE_CLASSES[info.tone]}>
              {tm(info.label)}
            </Badge>
            {payment && gig.status !== "cancelled" && (
              <Badge variant="outline" className={TONE_CLASSES[payment.tone]}>
                {tm(payment.label)}
              </Badge>
            )}
          </div>

          {info.next && (
            <p className={`text-sm ${info.needsAction ? "font-medium text-warning" : "text-muted-foreground"}`}>
              {tm(info.next)}
            </p>
          )}
          {gig.scheduled_at && (
            <RescheduleBox gigId={gig.id} status={gig.status} scheduledAt={gig.scheduled_at} />
          )}

          {(canComplete || canReview) && (
            <div className="flex flex-wrap gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
              {canComplete && (
                <Button size="sm" onClick={onComplete} disabled={isCompleting}>
                  {gig.status === "completed" ? t("app.common.confirmPayment") : t("app.myGigs.completeTheWork")}
                </Button>
              )}
              {canReview && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onReview(gig.assigned_helper_id!, gig.helper_name ?? t("app.common.helper"))}
                >
                  <Star />
                  {hasCustomerReview ? t("app.myGigs.editReview") : t("app.myGigs.review")}
                </Button>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
