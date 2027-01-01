import { Fragment } from "react";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { GuestApp } from "@/components/guest/guest-app";
import { LoadingGate, LoadingScreen } from "@/components/loading-screen";
import { MaintenanceGate } from "@/components/maintenance-gate";
import { TermsGate } from "@/components/terms-gate";
import { AppTourProvider } from "@/components/tour/app-tour";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { bootStep } from "@/lib/boot";
import { loadUser } from "@/lib/current-user";
import { guardianReturnPath } from "@/lib/guardian-return-path";
import { simpleTargetFor, simpleViewOf } from "@/lib/simple-choice";
import { forgetGuest, guestMayOpen, readGuest, type GuestRole } from "@/lib/guest";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }): Promise<{ user: User | null; guest: GuestRole | null }> => {
    bootStep("access");
    const user = await loadUser(supabase.auth);
    if (!user) {
      // Umsehen ohne Konto (/ansehen): nur freigegebene Seiten, und dort nur mit dem Datenzugang für Gäste. Rechte entstehen
      // dadurch keine, die Serverfunktionen verlangen weiter eine Anmeldung.
      const visit = readGuest();
      if (visit && guestMayOpen(location.href, visit.role)) return { user: null, guest: visit.role };
      // Links aus den Eltern-Mails: nach der Anmeldung geht es zur angefragten Freigabe weiter.
      throw redirect({ to: "/auth", search: { next: guardianReturnPath(location.href) } });
    }
    forgetGuest();
    // Wer die einfache Ansicht benutzt, landet nach der Anmeldung und über Links aus E-Mails dort.
    const role = simpleViewOf(user.id);
    const simple = role && simpleTargetFor(role, location.pathname, location.search);
    if (simple) throw redirect({ to: "/einfach", search: simple, replace: true });
    return { user, guest: null };
  },
  // Der Server schickt den Ladebildschirm schon mit, er steht also vor dem Laden der App.
  pendingComponent: LoadingScreen,
  pendingMs: 250,
  pendingMinMs: 0,
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { guest, user } = Route.useRouteContext();
  if (guest) {
    return (
      <MaintenanceGate>
        <GuestApp role={guest}>
          <LoadingGate>
            <Outlet />
          </LoadingGate>
        </GuestApp>
      </MaintenanceGate>
    );
  }
  return (
    <LoadingGate>
      <MaintenanceGate>
        <TermsGate>
          <AppTourProvider>
            {/* Wechselt in einem anderen Tab die Person, entsteht die Seite neu. Eingaben der vorigen bleiben nicht stehen. */}
            <Fragment key={user?.id}>
              <Outlet />
            </Fragment>
          </AppTourProvider>
        </TermsGate>
      </MaintenanceGate>
    </LoadingGate>
  );
}
