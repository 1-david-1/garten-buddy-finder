import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { MaintenanceGate } from "@/components/maintenance-gate";
import { TermsGate } from "@/components/terms-gate";
import { AppTourProvider } from "@/components/tour/app-tour";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: () => (
    <MaintenanceGate>
      <TermsGate>
        <AppTourProvider>
          <Outlet />
        </AppTourProvider>
      </TermsGate>
    </MaintenanceGate>
  ),
});
