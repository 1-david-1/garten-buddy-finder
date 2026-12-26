import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { SimpleView } from "@/components/simple/simple-view";
import { QueryErrorCard } from "@/components/query-error-card";
import { useIsEmployer } from "@/hooks/use-is-employer";
import type { SimpleTarget } from "@/lib/simple-view";
import { useI18n } from "@/lib/i18n";

const PAGES = ["buchen", "ausschreiben", "termine", "helfer"] as const;

/** Einfache Ansicht für Auftraggeber: buchen, ausschreiben und verwalten (Link „Zu kompliziert?“ in der Kopfzeile). */
export const Route = createFileRoute("/_authenticated/einfach")({
  validateSearch: (search: Record<string, unknown>): SimpleTarget => {
    const seite = PAGES.find((p) => p === search.seite);
    return {
      ...(seite ? { seite } : {}),
      ...(typeof search.helfer === "string" ? { helfer: search.helfer } : {}),
      ...(search.teil === "nachrichten" ? { teil: "nachrichten" } : {}),
    };
  },
  component: SimplePage,
});

function SimplePage() {
  const { t } = useI18n();
  const target = Route.useSearch();
  const navigate = useNavigate();
  const { isEmployer, isLoading, error } = useIsEmployer();

  if (error) return <QueryErrorCard error={error} />;
  if (isLoading) return <p className="p-8 text-xl">{t("app.simple.oneMomentPlease")}</p>;
  // Vorerst nur für Auftraggeber. Das Dashboard schickt alle anderen an die richtige Stelle.
  if (!isEmployer) return <Navigate to="/dashboard" replace />;

  return (
    <SimpleView
      target={target}
      onNavigate={(search) => void navigate({ to: "/einfach", search })}
    />
  );
}
