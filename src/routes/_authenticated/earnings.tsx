import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { getHelperDashboard } from "@/lib/helper-dashboard.functions";
import { useI18n } from "@/lib/i18n";
import { EarningsWidget, HelperStats } from "@/components/dashboard/helper-widgets";

export const Route = createFileRoute("/_authenticated/earnings")({
  component: EarningsPage,
});

function EarningsPage() {
  const { t, tm, locale } = useI18n();
  const getFn = useServerFn(getHelperDashboard);
  const q = useQuery({
    queryKey: ["helper-dashboard"],
    queryFn: () => getFn(),
  });

  const { navItems } = useAppNavItems();

  const intlLocale = locale === "de" ? "de-DE" : "en-GB";
  return (
    <DashboardShell
      title={t("dashboard.nav.earnings")}
      navItems={navItems}
      activeKey="earnings"
    >
      <h1 className="font-brand text-3xl">{t("dashboard.nav.earnings")}</h1>

      {q.isLoading ? (
        <p className="mt-6 text-sm text-muted-foreground">
          {t("common.loading")}
        </p>
      ) : q.isLoadingError ? (
        <p className="mt-6 text-sm text-destructive">
          {tm((q.error as Error)?.message) ?? t("dashboard.helper.error.body")}
        </p>
      ) : (
        <div className="mt-6 space-y-5">
          <EarningsWidget
            chart={q.data!.chart}
            months={q.data!.earningsMonths}
            stats={q.data!.stats}
            locale={intlLocale}
          />
          <HelperStats stats={q.data!.stats} locale={intlLocale} />
        </div>
      )}
    </DashboardShell>
  );
}
