import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { SimpleView } from "@/components/simple/simple-view";
import { QueryErrorCard } from "@/components/query-error-card";
import { useIsEmployer } from "@/hooks/use-is-employer";

/** Einfache Ansicht für Auftraggeber: alles zu einem Helfer auf einer Seite (Link „Zu kompliziert?“ in der Kopfzeile). */
export const Route = createFileRoute("/_authenticated/einfach")({
  validateSearch: (search: Record<string, unknown>): { helfer?: string } =>
    typeof search.helfer === "string" ? { helfer: search.helfer } : {},
  component: SimplePage,
});

function SimplePage() {
  const { helfer } = Route.useSearch();
  const navigate = useNavigate();
  const { isEmployer, isLoading, error } = useIsEmployer();

  if (error) return <QueryErrorCard error={error} />;
  if (isLoading) return <p className="p-8 text-xl">Einen Moment bitte …</p>;
  // Vorerst nur für Auftraggeber. Das Dashboard schickt alle anderen an die richtige Stelle.
  if (!isEmployer) return <Navigate to="/dashboard" replace />;

  return (
    <SimpleView
      helperId={helfer}
      onSelect={(id) =>
        void navigate({ to: "/einfach", search: id ? { helfer: id } : {} })
      }
    />
  );
}
