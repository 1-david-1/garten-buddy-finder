import { createServerFn } from "@tanstack/react-start";

/** Ohne Anmeldung aufrufbar: Ist die Registrierung offen, läuft gerade eine Wartung? */
export const getAppStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { getPublicSettings } = await import("@/lib/server/app-status.server");
  return getPublicSettings();
});
