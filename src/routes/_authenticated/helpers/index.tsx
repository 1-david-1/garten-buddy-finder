import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CustomerDashboard } from "@/components/dashboard/customer-dashboard";
import { QueryErrorCard } from "@/components/query-error-card";
import { useIsEmployer } from "@/hooks/use-is-employer";

export const Route = createFileRoute("/_authenticated/helpers/")({
  component: FindHelpersPage,
});

/** Eigene Seite für die Helfersuche. Nur für Auftraggeber, alle anderen landen auf ihrer Übersicht. */
function FindHelpersPage() {
  const navigate = useNavigate();
  const { isEmployer, isLoading, error } = useIsEmployer();
  const leave = !isLoading && !error && !isEmployer;

  useEffect(() => {
    if (leave) navigate({ to: "/dashboard", replace: true });
  }, [leave, navigate]);

  if (error) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <QueryErrorCard error={error} />
      </div>
    );
  }
  return isEmployer ? <CustomerDashboard view="helpers" /> : null;
}
