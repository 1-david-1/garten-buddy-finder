// Server-only: Link für ein neues Passwort erzeugen und über unseren eigenen Mailversand schicken.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { addressEmail, addressMessage, addressOf } from "@/lib/address";
import {
  emailTemplate,
  getEmailConfig,
  getSiteUrl,
  sendEmail,
} from "@/lib/server/email.server";

/** false: Es ging keine Mail raus, obwohl eine hätte rausgehen sollen. */
export async function mailPasswordLink(email: string): Promise<boolean> {
  // Zuerst prüfen: Ein neuer Code macht den vorigen Link ungültig.
  if (!getEmailConfig().resendConfigured) return false;

  const { data, error } = await supabaseAdmin.auth.admin.generateLink({
    type: "recovery",
    email,
  });
  if (error) {
    if (error.code === "user_not_found") return true;
    console.error("[password-reset] Link nicht erzeugt:", error.message);
    return false;
  }
  const to = data.user?.email;
  const token = data.properties?.hashed_token;
  if (!to || !token) return false;

  const address = addressOf(data.user.user_metadata);
  const html = emailTemplate({
    heading: "Neues Passwort festlegen",
    bodyLines: [
      "Du hast dein Passwort vergessen? Tippe auf den Knopf und lege ein neues fest.",
      "Der Link gilt nur kurz und nur einmal. Hast du mehrere E-Mails bekommen, funktioniert nur der Link aus der neuesten.",
    ],
    ctaLabel: "Neues Passwort festlegen",
    ctaUrl: `${getSiteUrl()}/passwort-neu?token_hash=${encodeURIComponent(token)}`,
    footer:
      "Du hast das nicht angefordert? Dann musst du nichts tun, dein Passwort bleibt unverändert.",
  });
  const result = await sendEmail({
    to,
    subject: addressMessage("Neues Passwort für GreenMatch", address),
    html: addressEmail(html, address),
  });
  return result.ok;
}
