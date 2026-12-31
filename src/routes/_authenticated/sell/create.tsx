import { useState } from "react";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import {
  ServiceListingForm,
  EMPTY_LISTING_INPUT,
} from "@/components/service-listing-form";
import {
  createServiceListing,
  validateListingInput,
} from "@/lib/service-listings.functions";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/sell/create")({
  component: CreateListingPage,
});

function CreateListingPage() {
  const { t, tm } = useI18n();
  const { navItems } = useAppNavItems();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [value, setValue] = useState(EMPTY_LISTING_INPUT);
  // Vorab generierte ID, damit Fotos schon vor dem Speichern in den
  // richtigen Storage-Ordner hochgeladen werden können.
  const [draftId] = useState(() => crypto.randomUUID());

  const createFn = useServerFn(createServiceListing);

  const createMutation = useMutation({
    mutationFn: (publish: boolean) =>
      createFn({ data: { ...value, publish, id: draftId } }),
    onSuccess: (listing) => {
      if (listing.awaitingGuardian) {
        toast.info(t("app.common.yourParentsHaveToAgree"), { description: tm(listing.awaitingGuardian), duration: 10000 });
      } else {
        toast.success(listing.status === "active" ? t("app.sellCreate.listingPublished") : t("app.sellCreate.draftSaved"));
      }
      navigate({ to: "/sell" });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const draftError = validateListingInput(value);

  return (
    <DashboardShell title={t("app.common.newListing")} navItems={navItems} activeKey="sell">
      <div className="mb-6">
        <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
          <Link to="/sell">
            <ChevronLeft className="size-4 mr-1" />
            {t("app.common.backToMyListings")}
          </Link>
        </Button>
        <h1 className="font-brand text-3xl">{t("app.sellCreate.createANewListing")}</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {t("app.sellCreate.describeYourServiceAndDecide")}
        </p>
      </div>

      <ServiceListingForm
        value={value}
        onChange={(patch) => setValue((v) => ({ ...v, ...patch }))}
        helperId={user?.id ?? ""}
        listingId={draftId}
      />

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button
          onClick={() => createMutation.mutate(true)}
          disabled={createMutation.isPending || !!draftError}
        >
          {createMutation.isPending
            ? t("app.sellCreate.publishing")
            : t("app.common.publish")}
        </Button>
        <Button
          variant="outline"
          onClick={() => createMutation.mutate(false)}
          disabled={
            createMutation.isPending ||
            !value.title.trim() ||
            !value.serviceType
          }
        >
          {t("app.sellCreate.saveAsDraft")}
        </Button>
        {draftError && (
          <p className="w-full text-sm text-muted-foreground sm:w-auto">{tm(draftError)}</p>
        )}
      </div>
    </DashboardShell>
  );
}
