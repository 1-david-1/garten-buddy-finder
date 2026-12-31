import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Wer ist angemeldet? Der Server bestätigt die Anmeldung. Antwortet er gerade nicht (kurz kein Netz, Störung), gilt die
 * Anmeldung auf dem Gerät weiter, statt jemanden ohne Grund zur Anmeldeseite zu schicken. Rechte entstehen dadurch keine:
 * Jede Serverfunktion prüft die Anmeldung selbst. Dasselbe gilt bei zu vielen Anfragen (429).
 * Lehnt der Server die Anmeldung ab (Konto gelöscht, Sitzung beendet), wird sie auch auf dem Gerät entfernt. Sonst hält die
 * Anmeldeseite die Person weiter für angemeldet und schickt sie sofort zurück.
 */
export async function loadUser(
  auth: Pick<SupabaseClient["auth"], "getUser" | "getSession" | "signOut">,
): Promise<User | null> {
  const { data, error } = await auth.getUser();
  if (data.user) return data.user;
  const status = error?.status ?? 0;
  if (status === 401 || status === 403 || status === 404) {
    await auth.signOut({ scope: "local" }).catch(() => undefined);
    return null;
  }
  if (error?.name !== "AuthRetryableFetchError" && status !== 429 && status < 500) return null;
  const { data: stored } = await auth.getSession();
  return stored.session?.user ?? null;
}
