import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { SECOND_STEP_LEVEL } from "@/lib/second-step";

/**
 * Server-Middleware für alle Admin-Server-Functions.
 * Baut auf requireSupabaseAuth auf (liefert supabase-Client + userId) und
 * bricht mit "Forbidden" ab, falls der aufrufende Nutzer keine admin-Rolle hat
 * oder ohne den zweiten Anmeldeschritt (Code aus der Authenticator-App) angemeldet ist.
 *
 * Die Admin-Functions lesen mit dem Service-Schlüssel, für den RLS nicht gilt. Der zweite Schritt muss deshalb hier geprüft
 * werden. Die Stufe stammt aus dem Token, das requireSupabaseAuth bereits geprüft hat.
 *
 * Für Zugriffe an der App vorbei gilt dieselbe Regel in der Datenbank: private.has_role().
 */
export const requireAdminAuth = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { supabase, userId, claims } = context;

    if (claims?.aal !== SECOND_STEP_LEVEL) throw new Error("Forbidden: second sign-in step required");

    const { data: isAdmin, error } = await supabase.rpc("has_role", {
      _user_id: userId,
      _role: "admin",
    });
    if (error) throw error;
    if (!isAdmin) throw new Error("Forbidden: admin role required");

    return next();
  });
