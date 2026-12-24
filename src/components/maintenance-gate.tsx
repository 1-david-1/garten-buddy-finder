import type { ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getAppStatus } from "@/lib/app-status.functions";
import { useAuth } from "@/lib/auth";

/** Wartungsmodus aus dem Admin-Bereich: Nur Admins kommen weiter. Der Server lehnt Anfragen zusätzlich ab. */
export function MaintenanceGate({ children }: { children: ReactNode }) {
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
        <h1 className="font-brand text-3xl">Kurze Pause</h1>
        <p className="text-sm text-muted-foreground">
          Wir arbeiten gerade an GreenMatch. Deine Aufträge und Nachrichten sind sicher gespeichert. Bitte schau in Kürze
          wieder vorbei.
        </p>
        <p className="text-sm">
          Bei Gefahr: <strong>Notruf 112</strong>.
        </p>
        <div className="flex justify-center gap-2">
          <Button onClick={() => status.refetch()} disabled={status.isFetching}>
            Erneut prüfen
          </Button>
          <Button variant="outline" onClick={() => signOut()}>
            Abmelden
          </Button>
        </div>
      </div>
    </main>
  );
}
