import type { ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getAppStatus } from "@/lib/app-status.functions";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

/** Wartungsmodus aus dem Admin-Bereich: Nur Admins kommen weiter. Der Server lehnt Anfragen zusätzlich ab. */
export function MaintenanceGate({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const statusFn = useServerFn(getAppStatus);
  const status = useQuery({ queryKey: ["app-status"], queryFn: () => statusFn(), staleTime: 60_000, refetchInterval: 60_000 });
  const maintenance = status.data?.maintenanceMode === true;
  const admin = useQuery({
    queryKey: ["is-admin", user?.id],
    enabled: maintenance && !!user,
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", user!.id).eq("role", "admin");
      return (data ?? []).length > 0;
    },
  });

  if (!maintenance || admin.data) return <>{children}</>;
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <div className="max-w-md space-y-4 text-center">
        <h1 className="font-brand text-3xl">{t("app.maintenanceGate.shortBreak")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("app.maintenanceGate.wereWorkingOnGreenmatchRight")}
        </p>
        <p className="text-sm">
          {t("app.maintenanceGate.inDanger")}{" "}<strong>{t("app.common.emergencyNumber112")}</strong>.
        </p>
        <div className="flex justify-center gap-2">
          <Button onClick={() => status.refetch()} disabled={status.isFetching}>
            {t("app.maintenanceGate.checkAgain")}
          </Button>
          {user && (
            <Button variant="outline" onClick={() => signOut()}>
              {t("app.common.signOut")}
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
