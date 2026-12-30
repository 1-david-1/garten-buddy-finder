import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  BadgeCheck,
  MapPin,
  MessageSquare,
  Star,
  ImageOff,
} from "lucide-react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { QueryErrorCard } from "@/components/query-error-card";
import { SafetyActions } from "@/components/safety-actions";
import { TrustBadge } from "@/components/trust-badge";
import { useAuth } from "@/lib/auth";
import { getHelperProfile } from "@/lib/profile.functions";
import { startConversation } from "@/lib/messaging.functions";
import { formatEuros } from "@/lib/utils";
import { SERVICE_TYPES } from "@/lib/service-types";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/helpers/$helperId")({
  component: HelperProfilePage,
});

function serviceTypeLabel(value: string) {
  return SERVICE_TYPES.find((s) => s.value === value)?.label ?? value;
}

const ROLE_LABELS: Record<string, string> = {
  helper_youth: "app.helperProfile.teenHelper",
  helper_adult: "app.helperProfile.neighborhoodHelper",
  helper_pro: "app.helperProfile.professionalGardener",
};

function StarRating({ value }: { value: number }) {
  const { t, intl } = useI18n();
  return (
    <div
      role="img"
      aria-label={t("app.common.of5Stars", { x: value.toLocaleString(intl, { maximumFractionDigits: 1 }) })}
      className="flex shrink-0 items-center gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`size-3.5 ${n <= Math.round(value) ? "fill-primary text-primary" : "text-muted-foreground/30"}`}
        />
      ))}
    </div>
  );
}

function HelperProfilePage() {
  const { t, tm, intl } = useI18n();
  const { navItems } = useAppNavItems();
  const { helperId } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [showAllReviews, setShowAllReviews] = useState(false);

  const getProfileFn = useServerFn(getHelperProfile);
  const profileQuery = useQuery({
    queryKey: ["helper-profile", helperId],
    queryFn: () => getProfileFn({ data: { helperId } }),
  });

  const startConversationFn = useServerFn(startConversation);
  const messageMutation = useMutation({
    mutationFn: () => startConversationFn({ data: { otherUserId: helperId } }),
    onSuccess: (result) => {
      navigate({
        to: "/messages/$conversationId",
        params: { conversationId: result.conversationId },
      });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  if (profileQuery.isLoading) {
    return (
      <DashboardShell
        title={t("app.helperProfile.helperProfile")}
        navItems={navItems}
        activeKey="find-helpers"
      >
        <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>
      </DashboardShell>
    );
  }

  if (profileQuery.isLoadingError) {
    return (
      <DashboardShell
        title={t("app.helperProfile.helperProfile")}
        navItems={navItems}
        activeKey="find-helpers"
      >
        <QueryErrorCard error={profileQuery.error} />
      </DashboardShell>
    );
  }

  const data = profileQuery.data;
  if (!data?.profile) {
    return (
      <DashboardShell
        title={t("app.helperProfile.helperProfile")}
        navItems={navItems}
        activeKey="find-helpers"
      >
        <p className="text-sm text-muted-foreground">
          {t("app.helperProfile.thisProfileDoesntExist")}
        </p>
      </DashboardShell>
    );
  }

  const { profile, roles, reviews, avgRating, reviewCount, trustLevel, activeListings, canMessage } =
    data;
  const isOwnProfile = user?.id === helperId;
  const visibleReviews = showAllReviews ? reviews : reviews.slice(0, 3);

  return (
    <DashboardShell
      title={profile.display_name || t("app.helperProfile.helperProfile")}
      navItems={navItems}
      activeKey="find-helpers"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Card className="border-border bg-card">
            <CardContent className="pt-[var(--card-pad)] space-y-3">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="min-w-0 break-words font-brand text-3xl">
                      {profile.display_name}
                    </h1>
                    {profile.verified_at && (
                      <Badge
                        variant="outline"
                        className="border-primary/40 text-primary flex items-center gap-1"
                      >
                        <BadgeCheck className="size-3.5" />
                        {t("app.common.verified")}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-sm text-muted-foreground">
                    {roles.map((r) => (
                      <span key={r}>{t(ROLE_LABELS[r] ?? r)}</span>
                    ))}
                    {profile.city && (
                      <span className="flex items-center gap-1">
                        <MapPin className="size-3.5" />
                        {profile.city}
                      </span>
                    )}
                  </div>
                  {trustLevel && (
                    <div className="mt-4">
                      <TrustBadge level={trustLevel} size="lg" />
                    </div>
                  )}
                </div>
                {avgRating !== null && (
                  <div className="text-right">
                    <div className="flex items-center gap-1.5 justify-end">
                      <StarRating value={avgRating} />
                      <span className="text-sm font-semibold">
                        {avgRating.toLocaleString(intl, { maximumFractionDigits: 1 })}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t(reviewCount === 1 ? "app.helperProfile.oneReview" : "app.helperProfile.reviews", { reviewCount })}
                    </p>
                  </div>
                )}
              </div>

              {profile.business_name && (
                <p className="text-sm text-muted-foreground">
                  {profile.business_name}
                </p>
              )}
              {profile.bio && (
                <p className="text-sm text-muted-foreground whitespace-pre-line pt-2 border-t border-border">
                  {profile.bio}
                </p>
              )}
            </CardContent>
          </Card>

          {activeListings.length > 0 && (
            <Card className="border-border bg-card">
              <CardContent className="pt-[var(--card-pad)]">
                <h3 className="font-semibold mb-3">{t("app.helperProfile.activeListings")}</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {activeListings.map((listing) => (
                    <Link
                      key={listing.id}
                      to="/service-listings/$id"
                      params={{ id: listing.id }}
                      className="flex gap-3 rounded-xl border border-border bg-muted/50 p-3 transition hover:border-primary/40"
                    >
                      <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-muted/30">
                        {listing.photos?.[0] ? (
                          <img
                            src={listing.photos[0]}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-muted-foreground/40">
                            <ImageOff className="size-5" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {listing.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {tm(serviceTypeLabel(listing.service_type))}
                        </p>
                        <p className="text-sm font-semibold text-primary mt-0.5">
                          {formatEuros(
                            listing.price_cents ??
                              listing.current_price_cents ??
                              listing.start_price_cents, intl,
                          )}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="border-border bg-card">
            <CardContent className="pt-[var(--card-pad)]">
              <h3 className="font-semibold mb-3">{t("app.common.reviews")}</h3>
              {reviews.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("app.helperProfile.noReviewsYet")}
                </p>
              ) : (
                <div className="space-y-3">
                  {visibleReviews.map((review, i) => (
                    <div
                      key={i}
                      className="border-b border-border pb-3 last:border-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">
                          {review.profiles?.display_name ?? t("app.common.customer")}
                        </span>
                        <StarRating value={review.rating} />
                      </div>
                      {review.comment && (
                        <p className="text-sm text-muted-foreground mt-1">
                          {review.comment}
                        </p>
                      )}
                    </div>
                  ))}
                  {reviews.length > 3 && !showAllReviews && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowAllReviews(true)}
                    >
                      {t("app.helperProfile.showAllReviews", { count: reviews.length })}
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div>
          <Card className="border-border bg-card lg:sticky lg:top-20">
            <CardContent className="pt-[var(--card-pad)] space-y-4">
              {!isOwnProfile && !canMessage && (
                <p className="text-xs text-muted-foreground">
                  {t("app.helperProfile.toProtectTeensTheChat")}
                </p>
              )}
              {!isOwnProfile && canMessage && (
                <Button
                  className="w-full"
                  onClick={() => messageMutation.mutate()}
                  disabled={messageMutation.isPending}
                >
                  <MessageSquare className="size-4 mr-2" />
                  {t("app.common.writeAMessage")}
                </Button>
              )}
              {!isOwnProfile && (
                <div className="border-t border-border pt-3 first:border-t-0 first:pt-0">
                  <p className="mb-2 text-xs text-muted-foreground">{t("app.common.safety")}</p>
                  <SafetyActions userId={helperId} userName={profile.display_name || t("app.common.helper")} />
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
