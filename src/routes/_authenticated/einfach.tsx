import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { SimpleGuardianView } from "@/components/simple/guardian-view";
import { SimpleHelperView } from "@/components/simple/helper-view";
import { SimpleView, type SimpleViewProps } from "@/components/simple/simple-view";
import { QueryErrorCard } from "@/components/query-error-card";
import { useSimpleRole } from "@/hooks/use-simple-role";
import { rememberSimpleView } from "@/lib/simple-choice";
import { SIMPLE_PAGES, type SimpleTarget } from "@/lib/simple-view";
import { useI18n } from "@/lib/i18n";

/** Einfache Ansicht für Auftraggeber, Helfer und Eltern (Link „Zu kompliziert?“ in der Kopfzeile). */
export const Route = createFileRoute("/_authenticated/einfach")({
  validateSearch: (search: Record<string, unknown>): SimpleTarget => {
    const seite = SIMPLE_PAGES.find((p) => p === search.seite);
    return {
      ...(seite ? { seite } : {}),
      ...(typeof search.helfer === "string" ? { helfer: search.helfer } : {}),
      ...(search.teil === "nachrichten" ? { teil: "nachrichten" } : {}),
      ...(typeof search.person === "string" ? { person: search.person } : {}),
      ...(typeof search.anfrage === "string" ? { anfrage: search.anfrage } : {}),
      ...(search.melden === true ? { melden: true } : {}),
    };
  },
  component: SimplePage,
});

function SimplePage() {
  const { t } = useI18n();
  const target = Route.useSearch();
  const navigate = useNavigate();
  const { role, known, isYouth, error } = useSimpleRole();
  const userId = Route.useRouteContext().user?.id;

  useEffect(() => {
    if (!known) return;
    rememberSimpleView(userId, role);
    // Für reine Admin-Konten gibt es keine einfache Ansicht. Erst vergessen, dann gehen: Sonst schickt die gemerkte Wahl
    // sofort wieder hierher.
    if (!role) void navigate({ to: "/dashboard", replace: true });
  }, [known, role, userId, navigate]);

  if (error) return <QueryErrorCard error={error} />;
  if (!role) return <p className="p-8 text-xl">{t("app.simple.oneMomentPlease")}</p>;

  const props: SimpleViewProps = {
    target,
    // Die einfache Ansicht scrollt selbst: Der Router spränge sonst nach jedem Wechsel nach oben, auch weg vom Formular.
    onNavigate: (search) => void navigate({ to: "/einfach", search, resetScroll: false }),
    onLeave: () => {
      rememberSimpleView(userId, null);
      void navigate({ to: role === "guardian" ? "/eltern" : "/dashboard" });
    },
  };
  if (role === "guardian") return <SimpleGuardianView {...props} />;
  if (role === "helper") return <SimpleHelperView {...props} isYouth={isYouth} />;
  return <SimpleView {...props} />;
}
