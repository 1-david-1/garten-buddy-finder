import { supabaseAdmin } from "@/integrations/supabase/client.server";

export interface PublicSettings {
  registrationEnabled: boolean;
  maintenanceMode: boolean;
  maxGigBudgetCents: number;
}

const OPEN: PublicSettings = { registrationEnabled: true, maintenanceMode: false, maxGigBudgetCents: 500_000 };
const CACHE_MS = 30_000;
let cache: { at: number; value: PublicSettings } | null = null;

/** Schalter aus dem Admin-Bereich. 30 Sekunden zwischengespeichert, damit nicht jeder Klick eine Abfrage mehr kostet. */
export async function getPublicSettings(now = Date.now()): Promise<PublicSettings> {
  if (cache && now - cache.at < CACHE_MS) return cache.value;
  const { data, error } = await supabaseAdmin.rpc("get_public_settings");
  if (error || !data) {
    // Einstellungen nicht lesbar: weiterarbeiten wie zuletzt bekannt. Registrierung und Höchstbetrag prüft die Datenbank ohnehin.
    console.error("[app-status]", error?.message);
    return cache?.value ?? OPEN;
  }
  cache = { at: now, value: { ...OPEN, ...(data as Partial<PublicSettings>) } };
  return cache.value;
}

/** Nach einer Änderung im Admin-Bereich sofort neu lesen (gilt für diese Server-Instanz). */
export function clearSettingsCache(): void {
  cache = null;
}

export async function isAdminUser(userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "admin" });
  return data === true;
}
