import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** Mit Jugendlichen gibt es den Chat nur bei einem gemeinsamen Auftrag (dieselbe Regel erzwingt die Datenbank). */
export async function canChat(userId: string, otherId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc("minor_contact_allowed", { p_a: userId, p_b: otherId });
  if (error) console.error("[chat-access]", error.message);
  // Im Zweifel Knopf zeigen: Die Datenbank lehnt eine unerlaubte Nachricht trotzdem mit einer klaren Meldung ab.
  return data !== false;
}
