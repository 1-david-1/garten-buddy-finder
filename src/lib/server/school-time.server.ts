// Server-only: Fällt ein Termin in die mögliche Schulzeit dieses Kindes? (Regeln: src/lib/school-hours.ts)
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { formatBerlinTime } from "@/lib/berlin-time";
import { inPossibleSchoolTime } from "@/lib/school-hours";

/**
 * Frage an die Eltern, z. B. "Hat Ihr Kind an diesem Tag vor 15:00 Uhr Schulschluss?", oder null, wenn keine nötig ist.
 * Bewusst die Tatsache und nicht "Erlauben Sie das?": Während des Unterrichts ist Arbeit auch mit Zustimmung verboten.
 */
export async function schoolQuestion(childId: string, scheduledAt: string | null): Promise<string | null> {
  if (!scheduledAt) return null;
  const { data, error } = await supabaseAdmin.from("profile_private").select("birthdate").eq("id", childId).maybeSingle();
  if (error) throw error;
  const start = new Date(scheduledAt);
  if (!inPossibleSchoolTime(start, data?.birthdate)) return null;
  return `Hat Ihr Kind an diesem Tag vor ${formatBerlinTime(start)} Uhr Schulschluss? Geben Sie den Termin nur frei, wenn dann kein Unterricht mehr ist.`;
}
