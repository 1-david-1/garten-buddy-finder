import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AdminSecondStep } from "@/components/auth/second-step";
import { AdminDashboard } from "@/components/dashboard/admin-dashboard";

export const Route = createFileRoute("/_authenticated/admin")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    if (!context.user) throw redirect({ to: "/auth" });
    const { data, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.user.id);
    if (error) throw error;
    const isAdmin = (data ?? []).some((r) => r.role === "admin");
    if (!isAdmin) throw redirect({ to: "/dashboard" });
    return { hasOtherRole: (data ?? []).some((r) => r.role !== "admin") };
  },
  component: AdminPage,
});

function AdminPage() {
  const { hasOtherRole } = Route.useRouteContext();
  return (
    <AdminSecondStep hasOtherRole={hasOtherRole}>
      <AdminDashboard />
    </AdminSecondStep>
  );
}
