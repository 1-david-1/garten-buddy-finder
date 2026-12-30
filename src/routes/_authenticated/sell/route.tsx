import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getMyRoles } from "@/lib/roles.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { QueryErrorCard } from "@/components/query-error-card";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/sell")({
  component: SellLayout,
});

function SellLayout() {
  const { t } = useI18n();
  const getRoles = useServerFn(getMyRoles);
  const { data, isLoading, isLoadingError: isError, error } = useQuery({
    queryKey: ["my-roles"],
    queryFn: () => getRoles(),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <QueryErrorCard error={error} />
      </div>
    );
  }

  const isHelper = (data?.roles ?? []).some((r) => r.startsWith("helper_"));

  if (!isHelper) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <Card className="border-border bg-card">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <h3 className="font-semibold">{t("app.sellRoute.forHelpersOnly")}</h3>
            <p className="text-sm text-muted-foreground">
              {t("app.sellRoute.onlyHelperAccountsCanHave")}
            </p>
            <Button asChild className="mt-2">
              <Link to="/dashboard">{t("app.sellRoute.toTheOverview")}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <Outlet />;
}
