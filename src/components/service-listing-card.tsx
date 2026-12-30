import { Link } from "@tanstack/react-router";
import { BadgeCheck, Clock } from "lucide-react";
import { ServicePicture } from "@/components/service-icon";
import { TrustBadge } from "@/components/trust-badge";
import type { ServiceListing } from "@/lib/service-listings.functions";
import { postalCodeProximity } from "@/lib/service-listings.functions";
import { formatEuros } from "@/lib/utils";
import { SERVICE_TYPES } from "@/lib/service-types";
import { useI18n } from "@/lib/i18n";

const LISTING_TYPE_LABELS: Record<ServiceListing["listingType"], string> = {
  fixed_price: "app.common.fixedPrice",
  auction: "app.common.auction",
  negotiable: "app.common.negotiable",
};

function serviceTypeLabel(value: string) {
  return SERVICE_TYPES.find((s) => s.value === value)?.label ?? value;
}

function auctionTimeRemaining(endTime: string | null, t: ReturnType<typeof useI18n>["t"]) {
  if (!endTime) return null;
  const diffMs = new Date(endTime).getTime() - Date.now();
  if (diffMs <= 0) return t("app.serviceListingCard.ended");
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1)
    return t("app.serviceListingCard.minLeft", { x: Math.max(1, Math.floor(diffMs / (1000 * 60))) });
  if (hours < 24) return t("app.serviceListingCard.hrsLeft", { hours });
  return t("app.serviceListingCard.daysLeft", { x: Math.floor(hours / 24) });
}

export function ServiceListingCard({
  listing,
  nearPostalCode,
}: {
  listing: ServiceListing;
  /** Wenn gesetzt, wird bei guter PLZ-Übereinstimmung ein Nähe-Hinweis gezeigt. */
  nearPostalCode?: string;
}) {
  const { t, tm, intl } = useI18n();
  const proximity = nearPostalCode
    ? postalCodeProximity(listing.postalCode, nearPostalCode)
    : 0;
  const priceLabel =
    listing.listingType === "auction"
      ? formatEuros(listing.currentPriceCents ?? listing.startPriceCents ?? 0, intl)
      : formatEuros(listing.priceCents ?? 0, intl);

  return (
    <Link
      to="/service-listings/$id"
      params={{ id: listing.id }}
      className="flex h-full overflow-hidden sm:flex-col rounded-xl border border-border bg-card transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {listing.photos.length > 0 ? (
        <img src={listing.photos[0]} alt={listing.title} loading="lazy" className="w-28 shrink-0 object-cover sm:aspect-[16/9] sm:w-full" />
      ) : (
        <ServicePicture type={listing.serviceType} className="w-24 shrink-0 sm:aspect-[16/9] sm:w-full" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-4 sm:gap-2">
        <h3 className="line-clamp-2 font-semibold leading-snug">{listing.title}</h3>
        <p className="text-sm text-muted-foreground">
          {tm(serviceTypeLabel(listing.serviceType))}
          {listing.location ? t("app.serviceListingCard.in", { location: listing.location }) : ""}
          {proximity >= 2 && <span className="text-primary">{t("app.serviceListingCard.nearYou")}</span>}
        </p>
        {listing.description && <p className="line-clamp-2 text-sm text-muted-foreground">{listing.description}</p>}

        <div className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-2">
          <span className="font-brand text-2xl tabular-nums">{priceLabel}</span>
          <span className="text-sm text-muted-foreground">
            {listing.listingType === "auction" ? t("app.serviceListingCard.currentBid") : t(LISTING_TYPE_LABELS[listing.listingType])}
          </span>
        </div>
        {listing.listingType === "auction" && listing.auctionEndTime && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="size-4" aria-hidden />
            {t("app.serviceListingCard.auction", { auctionEndTime: auctionTimeRemaining(listing.auctionEndTime, t) })}
          </p>
        )}
        {listing.helperName && (
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-2 border-t border-border pt-3 text-sm">
            <span className="min-w-0 truncate">
              {listing.helperName} ({listing.helperIsBusiness ? t("app.serviceListingCard.business") : t("app.serviceListingCard.private")})
            </span>
            {listing.helperVerifiedAt && (
              <span className="inline-flex shrink-0 items-center gap-1 text-primary">
                <BadgeCheck className="size-4" aria-hidden />
                {t("app.serviceListingCard.verified")}
              </span>
            )}
            {/* Die ganze Karte ist schon ein Link, die Erklärung gibt es auf der nächsten Seite */}
            <TrustBadge level={listing.helperTrust} explain={false} />
          </p>
        )}
      </div>
    </Link>
  );
}
