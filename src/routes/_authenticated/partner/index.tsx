import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, CalendarClock, ChevronRight, Users, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { getMyPartners } from "@/lib/partners.functions";
import { formatBerlinDateTime } from "@/lib/berlin-time";
import { formatEuros } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/partner/")({
  component: PartnersPage,
});

function PartnersPage() {
  const { t, tm, intl } = useI18n();
  const { navItems } = useAppNavItems();
  const getFn = useServerFn(getMyPartners);
  const query = useQuery({ queryKey: ["my-partners"], queryFn: () => getFn(), staleTime: 30_000 });

  const relation = query.data?.relation;
  const isHelperView = relation === "customers";
  const title = isHelperView ? t("app.partner.customers") : t("app.partner.myHelpers");
  const partners = query.data?.partners ?? [];

  return (
    <DashboardShell title={title} navItems={navItems} activeKey="partners">
      <div className="mx-auto max-w-3xl space-y-4">
        <div>
          <h1 className="font-brand text-3xl">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isHelperView
              ? t("app.partner.allCustomersYouHaveJobs")
              : t("app.partner.allHelpersWhoWorkOr")}
          </p>
        </div>

        {query.isLoading && (
          <div className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}

        {query.isLoadingError && (
          <p className="text-sm text-destructive">
            {tm((query.error as Error)?.message) ?? t("app.partner.theOverviewCouldntBeLoaded")}
          </p>
        )}

        {query.isSuccess && partners.length === 0 && (
          <Card className="border-border bg-card">
            <CardContent className="space-y-3 py-8 text-center">
              <Users className="mx-auto size-8 text-muted-foreground" />
              <p className="font-medium">
                {isHelperView ? t("app.partner.noCustomersYet") : t("app.partner.noHelpersYet")}
              </p>
              <p className="text-sm text-muted-foreground">
                {isHelperView
                  ? t("app.partner.asSoonAsYouveAccepted")
                  : t("app.partner.asSoonAsYouveChosen")}
              </p>
              <Button asChild size="sm">
                <Link to={isHelperView ? "/marketplace" : "/create-gig"}>
                  {isHelperView ? t("app.common.findJobs") : t("app.common.postAJob")}
                </Link>
              </Button>
            </CardContent>
          </Card>
        )}

        <div className="space-y-3">
          {partners.map((p) => (
            <Link key={p.id} to="/partner/$partnerId" params={{ partnerId: p.id }} className="block">
              <Card className="border-border bg-card transition hover:border-primary/40">
                <CardContent className="flex items-center gap-3 py-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold">{p.name}</span>
                      {p.verified && <BadgeCheck className="size-4 text-primary" aria-label={t("app.common.verified")} />}
                      {p.city && <span className="text-xs text-muted-foreground">{p.city}</span>}
                      {p.needsActionCount > 0 && (
                        <Badge variant="outline" className="border-warning-line bg-warning-soft text-warning">
                          {isHelperView
                            ? p.needsActionCount === 1
                              ? t("app.partner.1RequestWaiting")
                              : t("app.partner.requestsWaiting", { count: p.needsActionCount })
                            : p.needsActionCount === 1
                              ? t("app.partner.1PaymentToConfirm")
                              : t("app.partner.paymentsToConfirm", { count: p.needsActionCount })}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>{t("app.partner.active", { activeCount: p.activeCount })}</span>
                      <span>{t("app.partner.completed", { completedCount: p.completedCount })}</span>
                      {p.nextAppointment && (
                        <span className="flex items-center gap-1">
                          <CalendarClock className="size-3" />
                          {t("app.partner.nextAppointment", { nextAppointment: formatBerlinDateTime(p.nextAppointment, intl) })}
                        </span>
                      )}
                      {p.awaitingPaymentCents > 0 && (
                        <span className="flex items-center gap-1">
                          <Wallet className="size-3" />
                          {t("app.partner.paymentOpen", { awaitingPaymentCents: formatEuros(p.awaitingPaymentCents, intl) })}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </DashboardShell>
  );
}
