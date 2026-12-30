/** Womit sich jemand auf diesem Gerät am liebsten anmeldet. Bewusst nicht im Konto: Die Anmeldeseite könnte es sonst nur
 *  anzeigen, indem sie verrät, zu welcher E-Mail-Adresse es ein Konto gibt. */
export const LOGIN_PREFERENCES = ["ask", "email", "password", "google"] as const;
export type LoginPreference = (typeof LOGIN_PREFERENCES)[number];
export type LoginMethod = Exclude<LoginPreference, "ask">;

const KEY = "gm-anmelden-mit";

export function readLoginPreference(): LoginPreference {
  try {
    const v = localStorage.getItem(KEY);
    return LOGIN_PREFERENCES.find((p) => p === v) ?? "ask";
  } catch {
    return "ask";
  }
}

export function writeLoginPreference(value: LoginPreference): void {
  try {
    if (value === "ask") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value);
  } catch {
    // Ohne Speicher fragt die Anmeldeseite jedes Mal.
  }
}
