import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Wer ist angemeldet? Der Server bestätigt die Anmeldung. Antwortet er gerade nicht (kurz kein Netz, Störung), gilt die
 * Anmeldung auf dem Gerät weiter, statt jemanden ohne Grund zur Anmeldeseite zu schicken. Rechte entstehen dadurch keine:
 * Jede Serverfunktion prüft die Anmeldung selbst.
 */
export async function loadUser(
  auth: Pick<SupabaseClient["auth"], "getUser" | "getSession">,
): Promise<User | null> {
  const { data, error } = await auth.getUser();
  if (data.user) return data.user;
  if (error?.name !== "AuthRetryableFetchError") return null;
  const { data: stored } = await auth.getSession();
  return stored.session?.user ?? null;
}
