import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { GuestApp } from "@/components/guest/guest-app";
import { MaintenanceGate } from "@/components/maintenance-gate";
import { TermsGate } from "@/components/terms-gate";
import { AppTourProvider } from "@/components/tour/app-tour";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { guardianReturnPath } from "@/lib/guardian-return-path";
import { forgetGuest, guestMayOpen, readGuest, type GuestRole } from "@/lib/guest";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }): Promise<{ user: User | null; guest: GuestRole | null }> => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      // Umsehen ohne Konto (/ansehen): nur freigegebene Seiten, und dort nur mit dem Datenzugang für Gäste. Rechte entstehen
      // dadurch keine, die Serverfunktionen verlangen weiter eine Anmeldung.
      const visit = readGuest();
      if (visit && guestMayOpen(location.href, visit.role)) return { user: null, guest: visit.role };
      // Links aus den Eltern-Mails: nach der Anmeldung geht es zur angefragten Freigabe weiter.
      throw redirect({ to: "/auth", search: { next: guardianReturnPath(location.href) } });
    }
    forgetGuest();
    return { user: data.user, guest: null };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { guest } = Route.useRouteContext();
  if (guest) {
    return (
      <MaintenanceGate>
        <GuestApp role={guest}>
          <Outlet />
        </GuestApp>
      </MaintenanceGate>
    );
  }
  return (
    <MaintenanceGate>
      <TermsGate>
        <AppTourProvider>
          <Outlet />
        </AppTourProvider>
      </TermsGate>
    </MaintenanceGate>
  );
}
