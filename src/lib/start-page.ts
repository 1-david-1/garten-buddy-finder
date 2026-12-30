import type { User } from "@supabase/supabase-js";

/**
 * Seite nach der Anmeldung. Steht am Konto in Supabase (app_metadata.start_page = "admin"), das nur dort geändert werden kann,
 * nicht von der Person selbst. Rechte entstehen dadurch keine: /admin prüft Rolle und zweiten Anmeldeschritt wie immer.
 */
export function startPage(user: User | null): "/admin" | "/dashboard" {
  return user?.app_metadata?.start_page === "admin" ? "/admin" : "/dashboard";
}
