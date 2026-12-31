// Server-only: Zahlen hinter dem Vertrauens-Schild (Regeln: lib/trust.ts). Läuft mit dem Service-Zugang, weil fremde
// Aufträge für den Aufrufer ausgeblendet sind. Nach außen darf deshalb nur das Schild, nie die Zahlen anderer Leute.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { fetchHelperRatings } from "@/lib/server/ratings.server";
import {
  CANCEL_WINDOW_DAYS,
  NO_SHOW_REASON,
  trustLevel,
  type TrustFacts,
  type TrustLevel,
} from "@/lib/trust";

const PAGE = 1000;
const CHUNK = 100;
const SAFETY_PREFIX = "Sicherheitsabbruch"; // so beginnt der Grund bei abortGigForSafety

type GigRow = {
  id: string;
  assigned_helper_id: string | null;
  customer_id: string;
  cancelled_by: string | null;
  cancellation_reason: string | null;
  cancelled_at: string | null;
  scheduled_at: string | null;
};
const COLUMNS =
  "id, assigned_helper_id, customer_id, cancelled_by, cancellation_reason, cancelled_at, scheduled_at";

/** Die Datenbank liefert höchstens 1000 Zeilen pro Abfrage: weiterlesen hinter der letzten ID. */
async function allPages(
  load: (
    after: string | null,
  ) => PromiseLike<{ data: GigRow[] | null; error: unknown }>,
): Promise<GigRow[]> {
  const rows: GigRow[] = [];
  for (;;) {
    const { data, error } = await load(rows.at(-1)?.id ?? null);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
  }
}

export async function fetchTrustFacts(
  helperIds: string[],
): Promise<Map<string, TrustFacts>> {
  const ids = [...new Set(helperIds)];
  const facts = new Map<string, TrustFacts>();
  if (ids.length === 0) return facts;
  const ratings = await fetchHelperRatings(ids);
  const since = new Date(
    Date.now() - CANCEL_WINDOW_DAYS * 86_400_000,
  ).toISOString();

  for (let i = 0; i < ids.length; i += CHUNK) {
    const part = ids.slice(i, i + CHUNK);
    const [profiles, restricted, completed, cancelled, missed, withdrawn] =
      await Promise.all([
        supabaseAdmin
          .from("profiles")
          .select("id, verified_at, reverification_required_at, suspended_at")
          .in("id", part),
        supabaseAdmin
          .from("account_restrictions")
          .select("user_id")
          .is("lifted_at", null)
          .in("user_id", part),
        allPages((after) => {
          const q = supabaseAdmin
            .from("gigs")
            .select(COLUMNS)
            .eq("status", "completed")
            .in("assigned_helper_id", part);
          return (after ? q.gt("id", after) : q).order("id").limit(PAGE);
        }),
        allPages((after) => {
          const q = supabaseAdmin
            .from("gigs")
            .select(COLUMNS)
            .eq("status", "cancelled")
            .gte("cancelled_at", since)
            .in("cancelled_by", part);
          return (after ? q.gt("id", after) : q).order("id").limit(PAGE);
        }),
        allPages((after) => {
          const q = supabaseAdmin
            .from("gigs")
            .select(COLUMNS)
            .eq("status", "cancelled")
            .eq("cancellation_reason", NO_SHOW_REASON)
            .gte("cancelled_at", since)
            .in("assigned_helper_id", part);
          return (after ? q.gt("id", after) : q).order("id").limit(PAGE);
        }),
        // Aufträge aus einem Gebot werden nach der Absage wieder offen und stehen deshalb hier (Tabelle gig_withdrawals).
        supabaseAdmin.from("gig_withdrawals").select("helper_id").gte("created_at", since).in("helper_id", part),
      ]);
    if (profiles.error) throw profiles.error;
    if (restricted.error) throw restricted.error;
    if (withdrawn.error) throw withdrawn.error;

    const blocked = new Set((restricted.data ?? []).map((r) => r.user_id));
    for (const p of profiles.data ?? []) {
      const done = completed.filter((g) => g.assigned_helper_id === p.id);
      facts.set(p.id, {
        verified:
          !!p.verified_at &&
          !p.reverification_required_at &&
          !p.suspended_at &&
          !blocked.has(p.id),
        completed: done.length,
        customers: new Set(done.map((g) => g.customer_id)).size,
        cancelled: cancelled.filter(
          (g) =>
            g.cancelled_by === p.id &&
            g.assigned_helper_id === p.id &&
            !g.cancellation_reason?.startsWith(SAFETY_PREFIX),
        ).length + (withdrawn.data ?? []).filter((x) => x.helper_id === p.id).length,
        // Den Grund schickt das Gerät des Auftraggebers. Vor dem Termin kann aber niemand gefehlt haben.
        noShows: new Set(
          missed
            .filter(
              (g) =>
                g.assigned_helper_id === p.id &&
                g.cancelled_by === g.customer_id &&
                !!g.scheduled_at &&
                !!g.cancelled_at &&
                new Date(g.scheduled_at) <= new Date(g.cancelled_at),
            )
            .map((g) => g.customer_id),
        ).size,
        rating: ratings.get(p.id) ?? null,
      });
    }
  }
  return facts;
}

/**
 * Nur die Schilder, für fremde Augen. Reine Zusatzinfo: Schlägt das fehl, bleiben Helferliste, Angebote und Gebote
 * trotzdem nutzbar, dann eben ohne Schild.
 */
export async function fetchTrustLevels(
  helperIds: string[],
): Promise<Map<string, TrustLevel | null>> {
  try {
    const facts = await fetchTrustFacts(helperIds);
    return new Map([...facts].map(([id, f]) => [id, trustLevel(f)]));
  } catch (e) {
    console.error("[trust]", (e as Error).message);
    return new Map();
  }
}
