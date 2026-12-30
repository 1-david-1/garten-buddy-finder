import type { User } from "@supabase/supabase-js";

/**
 * Zweiter Anmeldeschritt für Admins (Code aus der Authenticator-App). Supabase vermerkt ihn als "aal2" in der Anmeldung.
 * Hier geht es nur um die Anzeige. Durchgesetzt wird er in admin-middleware.ts und in private.has_role() in der Datenbank.
 */
export const SECOND_STEP_LEVEL = "aal2";

export function secondStepDone(
  accessToken: string | null | undefined,
): boolean {
  try {
    const payload = accessToken!
      .split(".")[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    return JSON.parse(atob(payload)).aal === SECOND_STEP_LEVEL;
  } catch {
    return false;
  }
}

/** Hat das Konto ein bestätigtes Gerät? Dann verlangt Supabase den Code auch für ein neues Passwort. */
export function hasSecondFactor(user: User | null): boolean {
  return (user?.factors ?? []).some((f) => f.status === "verified");
}
