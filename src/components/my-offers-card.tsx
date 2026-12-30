import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ContractNotice } from "@/components/contract-notice";
import { QueryErrorCard } from "@/components/query-error-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { acceptOffer, getMyOffers, withdrawOffer, type OfferStatus } from "@/lib/service-listings.functions";
import { formatEuros } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

const STATUS: Record<OfferStatus, string> = {
  pending: "app.myOffersCard.waitingForAnAnswer",
  countered: "app.myOffersCard.counterofferForYou",
  accepted: "app.common.accepted",
  rejected: "app.common.declined",
  withdrawn: "app.common.withdrawn",
};

/** Preisvorschläge, die ich Helfern gemacht habe. Ohne Vorschläge bleibt der Bereich unsichtbar. */
export function MyOffersCard() {
  const { t, tm, intl } = useI18n();
  const queryClient = useQueryClient();
  const listFn = useServerFn(getMyOffers);
  const acceptFn = useServerFn(acceptOffer);
  const withdrawFn = useServerFn(withdrawOffer);
  const [showAll, setShowAll] = useState(false);

  const query = useQuery({ queryKey: ["my-offers"], queryFn: () => listFn() });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["my-offers"] });

  const accept = useMutation({
    mutationFn: (id: string) => acceptFn({ data: id }),
    onSuccess: (gig) => {
      toast.success(t("app.myOffersCard.acceptedNowSuggestAnAppointment"));
      if (gig.guardian) toast.info(tm(gig.guardian.message));
      queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
    },
    onError: (e) => toast.error(tm((e as Error).message)),
    onSettled: refresh,
  });
  const withdraw = useMutation({
    mutationFn: (id: string) => withdrawFn({ data: id }),
    onSuccess: () => toast.success(t("app.myOffersCard.priceOfferEnded")),
    onError: (e) => toast.error(tm((e as Error).message)),
    onSettled: refresh,
  });

  if (query.isLoadingError) return <QueryErrorCard error={query.error} />;
  const offers = query.data ?? [];
  if (offers.length === 0) return null;
  const isOpen = (s: OfferStatus) => s === "pending" || s === "countered";
  const open = offers.filter((o) => isOpen(o.status)).sort((a, b) => Number(b.status === "countered") - Number(a.status === "countered"));
  const visible = showAll ? [...open, ...offers.filter((o) => !isOpen(o.status))] : open;
  const busy = accept.isPending || withdraw.isPending;

  return (
    <Card className="mb-6 border-border bg-card">
      <CardContent className="space-y-3 pt-[var(--card-pad)]">
        <h2 className="font-semibold">{t("app.myOffersCard.myPriceOffers")}</h2>
        {visible.length === 0 && <p className="text-sm text-muted-foreground">{t("app.myOffersCard.noOfferIsOpenRight")}</p>}
        <ul className="space-y-3">
          {visible.map((o) => (
            <li key={o.id} className="space-y-3 rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link
                    to="/service-listings/$id"
                    params={{ id: o.listingId }}
                    className="text-sm font-medium underline-offset-2 hover:underline"
                  >
                    {o.listingTitle ?? t("app.myOffersCard.listingNoLongerAvailable")}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {t("app.myOffersCard.yourOffer", { amountCents: formatEuros(o.amountCents, intl) })}
                    {o.counterAmountCents !== null && <>{t("app.myOffersCard.counteroffer", { counterAmountCents: formatEuros(o.counterAmountCents, intl) })}</>}
                  </p>
                </div>
                <Badge variant="outline" className={o.status === "countered" ? "border-warning-line text-warning" : undefined}>
                  {t(STATUS[o.status])}
                </Badge>
              </div>
              {o.status === "countered" && <ContractNotice partner="helper" />}
              {isOpen(o.status) && (
                <div className="flex flex-wrap gap-2">
                  {o.status === "countered" && (
                    <Button size="sm" disabled={busy} onClick={() => accept.mutate(o.id)}>
                      {t("app.myOffersCard.acceptFor", { formatEuros: formatEuros(o.counterAmountCents ?? o.amountCents, intl) })}
                    </Button>
                  )}
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => withdraw.mutate(o.id)}>
                    {o.status === "countered" ? t("app.myOffersCard.decline") : t("app.common.withdraw")}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {offers.length > open.length && (
          <Button size="sm" variant="ghost" onClick={() => setShowAll((v) => !v)}>
            {showAll ? t("app.myOffersCard.showOpenOnesOnly") : t("app.myOffersCard.showFinishedOnesToo")}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
