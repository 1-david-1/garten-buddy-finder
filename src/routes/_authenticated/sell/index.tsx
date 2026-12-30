import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Package,
  Plus,
  Pencil,
  Trash2,
  Play,
  Pause,
  Gavel,
  Inbox,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ServiceTile } from "@/components/service-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { parseEuroToCents } from "@/lib/money";
import { formatEuros } from "@/lib/utils";
import { QueryErrorCard } from "@/components/query-error-card";
import { SERVICE_TYPES } from "@/lib/service-types";
import {
  getMyServiceListings,
  deleteServiceListing,
  publishServiceListing,
  unpublishServiceListing,
  endAuction,
  getReceivedOffers,
  acceptOffer,
  rejectOffer,
  counterOffer,
  type ServiceListing,
  type ServiceOffer,
} from "@/lib/service-listings.functions";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/sell/")({
  component: SellDashboard,
});

const STATUS_LABELS: Record<ServiceListing["status"], string> = {
  draft: "app.common.draft",
  active: "app.common.active",
  sold: "app.common.assigned",
  expired: "app.common.ended",
  cancelled: "app.common.cancelled",
};

const STATUS_COLORS: Record<ServiceListing["status"], string> = {
  draft: "text-muted-foreground border-muted/30 bg-muted/10",
  active: "text-success border-success-line bg-success-soft",
  sold: "text-primary border-primary/30 bg-primary/10",
  expired: "text-warning border-warning-line bg-warning-soft",
  cancelled: "text-destructive border-destructive/40 bg-destructive/10",
};

function serviceTypeLabel(value: string) {
  return SERVICE_TYPES.find((s) => s.value === value)?.label ?? value;
}

function SellDashboard() {
  const { t, tm, intl } = useI18n();
  const { navItems } = useAppNavItems();
  const queryClient = useQueryClient();
  const [counterOfferId, setCounterOfferId] = useState<string | null>(null);
  const [counterAmount, setCounterAmount] = useState("");

  const getMyListingsFn = useServerFn(getMyServiceListings);
  const deleteListingFn = useServerFn(deleteServiceListing);
  const publishFn = useServerFn(publishServiceListing);
  const unpublishFn = useServerFn(unpublishServiceListing);
  const endAuctionFn = useServerFn(endAuction);
  const getReceivedOffersFn = useServerFn(getReceivedOffers);
  const acceptOfferFn = useServerFn(acceptOffer);
  const rejectOfferFn = useServerFn(rejectOffer);
  const counterOfferFn = useServerFn(counterOffer);

  const listingsQuery = useQuery({
    queryKey: ["my-service-listings"],
    queryFn: () => getMyListingsFn(),
  });

  const offersQuery = useQuery({
    queryKey: ["received-offers"],
    queryFn: () => getReceivedOffersFn(),
  });

  const invalidateListings = () =>
    queryClient.invalidateQueries({ queryKey: ["my-service-listings"] });
  const invalidateOffers = () =>
    queryClient.invalidateQueries({ queryKey: ["received-offers"] });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteListingFn({ data: id }),
    onSuccess: () => {
      toast.success(t("app.sell.listingDeleted"));
      invalidateListings();
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const publishMutation = useMutation({
    mutationFn: (id: string) => publishFn({ data: id }),
    onSuccess: (listing) => {
      if (listing.awaitingGuardian) {
        toast.info(t("app.common.yourParentsHaveToAgree"), { description: tm(listing.awaitingGuardian), duration: 10000 });
      } else {
        toast.success(t("app.sell.listingPublished"));
      }
      invalidateListings();
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const unpublishMutation = useMutation({
    mutationFn: (id: string) => unpublishFn({ data: id }),
    onSuccess: () => {
      toast.success(t("app.sell.listingPaused"));
      invalidateListings();
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const endAuctionMutation = useMutation({
    mutationFn: (id: string) => endAuctionFn({ data: id }),
    onSuccess: (result) => {
      if (result.gigId) {
        toast.success(t("app.sell.auctionCompletedJobCreated"));
      } else if (result.reserveNotMet) {
        toast.info(t("app.sell.auctionEndedTheReservePrice"));
      } else {
        toast.info(t("app.sell.auctionEndedThereWereNo"));
      }
      invalidateListings();
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const acceptMutation = useMutation({
    mutationFn: (offerId: string) => acceptOfferFn({ data: offerId }),
    onSuccess: () => {
      toast.success(t("app.sell.priceOfferAcceptedPleaseConfirm"));
      invalidateOffers();
      invalidateListings();
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const rejectMutation = useMutation({
    mutationFn: (offerId: string) => rejectOfferFn({ data: offerId }),
    onSuccess: () => {
      toast.success(t("app.sell.priceOfferDeclined"));
      invalidateOffers();
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const counterMutation = useMutation({
    mutationFn: ({ offerId, cents }: { offerId: string; cents: number }) =>
      counterOfferFn({ data: { offerId, amountCents: cents } }),
    onSuccess: () => {
      toast.success(t("app.sell.counterofferSent"));
      invalidateOffers();
      setCounterOfferId(null);
      setCounterAmount("");
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const listings = listingsQuery.data ?? [];
  const offers = offersQuery.data ?? [];
  const pendingOffers = offers.filter((o) => o.status === "pending");

  return (
    <DashboardShell title={t("app.sell.myListings")} navItems={navItems} activeKey="sell">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="font-brand text-3xl">{t("app.common.myOffers")}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {t("app.sell.yourFixedServicesThatCustomers")}
          </p>
        </div>
        <Button asChild data-tour="new-listing">
          <Link to="/sell/create">
            <Plus className="size-4" />
            {t("app.common.newListing")}
          </Link>
        </Button>
      </div>

      <Tabs defaultValue="listings">
        <TabsList className="mb-4">
          <TabsTrigger value="listings">{t("app.sell.listings")}</TabsTrigger>
          <TabsTrigger value="offers">
            {t("app.sell.priceOffers")}{" "}
            {pendingOffers.length > 0 && (
              <span className="ml-1.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-xs text-primary font-semibold">
                {pendingOffers.length}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="listings">
          {listingsQuery.isLoadingError ? (
            <QueryErrorCard error={listingsQuery.error} />
          ) : listingsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>
          ) : listings.length === 0 ? (
            <Card className="border-border bg-card">
              <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
                <Package className="size-10 text-muted-foreground/40" />
                <h3 className="font-semibold">{t("app.sell.noListingsYet")}</h3>
                <p className="text-sm text-muted-foreground max-w-sm">
                  {t("app.sell.createYourFirstListingAnd")}
                </p>
                <Button asChild className="mt-2">
                  <Link to="/sell/create">
                    <Plus className="size-4" />
                    {t("app.sell.createYourFirstListing")}
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {listings.map((listing) => {
                const auctionEnded =
                  listing.listingType === "auction" &&
                  listing.status === "active" &&
                  listing.auctionEndTime &&
                  new Date(listing.auctionEndTime).getTime() < Date.now();

                return (
                  <Card
                    key={listing.id}
                    className="border-border bg-card"
                  >
                    <CardContent className="pt-[var(--card-pad)]">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                        <ServiceTile type={listing.serviceType} />
                        <div className="min-w-0 flex-1 basis-48">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <h3 className="font-semibold leading-snug">
                              {listing.title}
                            </h3>
                            <Badge
                              variant="outline"
                              className={`shrink-0 text-xs ${STATUS_COLORS[listing.status]}`}
                            >
                              {t(STATUS_LABELS[listing.status])}
                            </Badge>
                            {auctionEnded && (
                              <Badge
                                variant="outline"
                                className="shrink-0 text-xs text-warning border-warning-line bg-warning-soft"
                              >
                                {t("app.sell.auctionExpired")}
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                            <span>{tm(serviceTypeLabel(listing.serviceType))}</span>
                            <span>
                              {listing.listingType === "auction"
                                ? t("app.sell.current", { price: formatEuros(listing.currentPriceCents ?? listing.startPriceCents, intl) })
                                : formatEuros(listing.priceCents, intl)}
                            </span>
                          </div>
                        </div>

                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          {auctionEnded && (
                            <Button
                              size="sm"
                              onClick={() =>
                                endAuctionMutation.mutate(listing.id)
                              }
                              disabled={endAuctionMutation.isPending}
                            >
                              <Gavel className="size-3.5 mr-1" />
                              {t("app.sell.closeAuction")}
                            </Button>
                          )}
                          {listing.status === "draft" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => publishMutation.mutate(listing.id)}
                              disabled={publishMutation.isPending}
                            >
                              <Play className="size-3.5 mr-1" />
                              {t("app.common.publish")}
                            </Button>
                          )}
                          {listing.status === "active" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                unpublishMutation.mutate(listing.id)
                              }
                              disabled={unpublishMutation.isPending}
                            >
                              <Pause className="size-3.5 mr-1" />
                              {t("app.sell.pause")}
                            </Button>
                          )}
                          {(listing.status === "draft" ||
                            listing.status === "active") && (
                            <Button size="sm" variant="outline" asChild>
                              <Link
                                to="/sell/edit/$id"
                                params={{ id: listing.id }}
                              >
                                <Pencil className="size-3.5 mr-1" />
                                {t("app.common.edit")}
                              </Link>
                            </Button>
                          )}
                          {listing.status !== "sold" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              onClick={() => deleteMutation.mutate(listing.id)}
                              disabled={deleteMutation.isPending}
                            >
                              <Trash2 className="size-4" />
                              <span className="sr-only">{t("app.sell.deleteListing")}</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="offers">
          {offersQuery.isLoadingError ? (
            <QueryErrorCard error={offersQuery.error} />
          ) : offersQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>
          ) : offers.length === 0 ? (
            <Card className="border-border bg-card">
              <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
                <Inbox className="size-10 text-muted-foreground/40" />
                <h3 className="font-semibold">{t("app.sell.noPriceOffersYet")}</h3>
                <p className="text-sm text-muted-foreground max-w-sm">
                  {t("app.sell.asSoonAsCustomersRespond")}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {offers.map((offer) => (
                <OfferCard
                  key={offer.id}
                  offer={offer}
                  isCountering={counterOfferId === offer.id}
                  counterAmount={counterAmount}
                  onStartCounter={() => {
                    setCounterAmount("");
                    setCounterOfferId(offer.id);
                  }}
                  onCancelCounter={() => setCounterOfferId(null)}
                  onCounterAmountChange={setCounterAmount}
                  onSubmitCounter={() => {
                    const cents = parseEuroToCents(counterAmount);
                    if (cents === null) toast.error(t("app.common.pleaseEnterAnAmountFor"));
                    else counterMutation.mutate({ offerId: offer.id, cents });
                  }}
                  onAccept={() => acceptMutation.mutate(offer.id)}
                  onReject={() => rejectMutation.mutate(offer.id)}
                  isBusy={
                    acceptMutation.isPending ||
                    rejectMutation.isPending ||
                    counterMutation.isPending
                  }
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </DashboardShell>
  );
}

function OfferCard({
  offer,
  isCountering,
  counterAmount,
  onStartCounter,
  onCancelCounter,
  onCounterAmountChange,
  onSubmitCounter,
  onAccept,
  onReject,
  isBusy,
}: {
  offer: ServiceOffer;
  isCountering: boolean;
  counterAmount: string;
  onStartCounter: () => void;
  onCancelCounter: () => void;
  onCounterAmountChange: (v: string) => void;
  onSubmitCounter: () => void;
  onAccept: () => void;
  onReject: () => void;
  isBusy: boolean;
}) {
  const { t, intl } = useI18n();
  // Nach einem Gegenangebot ist der Kunde dran. Annehmen kann der Helfer sein eigenes Gegenangebot nicht.
  const canAnswer = offer.status === "pending";
  const canClose = canAnswer || offer.status === "countered";

  return (
    <Card className="border-border bg-card">
      <CardContent className="pt-[var(--card-pad)] space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium">
              {offer.listingTitle ?? t("app.common.listing")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("app.sell.from", { x: offer.offererName ?? t("app.common.customer") })}
            </p>
          </div>
          <p className="text-lg font-bold text-primary">
            {formatEuros(offer.amountCents, intl)}
            {offer.counterAmountCents !== null && (
              <span className="block text-right text-xs font-normal text-muted-foreground">
                {t("app.sell.yourCounteroffer", { counterAmountCents: formatEuros(offer.counterAmountCents, intl) })}
              </span>
            )}
          </p>
        </div>

        {offer.message && (
          <p className="text-sm text-muted-foreground bg-muted/30 rounded-lg p-2">
            {t("app.common.quotedMessage", { text: offer.message })}
          </p>
        )}

        <Badge
          variant="outline"
          className={
            offer.status === "accepted"
              ? "border-success-line text-success"
              : offer.status === "rejected" || offer.status === "withdrawn"
                ? "border-destructive/40 text-destructive"
                : offer.status === "countered"
                  ? "border-warning-line text-warning"
                  : "border-muted-foreground/40 text-muted-foreground"
          }
        >
          {offer.status === "pending" && t("app.common.pending")}
          {offer.status === "countered" && t("app.sell.counterofferSent")}
          {offer.status === "accepted" && t("app.common.accepted")}
          {offer.status === "rejected" && t("app.common.declined")}
          {offer.status === "withdrawn" && t("app.common.withdrawn")}
        </Badge>

        {canClose && (
          <div className="flex gap-2 flex-wrap">
            {isCountering && canAnswer ? (
              <div className="flex gap-2 w-full">
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder={t("app.common.amount")}
                  value={counterAmount}
                  onChange={(e) => onCounterAmountChange(e.target.value)}
                />
                <Button size="sm" variant="outline" onClick={onCancelCounter}>
                  {t("app.common.cancel")}
                </Button>
                <Button
                  size="sm"
                  onClick={onSubmitCounter}
                  disabled={!counterAmount || isBusy}
                >
                  {t("app.common.send")}
                </Button>
              </div>
            ) : (
              <>
                {canAnswer && (
                  <>
                    <Button size="sm" onClick={onAccept} disabled={isBusy}>
                      <CheckCircle2 className="size-3.5 mr-1" />
                      {t("app.common.accept")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={onStartCounter}
                      disabled={isBusy}
                    >
                      {t("app.common.counteroffer")}
                    </Button>
                  </>
                )}
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={onReject}
                  disabled={isBusy}
                >
                  <XCircle className="size-3.5 mr-1" />
                  {t("app.common.decline")}
                </Button>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
