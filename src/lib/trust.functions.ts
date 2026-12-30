import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { trustLevel } from "@/lib/trust";

/** Das eigene Schild mit den Zahlen dahinter. Bewusst ohne Eingabe: Zahlen anderer Helfer gibt es nicht. */
export const getMyTrust = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { fetchTrustFacts } = await import("@/lib/server/trust.server");
    const facts = (await fetchTrustFacts([context.userId])).get(context.userId);
    return facts ? { facts, level: trustLevel(facts) } : null;
  });
