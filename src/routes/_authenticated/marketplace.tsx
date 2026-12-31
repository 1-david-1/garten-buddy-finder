import { parseEuroToCents } from "@/lib/money";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  MapPin,
  Calendar,
  Euro,
  Clock,
  Send,
} from "lucide-react";
import { useGuest } from "@/components/guest/guest-context";
import { useReturnFocus } from "@/components/guest/use-return-focus";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { IdCheckNotice } from "@/components/verification-card";
import { useAppNavItems } from "@/lib/use-app-nav";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ContractNotice } from "@/components/contract-notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getAvailableGigs } from "@/lib/gigs.functions";
import {
  acceptCounter,
  createBid,
  declineBid,
  getMyBids,
  rebid,
} from "@/lib/negotiations.functions";
import { QueryErrorCard } from "@/components/query-error-card";
import {
  PLATFORM_FEES_ENABLED,
  PLATFORM_FEE_HELPER_RATE,
} from "@/lib/platform-fees";
import { ServiceTile } from "@/components/service-icon";
import { SERVICE_TYPES } from "@/lib/service-types";
import { toast } from "sonner";
import { publicLocationLabel } from "@/lib/gig-location";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/marketplace")({
  component: MarketplacePage,
});

const SERVICE_LABELS: Record<string, string> = Object.fromEntries(
  SERVICE_TYPES.map((s) => [s.value, s.label]),
);

function formatEuros(cents: number, intl: string) {
  return (cents / 100).toLocaleString(intl, {
    style: "currency",
    currency: "EUR",
  });
}

function timeAgo(dateStr: string, t: ReturnType<typeof useI18n>["t"]): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (days > 0) return days === 1 ? t("app.marketplace.1DayAgo") : t("app.marketplace.daysAgo", { days });
  if (hours > 0) return t("app.common.hrsAgo", { hours });
  if (mins > 0) return t("app.marketplace.minAgo", { mins });
  return t("app.common.justNow");
}

function MarketplacePage() {
  const { t, tm, intl } = useI18n();
  const queryClient = useQueryClient();
  const guest = useGuest();
  const [locationFilter, setLocationFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("all");
  const [selectedGig, setSelectedGig] = useState<any | null>(null);
  const [bidAmount, setBidAmount] = useState("");
  const [bidMessage, setBidMessage] = useState("");
  const [activeTab, setActiveTab] = useState<"browse" | "my-bids">("browse");

  const getGigsFn = useServerFn(getAvailableGigs);
  const createBidFn = useServerFn(createBid);
  const getMyBidsFn = useServerFn(getMyBids);
  const acceptCounterFn = useServerFn(acceptCounter);
  const rebidFn = useServerFn(rebid);
  const withdrawFn = useServerFn(declineBid);
  // Antwort auf ein Gegenangebot: neues Gebot in derselben Verhandlung
  const [rebidId, setRebidId] = useState<string | null>(null);
  const [rebidAmount, setRebidAmount] = useState("");

  const gigsQuery = useQuery({
    queryKey: ["available-gigs"],
    queryFn: () => getGigsFn(),
  });
  const myBidsQuery = useQuery({
    queryKey: ["my-bids"],
    queryFn: () => getMyBidsFn(),
    enabled: activeTab === "my-bids",
  });

  const bidCents = parseEuroToCents(bidAmount);
  const bidEuros = (bidCents ?? 0) / 100;
  const bidMutation = useMutation({
    mutationFn: () =>
      createBidFn({
        data: {
          gigId: selectedGig!.id,
          bidCents: bidCents ?? 0,
          message: bidMessage,
        },
      }),
    onSuccess: (res) => {
      if (res.awaitingGuardian) {
        toast.info(t("app.common.yourParentsHaveToAgree"), { description: tm(res.awaitingGuardian), duration: 10000 });
      } else {
        toast.success(t("app.marketplace.offerSubmitted"), {
          description: tm(res.autoApproved) ?? t("app.marketplace.youCanSeeTheStatus"),
        });
      }
      queryClient.invalidateQueries({ queryKey: ["available-gigs"] });
      queryClient.invalidateQueries({ queryKey: ["my-bids"] });
      queryClient.invalidateQueries({ queryKey: ["helper-requests"] });
      setSelectedGig(null);
      setBidAmount("");
      setBidMessage("");
    },
    onError: (err) =>
      toast.error(tm((err as Error).message) || t("app.marketplace.theOfferCouldntBeSubmitted")),
  });

  const refreshBids = () => {
    queryClient.invalidateQueries({ queryKey: ["my-bids"] });
    queryClient.invalidateQueries({ queryKey: ["helper-requests"] });
    queryClient.invalidateQueries({ queryKey: ["available-gigs"] });
  };
  const acceptCounterMutation = useMutation({
    mutationFn: (negotiationId: string) => acceptCounterFn({ data: { negotiationId } }),
    onSuccess: () => {
      toast.success(t("app.marketplace.counterofferAcceptedPleaseConfirmThe"));
      refreshBids();
    },
    onError: (err) => {
      toast.error(tm((err as Error).message));
      refreshBids();
    },
  });
  const rebidMutation = useMutation({
    mutationFn: (v: { negotiationId: string; bidCents: number }) => rebidFn({ data: v }),
    onSuccess: (res) => {
      if (res.awaitingGuardian) {
        toast.info(t("app.common.yourParentsHaveToAgree"), { description: tm(res.awaitingGuardian), duration: 10000 });
      } else {
        toast.success(t("app.common.newBidSent"), res.autoApproved ? { description: tm(res.autoApproved) } : undefined);
      }
      setRebidId(null);
      setRebidAmount("");
      refreshBids();
    },
    onError: (err) => {
      toast.error(tm((err as Error).message));
      refreshBids();
    },
  });
  const withdrawMutation = useMutation({
    mutationFn: (negotiationId: string) => withdrawFn({ data: { negotiationId } }),
    onSuccess: () => {
      toast.success(t("app.common.bidWithdrawn"));
      refreshBids();
    },
    onError: (err) => {
      toast.error(tm((err as Error).message));
      refreshBids();
    },
  });

  const bidFocus = useReturnFocus();
  const { navItems } = useAppNavItems();

  const gigs = gigsQuery.data?.gigs ?? [];

  const filteredGigs = gigs.filter((gig: any) => {
    if (serviceFilter !== "all" && gig.service_type !== serviceFilter)
      return false;
    const place = locationFilter.trim().toLowerCase();
    if (place) {
      const loc =
        `${gig.district ?? ""} ${gig.profiles?.city ?? ""} freiburg`.toLowerCase();
      if (!loc.includes(place)) return false;
    }
    return true;
  });

  return (
    <DashboardShell
      title={t("app.common.findJobs")}
      navItems={navItems}
      activeKey="marketplace"
    >
      <div className="mb-6">
        <h1 className="font-brand text-3xl">{t("app.marketplace.openJobs")}</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {t("app.marketplace.findJobsNearYouAnd")}
        </p>
      </div>

      {!guest && <IdCheckNotice className="mb-6" />}

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        <button
          aria-pressed={activeTab === "browse"}
          onClick={() => setActiveTab("browse")}
          className={`min-h-11 rounded-full border px-4 text-sm ${
            activeTab === "browse"
              ? "border-primary bg-secondary font-medium"
              : "border-border bg-card text-muted-foreground hover:border-primary"
          }`}
        >
          {t("app.marketplace.allJobs")}
          {filteredGigs.length > 0 && (
            <span className="ml-1.5 rounded-full bg-card px-1.5 text-xs">
              {filteredGigs.length}
            </span>
          )}
        </button>
        <button
          aria-pressed={activeTab === "my-bids"}
          onClick={() => setActiveTab("my-bids")}
          className={`min-h-11 rounded-full border px-4 text-sm ${
            activeTab === "my-bids"
              ? "border-primary bg-secondary font-medium"
              : "border-border bg-card text-muted-foreground hover:border-primary"
          }`}
        >
          {t("app.common.myOffers")}
        </button>
      </div>

      {activeTab === "browse" && (
        <>
          {/* Filter */}
          <div data-tour="job-search" className="mb-6 grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="market-service" className="mb-1.5 block">
                  {t("app.common.typeOfWork2")}
                </Label>
                <Select value={serviceFilter} onValueChange={setServiceFilter}>
                  <SelectTrigger id="market-service">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("app.common.allServices")}</SelectItem>
                    {Object.entries(SERVICE_LABELS).map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {tm(l)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="market-place" className="mb-1.5 block">
                  {t("app.marketplace.placePostalCode")}
                </Label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <Input
                    id="market-place"
                    className="pl-8"
                    placeholder={t("app.marketplace.eGWiehreOrHerdern")}
                    value={locationFilter}
                    onChange={(e) => setLocationFilter(e.target.value)}
                  />
                </div>
              </div>
          </div>

          {/* Gig-Liste */}
          {gigsQuery.isLoadingError ? (
            <QueryErrorCard error={gigsQuery.error} />
          ) : gigsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              {t("app.marketplace.loadingJobs")}
            </p>
          ) : filteredGigs.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <Search className="size-10 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">
                {gigs.length === 0
                  ? t("app.marketplace.noOpenJobsNearYou")
                  : t("app.marketplace.noJobsFoundTryDifferent")}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredGigs.map((gig: any) => (
                <Card
                  key={gig.id}
                  className="border-border bg-card cursor-pointer transition hover:border-primary/50"
                  onClick={() => {
                    if (guest) return guest.ask("customer");
                    setSelectedGig(gig);
                    setBidAmount(String(gig.budget_cents / 100));
                    setBidMessage("");
                  }}
                >
                  <CardContent className="pt-[var(--card-pad)]">
                    <div className="flex items-start gap-3">
                      <ServiceTile type={gig.service_type} />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="hyphens-auto [hyphenate-limit-chars:12_4_4] break-words font-semibold leading-snug">
                              {/* Der Klick läuft zur Karte weiter. So ist sie auch mit Tastatur und Screenreader erreichbar. */}
                              <button
                                type="button"
                                className="max-w-full rounded-sm text-left [overflow-wrap:anywhere] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                              >
                                {tm(gig.title)}
                              </button>
                            </h3>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {tm(SERVICE_LABELS[gig.service_type]) ??
                                gig.service_type}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-semibold tabular-nums">
                              {formatEuros(gig.budget_cents, intl)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {t("app.marketplace.budget")}
                            </p>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <MapPin className="size-3" />
                            {publicLocationLabel(gig.district)}
                          </span>
                          {gig.scheduled_at && (
                            <span className="flex items-center gap-1">
                              <Calendar className="size-3" />
                              {new Date(gig.scheduled_at).toLocaleDateString(
                                intl,
                              { timeZone: "Europe/Berlin" },
                              )}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <Clock className="size-3" />
                            {t("app.common.hrs", { x: (gig.duration_minutes / 60).toLocaleString(intl) })}
                          </span>
                          <span className="text-muted-foreground">
                            {timeAgo(gig.created_at, t)}
                          </span>
                        </div>

                        {gig.description && (
                          <p className="mt-2 text-sm line-clamp-2">
                            {gig.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {gig.profiles?.display_name ?? t("app.common.customer")}
                        </span>
                      </div>
                      <Badge
                        variant="outline"
                        className="text-xs border-info-line text-info bg-info-soft"
                      >
                        {gig.status === "open" ? t("app.common.open") : t("app.marketplace.negotiating")}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === "my-bids" && (
        <div className="space-y-3">
          {myBidsQuery.isLoadingError ? (
            <QueryErrorCard error={myBidsQuery.error} />
          ) : myBidsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              {t("app.common.loading2")}
            </p>
          ) : !myBidsQuery.data?.negotiations?.length ? (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <Send className="size-10 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">
                {t("app.marketplace.youHaventMadeAnyOffers")}
              </p>
            </div>
          ) : (
            myBidsQuery.data.negotiations.map((neg: any) => (
              <Card
                key={neg.id}
                className="border-border bg-card"
              >
                <CardContent className="pt-[var(--card-pad)]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold truncate">
                        {neg.gigs?.title ?? t("app.common.job")}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {t("app.marketplace.customer", { x: neg.gigs?.profiles?.display_name ?? "—" })}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-base font-bold text-primary">
                        {formatEuros(neg.counter_bid_cents ?? neg.bid_cents, intl)}
                      </p>
                      {neg.counter_bid_cents && (
                        <p className="text-xs text-muted-foreground">
                          {t("app.marketplace.counterofferFromTheCustomer")}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-2 flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className={
                        neg.status === "accepted"
                          ? "border-success-line text-success text-xs"
                          : neg.status === "declined"
                            ? "border-destructive/40 text-destructive text-xs"
                            : neg.status === "countered"
                              ? "border-warning-line text-warning text-xs"
                              : "border-muted-foreground/40 text-muted-foreground text-xs"
                      }
                    >
                      {neg.status === "pending" && t("app.marketplace.waitingForAnAnswer")}
                      {neg.status === "countered" && t("app.marketplace.counterofferReceived")}
                      {neg.status === "accepted" && t("app.common.accepted")}
                      {neg.status === "declined" && t("app.common.declined")}
                      {neg.status === "withdrawn" && t("app.common.withdrawn")}
                    </Badge>

                    {neg.gigs?.scheduled_at && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Calendar className="size-3" />
                        {new Date(neg.gigs.scheduled_at).toLocaleDateString(
                          intl,
                        { timeZone: "Europe/Berlin" },
                        )}
                      </span>
                    )}
                  </div>

                  {neg.message && (
                    <p className="mt-2 text-xs text-muted-foreground bg-muted/30 rounded p-2 italic">
                      {t("app.common.quotedMessage", { text: neg.message })}
                    </p>
                  )}

                  {/* Verhandlung: bei einem Gegenangebot ist der Helfer dran */}
                  {neg.status === "countered" && neg.counter_bid_cents != null && (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs text-muted-foreground">
                        {t("app.marketplace.yourBidCounteroffer", { bidcents: formatEuros(neg.bid_cents, intl), counterbidcents: formatEuros(neg.counter_bid_cents, intl) })}
                      </p>
                      {rebidId === neg.id ? (
                        <div className="flex flex-wrap gap-2">
                          <Input
                            type="number"
                            aria-label={t("app.common.newBid")}
                            className="min-w-0 basis-full"
                            min="1"
                            step="0.5"
                            placeholder={t("app.common.newBid")}
                            value={rebidAmount}
                            onChange={(e) => setRebidAmount(e.target.value)}
                          />
                          <Button size="sm" variant="outline" onClick={() => setRebidId(null)}>
                            {t("app.common.cancel")}
                          </Button>
                          <Button
                            size="sm"
                            disabled={parseEuroToCents(rebidAmount) === null || rebidMutation.isPending}
                            onClick={() =>
                              rebidMutation.mutate({
                                negotiationId: neg.id,
                                bidCents: parseEuroToCents(rebidAmount) ?? 0,
                              })
                            }
                          >
                            {t("app.common.send")}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <ContractNotice partner="customer" />
                          <Button
                            size="sm"
                            disabled={acceptCounterMutation.isPending}
                            onClick={() => acceptCounterMutation.mutate(neg.id)}
                          >
                            {t("app.marketplace.acceptCounteroffer", { counterbidcents: formatEuros(neg.counter_bid_cents, intl) })}
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => {
                            setRebidAmount("");
                            setRebidId(neg.id);
                          }}>
                            {t("app.common.newBid2")}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            disabled={withdrawMutation.isPending}
                            onClick={() => withdrawMutation.mutate(neg.id)}
                          >
                            {t("app.common.decline")}
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                  {neg.status === "pending" && (
                    <div className="mt-3">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                        disabled={withdrawMutation.isPending}
                        onClick={() => withdrawMutation.mutate(neg.id)}
                      >
                        {t("app.common.withdrawBid")}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Bid Dialog */}
      <Dialog
        open={!!selectedGig}
        onOpenChange={(open) => !open && setSelectedGig(null)}
      >
        <DialogContent {...bidFocus} className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("app.marketplace.makeAnOffer")}</DialogTitle>
            <DialogDescription>{tm(selectedGig?.title)}</DialogDescription>
          </DialogHeader>

          {selectedGig && (
            <div className="space-y-4">
              {/* Auftrag Info */}
              <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-2 text-sm">
                <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="size-3.5" />
                    {publicLocationLabel(selectedGig.district)}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="size-3.5" />
                    {t("app.marketplace.hrsPlanned", { x: (selectedGig.duration_minutes / 60).toLocaleString(intl) })}
                  </div>
                  {selectedGig.scheduled_at && (
                    <div className="flex items-center gap-1.5">
                      <Calendar className="size-3.5" />
                      {new Date(selectedGig.scheduled_at).toLocaleDateString(
                        intl,
                        { timeZone: "Europe/Berlin" },
                      )}
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 text-primary font-medium">
                    <Euro className="size-3.5" />
                    {t("app.common.budget", { budgetcents: formatEuros(selectedGig.budget_cents, intl) })}
                  </div>
                </div>
                {selectedGig.description && (
                  <p className="text-muted-foreground pt-2 border-t border-border">
                    {selectedGig.description}
                  </p>
                )}
              </div>

              {/* Bid Betrag */}
              <div>
                <Label htmlFor="bid-amount" className="text-sm font-medium">
                  {t("app.marketplace.yourOffer")}
                </Label>
                <div className="relative mt-1">
                  <Euro className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    id="bid-amount"
                    type="number"
                    placeholder={String(selectedGig.budget_cents / 100)}
                    value={bidAmount}
                    onChange={(e) => setBidAmount(e.target.value)}
                    className="pl-9"
                    min="1"
                    step="0.50"
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("app.marketplace.customersBudgetYouCanAsk", { budgetcents: formatEuros(selectedGig.budget_cents, intl) })}
                </p>
              </div>

              {/* Nachricht */}
              <div>
                <Label htmlFor="bid-message" className="text-sm font-medium">
                  {t("app.marketplace.shortMessageOptional")}
                </Label>
                <Textarea
                  id="bid-message"
                  placeholder={t("app.marketplace.introduceYourselfBrieflyDescribeYour")}
                  value={bidMessage}
                  onChange={(e) => setBidMessage(e.target.value)}
                  className="mt-1"
                  rows={3}
                />
              </div>

              {/* Plattform-Fee Hinweis */}
              {bidCents !== null &&
                (PLATFORM_FEES_ENABLED ? (
                  <div className="rounded-lg border border-border bg-muted/50 p-3 text-xs space-y-1">
                    <div className="flex justify-between text-muted-foreground">
                      <span>{t("app.marketplace.yourOffer2")}</span>
                      <span>{formatEuros(bidEuros * 100, intl)}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>
                        {t("app.marketplace.platformFee", { x: Math.round(PLATFORM_FEE_HELPER_RATE * 100) })}
                      </span>
                      <span>
                        {formatEuros(-bidEuros * PLATFORM_FEE_HELPER_RATE * 100, intl)}
                      </span>
                    </div>
                    <div className="flex justify-between font-semibold text-primary border-t border-border pt-1">
                      <span>{t("app.marketplace.youReceive")}</span>
                      <span>
                        {formatEuros(bidEuros * (1 - PLATFORM_FEE_HELPER_RATE) * 100, intl)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-border bg-muted/50 p-3 text-xs">
                    <div className="flex justify-between font-semibold text-primary">
                      <span>{t("app.marketplace.youReceive")}</span>
                      <span>{formatEuros(bidEuros * 100, intl)}</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {t("app.marketplace.noPlatformFeeGreenmatchIs")}
                    </p>
                  </div>
                ))}

              <Button
                className="w-full"
                onClick={() => bidMutation.mutate()}
                disabled={
                  bidMutation.isPending ||
                  !bidAmount ||
                  bidCents === null
                }
              >
                {bidMutation.isPending ? (
                  t("app.marketplace.sending")
                ) : (
                  <>
                    <Send className="size-4 mr-2" />
                    {t("app.marketplace.sendOffer")}
                  </>
                )}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
