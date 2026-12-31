import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Clock, Gavel, ChevronLeft, BadgeCheck } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ContractNotice } from "@/components/contract-notice";
import { ServiceTile } from "@/components/service-icon";
import { TrustBadge } from "@/components/trust-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { formatEuros } from "@/lib/utils";
import { SERVICE_TYPES } from "@/lib/service-types";
import { parseEuroToCents } from "@/lib/money";
import { JobAddressFields, isJobAddressComplete } from "@/components/booking/job-address-fields";
import { RememberAddress, useJobAddress } from "@/components/booking/saved-address";
import { useAuth } from "@/lib/auth";
import { QueryErrorCard } from "@/components/query-error-card";
import {
  getServiceListingById,
  getAuctionBids,
  placeAuctionBid,
  purchaseServiceListing,
  makeOffer,
  endAuction,
  purchaseWithSchedule,
} from "@/lib/service-listings.functions";
import { startConversation } from "@/lib/messaging.functions";
import { toast } from "sonner";
import { berlinInputToIso } from "@/lib/berlin-time";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/service-listings/$id")({
  component: ServiceListingDetailPage,
});

function serviceTypeLabel(value: string) {
  return SERVICE_TYPES.find((s) => s.value === value)?.label ?? value;
}

function formatTimeRemaining(endTime: string | null, t: ReturnType<typeof useI18n>["t"]): string {
  if (!endTime) return "";
  const diffMs = new Date(endTime).getTime() - Date.now();
  if (diffMs <= 0) return t("app.listingDetail.auctionEnded");
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1)
    return t("app.listingDetail.minutesLeft", { x: Math.max(1, Math.floor(diffMs / (1000 * 60))) });
  if (hours < 24) return t("app.listingDetail.hoursLeft", { hours });
  return t("app.listingDetail.daysLeft", { x: Math.floor(hours / 24) });
}

function ServiceListingDetailPage() {
  const { t, tm, intl } = useI18n();
  const { navItems } = useAppNavItems();
  const { id } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [bidDialogOpen, setBidDialogOpen] = useState(false);
  const [bidAmount, setBidAmount] = useState("");
  const [offerDialogOpen, setOfferDialogOpen] = useState(false);
  const [offerAmount, setOfferAmount] = useState("");
  const [offerMessage, setOfferMessage] = useState("");
  const [bookingDialogOpen, setBookingDialogOpen] = useState(false);
  const [bookingStart, setBookingStart] = useState("");
  const [bookingEnd, setBookingEnd] = useState("");
  const [bookingMessage, setBookingMessage] = useState("");
  // Gilt für Buchung, Preisvorschlag, Gebot und Sofortpreis auf dieser Seite
  const { place: jobAddress, setPlace: setJobAddress, remember, rememberIfWanted } = useJobAddress();
  const [buyNowOpen, setBuyNowOpen] = useState(false);
  const [hasTriedAutoEnd, setHasTriedAutoEnd] = useState(false);
  const [activePhoto, setActivePhoto] = useState(0);

  const getListingFn = useServerFn(getServiceListingById);
  const getBidsFn = useServerFn(getAuctionBids);
  const placeBidFn = useServerFn(placeAuctionBid);
  const purchaseFn = useServerFn(purchaseServiceListing);
  const purchaseWithScheduleFn = useServerFn(purchaseWithSchedule);
  const makeOfferFn = useServerFn(makeOffer);
  const endAuctionFn = useServerFn(endAuction);

  const listingQuery = useQuery({
    queryKey: ["service-listing", id],
    queryFn: () => getListingFn({ data: id }),
  });

  const listing = listingQuery.data;
  const isAuction = listing?.listingType === "auction";

  const bidsQuery = useQuery({
    queryKey: ["auction-bids", id],
    queryFn: () => getBidsFn({ data: id }),
    enabled: !!isAuction,
  });

  const auctionEnded =
    isAuction && listing?.status === "active" && listing.auctionEndTime
      ? new Date(listing.auctionEndTime).getTime() < Date.now()
      : false;

  const endAuctionMutation = useMutation({
    mutationFn: () => endAuctionFn({ data: id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["service-listing", id] });
      queryClient.invalidateQueries({ queryKey: ["auction-bids", id] });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  // Auto-close ended auctions once, when viewed (idempotent server-side).
  useEffect(() => {
    if (auctionEnded && !hasTriedAutoEnd) {
      setHasTriedAutoEnd(true);
      endAuctionMutation.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auctionEnded, hasTriedAutoEnd]);

  /** Adresse für den Server; die Knöpfe sind erst aktiv, wenn sie vollständig ist. */
  const requireAddress = () => {
    if (!isJobAddressComplete(jobAddress)) throw new Error(t("app.listingDetail.pleaseEnterTheFullAddress"));
    return jobAddress;
  };
  const addressOk = isJobAddressComplete(jobAddress);

  const purchaseMutation = useMutation({
    mutationFn: async () => purchaseFn({ data: { listingId: id, buyNow: true, expectedPriceCents: listing?.buyNowPriceCents ?? undefined, ...requireAddress() } }),
    onSuccess: (gig) => {
      toast.success(t("app.listingDetail.bookedNowSuggestAnAppointment"));
      rememberIfWanted();
      if (gig.guardian) toast.info(tm(gig.guardian.message));
      navigate({ to: "/my-gigs" });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const bookingMutation = useMutation({
    mutationFn: async () => {
      const start = berlinInputToIso(bookingStart);
      const end = berlinInputToIso(bookingEnd);
      if (!start) throw new Error(t("app.postJobForm.timeMissing"));
      if (end && end <= start) throw new Error(t("app.listingDetail.theEndHasToBe"));
      return purchaseWithScheduleFn({
        data: {
          listingId: id,
          scheduledAt: start,
          scheduledEnd: end ?? undefined,
          message: bookingMessage,
          expectedPriceCents: listing?.priceCents ?? undefined,
          ...requireAddress(),
        },
      });
    },
    onSuccess: (gig) => {
      if (gig.guardian) toast.info(tm(gig.guardian.message));
      toast.success(t("app.listingDetail.requestSentTheHelperWill"));
      rememberIfWanted();
      setBookingDialogOpen(false);
      navigate({ to: "/my-gigs" });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const startConversationFn = useServerFn(startConversation);
  const messageSellerMutation = useMutation({
    mutationFn: () =>
      startConversationFn({
        data: { otherUserId: listing!.helperId, listingId: id },
      }),
    onSuccess: (result) => {
      navigate({
        to: "/messages/$conversationId",
        params: { conversationId: result.conversationId },
      });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const bidMutation = useMutation({
    mutationFn: async (cents: number) =>
      placeBidFn({ data: { listingId: id, amountCents: cents, ...requireAddress() } }),
    onSuccess: () => {
      toast.success(t("app.listingDetail.bidPlaced"));
      rememberIfWanted();
      setBidDialogOpen(false);
      setBidAmount("");
      queryClient.invalidateQueries({ queryKey: ["service-listing", id] });
      queryClient.invalidateQueries({ queryKey: ["auction-bids", id] });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const offerMutation = useMutation({
    mutationFn: async (input: { cents: number; message: string }) =>
      makeOfferFn({
        data: {
          listingId: id,
          amountCents: input.cents,
          message: input.message,
          ...requireAddress(),
        },
      }),
    onSuccess: () => {
      toast.success(t("app.listingDetail.priceOfferSentYoullFind"));
      rememberIfWanted();
      queryClient.invalidateQueries({ queryKey: ["my-offers"] });
      setOfferDialogOpen(false);
      setOfferAmount("");
      setOfferMessage("");
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  if (listingQuery.isPending && !listingQuery.isLoadingError) {
    return (
      <DashboardShell
        title={t("app.common.listing")}
        navItems={navItems}
        activeKey="service-listings"
      >
        <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>
      </DashboardShell>
    );
  }

  if (listingQuery.isLoadingError) {
    return (
      <DashboardShell
        title={t("app.common.listing")}
        navItems={navItems}
        activeKey="service-listings"
      >
        <QueryErrorCard error={listingQuery.error} />
      </DashboardShell>
    );
  }

  if (!listing) {
    return (
      <DashboardShell
        title={t("app.common.listing")}
        navItems={navItems}
        activeKey="service-listings"
      >
        <p className="text-sm text-muted-foreground">
          {t("app.listingDetail.thisListingDoesntExistAnymore")}
        </p>
      </DashboardShell>
    );
  }

  const isOwner = user?.id === listing.helperId;
  const bidCents = parseEuroToCents(bidAmount);
  const offerCents = parseEuroToCents(offerAmount);
  const minNextBid =
    (listing.currentPriceCents ?? listing.startPriceCents ?? 0) +
    (listing.minBidIncrementCents ?? 50);

  return (
    <DashboardShell
      title={listing.title}
      navItems={navItems}
      activeKey="service-listings"
    >
      <Button asChild variant="ghost" size="sm" className="mb-4 -ml-2">
        <Link to="/service-listings">
          <ChevronLeft className="size-4 mr-1" />
          {t("app.listingDetail.backToTheListings")}
        </Link>
      </Button>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {listing.photos.length > 0 && (
            <div className="space-y-2">
              <div className="aspect-video overflow-hidden rounded-2xl border border-border">
                <img
                  src={listing.photos[activePhoto] ?? listing.photos[0]}
                  alt={listing.title}
                  className="h-full w-full object-cover"
                />
              </div>
              {listing.photos.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {listing.photos.map((url, i) => (
                    <button
                      key={url}
                      type="button"
                      aria-label={t("app.listingDetail.photoNumber", { n: i + 1, count: listing.photos.length })}
                      aria-pressed={i === activePhoto}
                      onClick={() => setActivePhoto(i)}
                      className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border transition ${
                        i === activePhoto
                          ? "border-primary"
                          : "border-border opacity-70 hover:opacity-100"
                      }`}
                    >
                      <img
                        src={url}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <Card className="border-border bg-card">
            <CardContent className="pt-[var(--card-pad)] space-y-3">
              <div className="flex items-start gap-4">
                <ServiceTile type={listing.serviceType} className="size-14" />
                <h1 className="min-w-0 flex-1 hyphens-auto break-words font-brand text-2xl leading-tight sm:text-3xl">{listing.title}</h1>
              </div>
              <div>
                <Badge variant="outline">
                  {listing.listingType === "fixed_price" && t("app.common.fixedPrice")}
                  {listing.listingType === "auction" && t("app.common.auction")}
                  {listing.listingType === "negotiable" && t("app.common.negotiable")}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <span>{tm(serviceTypeLabel(listing.serviceType))}</span>
                {listing.location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="size-3.5" />
                    {listing.location}
                  </span>
                )}
                {listing.helperName && (
                  <Link
                    to="/helpers/$helperId"
                    params={{ helperId: listing.helperId }}
                    className="inline-flex flex-wrap items-center gap-x-2 underline underline-offset-4 hover:text-primary"
                  >
                    <span>{t("app.listingDetail.provider", { helperName: listing.helperName })}</span>
                    {listing.helperVerifiedAt && (
                      <span className="inline-flex items-center gap-1 text-primary">
                        <BadgeCheck className="size-4" aria-hidden="true" />
                        <span>{t("app.common.verified")}</span>
                      </span>
                    )}
                  </Link>
                )}
                <TrustBadge level={listing.helperTrust} />
              </div>
              {!isOwner && (
                <p className="text-xs text-muted-foreground">
                  {tm(
                    listing.helperIsBusiness
                      ? "Gewerblicher Anbieter (eigene Angabe). Für den Vertrag gelten die Verbraucherschutzvorschriften, zum Beispiel das Widerrufsrecht. Den Vertrag schließt du mit dem Anbieter, nicht mit GreenMatch."
                      : "Privater Anbieter (eigene Angabe). Die Vorschriften zum Verbraucherschutz, zum Beispiel das Widerrufsrecht, gelten für den Vertrag nicht. Den Vertrag schließt du mit dem Anbieter, nicht mit GreenMatch.",
                  )}
                </p>
              )}
              {listing.description && (
                <p className="whitespace-pre-line border-t border-border pt-3">
                  {listing.description}
                </p>
              )}
            </CardContent>
          </Card>

          {isAuction && (
            <Card className="border-border bg-card">
              <CardContent className="pt-[var(--card-pad)]">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Gavel className="size-4" />
                  {t("app.listingDetail.bids", { x: bidsQuery.data?.length ?? 0 })}
                </h3>
                {bidsQuery.isLoading ? (
                  <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>
                ) : bidsQuery.isLoadingError ? (
                  <QueryErrorCard error={bidsQuery.error} />
                ) : !bidsQuery.data || bidsQuery.data.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("app.listingDetail.noBidsYet")}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {bidsQuery.data.map((bid) => (
                      <div
                        key={bid.id}
                        className="flex items-center justify-between text-sm py-1.5 border-b border-border last:border-0"
                      >
                        <span className="text-muted-foreground">
                          {bid.bidderName ?? t("app.listingDetail.bidder")}
                        </span>
                        <span className="font-medium">
                          {formatEuros(bid.amountCents, intl)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div>
          <Card className="border-border bg-card lg:sticky lg:top-20">
            <CardContent className="pt-[var(--card-pad)] space-y-4">
              {listing.status !== "active" ? (
                <div>
                  <Badge variant="outline" className="mb-2">
                    {listing.status === "sold" && t("app.common.assigned")}
                    {listing.status === "expired" && t("app.common.ended")}
                    {listing.status === "draft" && t("app.common.draft")}
                    {listing.status === "cancelled" && t("app.common.cancelled")}
                  </Badge>
                  <p className="text-sm text-muted-foreground">
                    {t("app.listingDetail.thisListingIsNoLonger")}
                  </p>
                </div>
              ) : isOwner ? (
                <div>
                  <p className="text-sm text-muted-foreground mb-3">
                    {t("app.listingDetail.thisIsYourOwnListing")}
                  </p>
                  <Button asChild variant="outline" className="w-full">
                    <Link to="/sell/edit/$id" params={{ id: listing.id }}>
                      {t("app.common.edit")}
                    </Link>
                  </Button>
                </div>
              ) : (
                <>
                  <ContractNotice partner="helper" />
                  {isAuction ? (
                    <>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {t("app.listingDetail.currentBid")}
                        </p>
                        <p className="text-2xl font-bold text-primary">
                          {formatEuros(
                            listing.currentPriceCents ??
                              listing.startPriceCents, intl,
                          )}
                        </p>
                      </div>
                      {listing.auctionEndTime && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="size-3.5" />
                          {formatTimeRemaining(listing.auctionEndTime, t)}
                        </p>
                      )}
                      {!auctionEnded && (
                        <Button
                          className="w-full"
                          onClick={() => setBidDialogOpen(true)}
                        >
                          {t("app.listingDetail.placeBid")}
                        </Button>
                      )}
                      {listing.buyNowPriceCents && !auctionEnded && (listing.currentPriceCents ?? 0) < listing.buyNowPriceCents && (
                        <Button
                          variant="outline"
                          className="w-full"
                          onClick={() => setBuyNowOpen(true)}
                        >
                          {t("app.listingDetail.bookAtTheBuyNow", { buyNowPriceCents: formatEuros(listing.buyNowPriceCents, intl) })}
                        </Button>
                      )}
                    </>
                  ) : (
                    <>
                      <div>
                        <p className="text-xs text-muted-foreground">
                          {listing.listingType === "negotiable"
                            ? t("app.listingDetail.guidePrice")
                            : t("app.common.price2")}
                        </p>
                        <p className="text-2xl font-bold text-primary">
                          {formatEuros(listing.priceCents, intl)}
                        </p>
                      </div>
                      <Button
                        className="w-full"
                        onClick={() => setBookingDialogOpen(true)}
                      >
                        {t("app.listingDetail.requestAnAppointment")}
                      </Button>
                      {listing.listingType === "negotiable" && (
                        <Button
                          variant="outline"
                          className="w-full"
                          onClick={() => setOfferDialogOpen(true)}
                        >
                          {t("app.listingDetail.suggestAPrice")}
                        </Button>
                      )}
                    </>
                  )}
                  {listing.canMessage ? (
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => messageSellerMutation.mutate()}
                      disabled={messageSellerMutation.isPending}
                    >
                      {t("app.listingDetail.messageToTheHelper")}
                    </Button>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {t("app.listingDetail.toProtectTeensTheChat")}
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={bidDialogOpen} onOpenChange={setBidDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("app.listingDetail.placeBid")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t("app.listingDetail.minimumBid", { minNextBid: formatEuros(minNextBid, intl) })}
            </p>
            <div>
              <Label htmlFor="bid-amount">{t("app.listingDetail.yourBid")}</Label>
              <Input
                id="bid-amount"
                type="text"
                inputMode="decimal"
                placeholder={(minNextBid / 100).toString().replace(".", ",")}
                value={bidAmount}
                onChange={(e) => setBidAmount(e.target.value)}
                className="mt-1"
              />
              {bidAmount && (bidCents === null || bidCents < minNextBid) && (
                <p className="mt-1 text-xs text-destructive">{t("app.listingDetail.pleaseBidAtLeast", { minNextBid: formatEuros(minNextBid, intl) })}</p>
              )}
            </div>
            <JobAddressFields value={jobAddress} onChange={setJobAddress} />
            <RememberAddress {...remember} />
            <p className="text-xs text-muted-foreground">
              {t("app.listingDetail.yourBidIsBindingIf")}
            </p>
          </div>
          <DialogFooter>
            <Button
              onClick={() => bidCents !== null && bidMutation.mutate(bidCents)}
              disabled={bidCents === null || bidCents < minNextBid || !addressOk || bidMutation.isPending}
            >
              {t("app.listingDetail.placeBid")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={offerDialogOpen} onOpenChange={setOfferDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("app.listingDetail.suggestAPrice")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="offer-amount">{t("app.listingDetail.yourPrice")}</Label>
              <Input
                id="offer-amount"
                type="text"
                inputMode="decimal"
                placeholder="30,00"
                value={offerAmount}
                onChange={(e) => setOfferAmount(e.target.value)}
                className="mt-1"
              />
              {offerAmount && offerCents === null && (
                <p className="mt-1 text-xs text-destructive">{t("app.common.pleaseEnterAnAmountFor")}</p>
              )}
            </div>
            <div>
              <Label htmlFor="offer-message">{t("app.listingDetail.messageOptional")}</Label>
              <Textarea
                id="offer-message"
                value={offerMessage}
                onChange={(e) => setOfferMessage(e.target.value)}
                className="mt-1"
              />
            </div>
            <JobAddressFields value={jobAddress} onChange={setJobAddress} />
            <RememberAddress {...remember} />
          </div>
          <DialogFooter>
            <Button
              onClick={() => offerCents !== null && offerMutation.mutate({ cents: offerCents, message: offerMessage })}
              disabled={offerCents === null || !addressOk || offerMutation.isPending}
            >
              {t("app.listingDetail.sendOffer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bookingDialogOpen} onOpenChange={setBookingDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("app.listingDetail.requestAnAppointment")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label htmlFor="booking-start">{t("app.listingDetail.whenDateTime")}</Label>
              <Input
                id="booking-start"
                type="datetime-local"
                value={bookingStart}
                onChange={(e) => setBookingStart(e.target.value)}
                className="mt-1"
                required
              />
            </div>
            <div>
              <Label htmlFor="booking-end">{t("app.listingDetail.untilWhenOptional")}</Label>
              <Input
                id="booking-end"
                type="datetime-local"
                value={bookingEnd}
                onChange={(e) => setBookingEnd(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="booking-message">{t("app.listingDetail.messageToTheHelperOptional")}</Label>
              <Textarea
                id="booking-message"
                placeholder={t("app.listingDetail.helloIdNeedHelpWith")}
                value={bookingMessage}
                onChange={(e) => setBookingMessage(e.target.value)}
                className="mt-1"
              />
            </div>
            <JobAddressFields value={jobAddress} onChange={setJobAddress} />
            <RememberAddress {...remember} />
          </div>
          <DialogFooter>
            <Button
              onClick={() => bookingMutation.mutate()}
              disabled={!bookingStart || !addressOk || bookingMutation.isPending}
            >
              {t("app.listingDetail.sendRequest")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={buyNowOpen} onOpenChange={setBuyNowOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("app.listingDetail.bookAtTheBuyNow2")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">
              {t("app.listingDetail.forThisEndsTheAuction", { title: listing.title, buyNowPriceCents: formatEuros(listing.buyNowPriceCents, intl) })}
            </p>
            <JobAddressFields value={jobAddress} onChange={setJobAddress} />
            <RememberAddress {...remember} />
          </div>
          <DialogFooter>
            <Button onClick={() => purchaseMutation.mutate()} disabled={!addressOk || purchaseMutation.isPending}>
              {t("app.listingDetail.makeBindingBooking")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
