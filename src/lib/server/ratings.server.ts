import { supabaseAdmin } from "@/integrations/supabase/client.server";

export interface HelperRating {
  average: number;
  count: number;
}

/**
 * Bewertungsschnitt je Helfer: nur Bewertungen von Kunden, und immer über alle.
 * Läuft mit dem Service-Zugang, weil einzelne Bewertungen für den Aufrufer ausgeblendet sein können (z. B. nach einer
 * Blockierung). Der Schnitt wäre sonst für jeden ein anderer.
 */
export async function fetchHelperRatings(helperIds: string[]): Promise<Map<string, HelperRating>> {
  const sums = new Map<string, { sum: number; count: number }>();
  const ids = [...new Set(helperIds)];
  // Die Datenbank liefert höchstens 1000 Zeilen pro Abfrage, daher seitenweise.
  const PAGE = 1000;
  for (let i = 0; i < ids.length; i += 100) {
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabaseAdmin
        .from("reviews")
        .select("id, helper_id, rating")
        .eq("direction", "customer_to_helper")
        .in("helper_id", ids.slice(i, i + 100))
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) throw error;
      for (const r of data ?? []) {
        const s = sums.get(r.helper_id) ?? { sum: 0, count: 0 };
        sums.set(r.helper_id, { sum: s.sum + r.rating, count: s.count + 1 });
      }
      if ((data ?? []).length < PAGE) break;
    }
  }
  return new Map([...sums].map(([id, s]) => [id, { average: s.sum / s.count, count: s.count }]));
}
