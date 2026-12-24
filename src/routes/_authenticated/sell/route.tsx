import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getMyRoles } from "@/lib/roles.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { QueryErrorCard } from "@/components/query-error-card";

export const Route = createFileRoute("/_authenticated/sell")({
  component: SellLayout,
});

function SellLayout() {
  const getRoles = useServerFn(getMyRoles);
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["my-roles"],
    queryFn: () => getRoles(),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <p className="text-sm text-muted-foreground">Lädt…</p>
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
        <Card className="border-glass-border bg-glass backdrop-blur">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <h3 className="font-semibold">Nur für Helfer</h3>
            <p className="text-sm text-muted-foreground">
              Eigene Angebote gibt es nur im Helfer-Konto. Möchtest du auch helfen,
              lege dafür bitte ein zweites Konto mit einer anderen E-Mail-Adresse an.
            </p>
            <Button asChild className="mt-2">
              <Link to="/dashboard">Zur Übersicht</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <Outlet />;
}
