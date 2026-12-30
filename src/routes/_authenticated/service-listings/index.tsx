import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Search, MapPin } from "lucide-react";
import { useGuest } from "@/components/guest/guest-context";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MyOffersCard } from "@/components/my-offers-card";
import { ServiceTile } from "@/components/service-icon";
import { ServiceListingCard } from "@/components/service-listing-card";
import { getServiceListings } from "@/lib/service-listings.functions";
import { getMyProfile } from "@/lib/profile.functions";
import { SERVICE_TYPES } from "@/lib/service-types";
import { QueryErrorCard } from "@/components/query-error-card";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/service-listings/")({
  component: ServiceListingsPage,
});

const LISTING_TYPE_FILTERS = [
  { value: "all", label: "app.common.all" },
  { value: "fixed_price", label: "app.common.fixedPrice" },
  { value: "auction", label: "app.common.auction" },
  { value: "negotiable", label: "app.common.negotiable" },
] as const;

function ServiceListingsPage() {
  const { t, tm } = useI18n();
  const { navItems } = useAppNavItems();
  const guest = useGuest();
  const [search, setSearch] = useState("");
  const [serviceType, setServiceType] = useState<string>("all");
  const [listingType, setListingType] =
    useState<(typeof LISTING_TYPE_FILTERS)[number]["value"]>("all");
  const [nearPostalCode, setNearPostalCode] = useState("");
  const [sortByProximity, setSortByProximity] = useState(false);

  const getListingsFn = useServerFn(getServiceListings);
  const getMyProfileFn = useServerFn(getMyProfile);

  const myProfileQuery = useQuery({
    queryKey: ["my-profile"],
    queryFn: () => getMyProfileFn(),
  });

  const ownPostalCode = myProfileQuery.data?.profile?.postal_code ?? "";

  const listingsQuery = useQuery({
    queryKey: [
      "service-listings",
      search,
      serviceType,
      listingType,
      sortByProximity ? nearPostalCode || ownPostalCode : null,
    ],
    queryFn: () =>
      getListingsFn({
        data: {
          search: search || undefined,
          serviceType: serviceType === "all" ? undefined : serviceType,
          listingType: listingType === "all" ? undefined : listingType,
          nearPostalCode: sortByProximity
            ? nearPostalCode || ownPostalCode || undefined
            : undefined,
        },
      }),
  });

  const listings = listingsQuery.data ?? [];

  return (
    <DashboardShell
      title={t("app.serviceListings.helperListings")}
      navItems={navItems}
      activeKey="service-listings"
    >
      <div className="mb-6">
        <h1 className="font-brand text-3xl">{t("app.serviceListings.helperListings")}</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {t("app.serviceListings.fixedServicesWithAPrice")}
        </p>
      </div>

      <MyOffersCard />

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            aria-label={t("app.serviceListings.searchListings")}
            placeholder={t("app.serviceListings.searchListings")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={serviceType} onValueChange={setServiceType}>
          <SelectTrigger aria-label={t("app.common.typeOfWork2")} className="sm:w-56">
            <SelectValue placeholder={t("app.common.typeOfWork2")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("app.serviceListings.allTypesOfWork")}</SelectItem>
            {SERVICE_TYPES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {tm(s.label)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-6">
        {LISTING_TYPE_FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={listingType === f.value}
            onClick={() => setListingType(f.value)}
            className={`min-h-10 pointer-coarse:min-h-11 rounded-full border px-3.5 text-sm ${
              listingType === f.value
                ? "border-primary bg-secondary font-medium text-foreground"
                : "border-border text-muted-foreground bg-card hover:border-primary"
            }`}
          >
            {t(f.label)}
          </button>
        ))}

        <button
          type="button"
          aria-pressed={sortByProximity}
          // Gäste haben keine Postleitzahl hinterlegt und bekommen auch keine zu sehen
          onClick={() => (guest ? guest.ask("nearby") : setSortByProximity((v) => !v))}
          className={`flex items-center gap-1.5 min-h-10 pointer-coarse:min-h-11 rounded-full border px-3.5 text-sm ${
            sortByProximity
              ? "border-primary bg-secondary font-medium text-foreground"
              : "border-border text-muted-foreground bg-card hover:border-primary"
          }`}
        >
          <MapPin className="size-3" />
          {t("app.serviceListings.nearMeFirst")}
        </button>
        {sortByProximity && (
          <Input
            aria-label={t("app.serviceListings.postcode")}
            placeholder={ownPostalCode || t("app.serviceListings.postcode")}
            value={nearPostalCode}
            onChange={(e) => setNearPostalCode(e.target.value)}
            className="h-10 w-28"
            maxLength={5}
          />
        )}
      </div>

      {sortByProximity && (
        <p className="text-xs text-muted-foreground -mt-4 mb-4">
          {t("app.serviceListings.sortedBySimilarPostalCode")}
        </p>
      )}

      {listingsQuery.isLoadingError ? (
        <QueryErrorCard error={listingsQuery.error} />
      ) : listingsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>
      ) : listings.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <ServiceTile type="gartendesign" className="size-20" />
          <h3 className="font-semibold">{t("app.serviceListings.noListingsFound")}</h3>
          <p className="text-sm text-muted-foreground max-w-sm">
            {t("app.serviceListings.tryADifferentSearchOr")}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((listing) => (
            <ServiceListingCard
              key={listing.id}
              listing={listing}
              nearPostalCode={
                sortByProximity ? nearPostalCode || ownPostalCode : undefined
              }
            />
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
