import { useEffect, useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { Button } from "@/components/ui/button";
import {
  ServiceListingForm,
  EMPTY_LISTING_INPUT,
} from "@/components/service-listing-form";
import {
  getServiceListingById,
  updateServiceListing,
  type ServiceListingInput,
} from "@/lib/service-listings.functions";
import { QueryErrorCard } from "@/components/query-error-card";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/sell/edit/$id")({
  component: EditListingPage,
});

function EditListingPage() {
  const { t, tm } = useI18n();
  const { navItems } = useAppNavItems();
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [value, setValue] = useState<ServiceListingInput>(EMPTY_LISTING_INPUT);
  const [loaded, setLoaded] = useState(false);
  const queryClient = useQueryClient();

  const getListingFn = useServerFn(getServiceListingById);
  const updateFn = useServerFn(updateServiceListing);

  const listingQuery = useQuery({
    queryKey: ["service-listing", id],
    queryFn: () => getListingFn({ data: id }),
  });

  useEffect(() => {
    // Erst mit frischen Daten füllen: Ein alter Stand aus dem Zwischenspeicher würde beim Speichern neuere Änderungen überschreiben.
    if (listingQuery.data && !listingQuery.isFetching && !listingQuery.error && !loaded) {
      const l = listingQuery.data;
      setValue({
        title: l.title,
        description: l.description ?? "",
        serviceType: l.serviceType,
        listingType: l.listingType,
        priceCents: l.priceCents,
        startPriceCents: l.startPriceCents,
        reservePriceCents: l.reservePriceCents,
        buyNowPriceCents: l.buyNowPriceCents,
        auctionEndTime: l.auctionEndTime,
        minBidIncrementCents: l.minBidIncrementCents,
        location: l.location ?? "",
        postalCode: l.postalCode ?? "",
        photos: l.photos,
      });
      setLoaded(true);
    }
  }, [listingQuery.data, listingQuery.isFetching, listingQuery.error, loaded]);

  const updateMutation = useMutation({
    mutationFn: () => updateFn({ data: { id, data: value } }),
    onSuccess: () => {
      for (const queryKey of [["service-listing", id], ["my-service-listings"], ["service-listings"]])
        void queryClient.invalidateQueries({ queryKey });
      toast.success(t("app.sellEdit.listingUpdated"));
      navigate({ to: "/sell" });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  if (!loaded && (listingQuery.isFetching || listingQuery.isPending || (listingQuery.data && !listingQuery.error))) {
    return (
      <DashboardShell
        title={t("app.sellEdit.editListing")}
        navItems={navItems}
        activeKey="sell"
      >
        <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>
      </DashboardShell>
    );
  }

  if (!loaded && listingQuery.error) {
    return (
      <DashboardShell
        title={t("app.sellEdit.editListing")}
        navItems={navItems}
        activeKey="sell"
      >
        <QueryErrorCard error={listingQuery.error} />
      </DashboardShell>
    );
  }

  if (!listingQuery.data) {
    return (
      <DashboardShell
        title={t("app.sellEdit.editListing")}
        navItems={navItems}
        activeKey="sell"
      >
        <p className="text-sm text-muted-foreground">{t("app.sellEdit.listingNotFound")}</p>
      </DashboardShell>
    );
  }

  const isSold = listingQuery.data.status === "sold";

  return (
    <DashboardShell
      title={t("app.sellEdit.editListing")}
      navItems={navItems}
      activeKey="sell"
    >
      <div className="mb-6">
        <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
          <Link to="/sell">
            <ChevronLeft className="size-4 mr-1" />
            {t("app.common.backToMyListings")}
          </Link>
        </Button>
        <h1 className="font-brand text-3xl">{t("app.sellEdit.editListing")}</h1>
      </div>

      {isSold ? (
        <p className="text-sm text-muted-foreground">
          {t("app.sellEdit.thisListingHasAlreadyBeen")}
        </p>
      ) : (
        <>
          <ServiceListingForm
            value={value}
            onChange={(patch) => setValue((v) => ({ ...v, ...patch }))}
            helperId={listingQuery.data.helperId}
            listingId={id}
            typeLocked
          />
          <div className="mt-6">
            <Button
              onClick={() => updateMutation.mutate()}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending
                ? t("app.common.saving2")
                : t("app.sellEdit.saveChanges")}
            </Button>
          </div>
        </>
      )}
    </DashboardShell>
  );
}
