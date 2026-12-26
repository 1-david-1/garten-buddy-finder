import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BUCKETS = ["listing-photos", "verification-docs"];

/**
 * Löscht hochgeladene Dateien eines Kontos (Angebotsfotos, Ausweiskopien). Die Datenbank löscht beim Entfernen eines
 * Kontos nur Tabellenzeilen, die Dateien blieben sonst liegen und Angebotsfotos weiter öffentlich abrufbar.
 * Wirft nie: Die Löschung des Kontos darf daran nicht scheitern.
 */
export async function removeUserFiles(userId: string): Promise<void> {
  for (const name of BUCKETS) {
    try {
      const bucket = supabaseAdmin.storage.from(name);
      const { data: folders, error } = await bucket.list(userId, { limit: 1000 });
      if (error) throw error;
      const lists = await Promise.all(
        (folders ?? []).map(async (f) => {
          // Dateien haben eine id, Ordner nicht
          if (f.id) return [`${userId}/${f.name}`];
          const { data: files, error: listError } = await bucket.list(`${userId}/${f.name}`, { limit: 1000 });
          if (listError) throw listError;
          return (files ?? []).map((file) => `${userId}/${f.name}/${file.name}`);
        }),
      );
      const paths = lists.flat();
      if (paths.length === 0) continue;
      const { error: removeError } = await bucket.remove(paths);
      if (removeError) throw removeError;
    } catch (e) {
      console.error(`[Konto löschen] Dateien in ${name} für ${userId} nicht entfernt:`, e);
    }
  }
}
