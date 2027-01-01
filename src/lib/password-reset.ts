import { isCheckError } from "@/lib/turnstile";

/**
 * „Passwort vergessen“ im Browser: erst unser eigener Mailversand, nur bei dessen Ausfall der von Supabase. Dessen eingebauter
 * Versand schafft nur wenige Mails pro Stunde, für alle Nutzer zusammen.
 */
export async function requestPasswordReset(
  own: () => Promise<{ sent: boolean }>,
  supabaseMail: () => Promise<void>,
): Promise<void> {
  try {
    if ((await own()).sent) return;
  } catch (e) {
    // Unsere eigene Grenze und die Sicherheitsprüfung gelten. Alles andere ist ein Ausfall, dann hilft der Ersatzweg.
    if (/^Zu viele/.test((e as Error)?.message ?? "") || isCheckError(e)) throw e;
  }
  await supabaseMail();
}
