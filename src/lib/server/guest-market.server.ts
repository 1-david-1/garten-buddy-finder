// Server-only: Marktübersicht für Gäste ohne Konto. Profile und Angebote sind nur für Angemeldete bestimmt (Datenschutzerklärung).
// Deshalb verlässt den Server hier nichts, woran man eine Person erkennt: Jede Zeile wird Feld für Feld neu gebaut. Jugendliche,
// ungeprüfte, gesperrte und eingeschränkte Konten fehlen ganz.
import { onVacation } from "@/lib/vacation";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { berlinDateKey } from "@/lib/berlin-time";
import type { GuestMarket } from "@/lib/guest.functions";
import { fetchTrustFacts } from "@/lib/server/trust.server";
import { trustLevel } from "@/lib/trust";

const LIMIT = 60;
const CACHE_MS = 60_000;
let cache: { at: number; value: GuestMarket } | null = null;

/** Eine Minute zwischengespeichert: Viele Gäste kosten dann nicht mehr als einer. */
export async function guestMarket(now = Date.now()): Promise<GuestMarket> {
  if (cache && now - cache.at < CACHE_MS) return cache.value;
  // Nur das fertige Ergebnis teilen: Bricht die Anfrage eines Gastes ab, würden andere sonst auf dessen Abfrage warten.
  const value = await load();
  cache = { at: now, value };
  return value;
}

export function clearGuestMarketCache(): void {
  cache = null;
}

async function load(): Promise<GuestMarket> {
  const [{ helpers, listings }, jobs] = await Promise.all([loadHelpers(), loadJobs()]);
  return { helpers, listings, jobs };
}

async function loadHelpers(): Promise<Pick<GuestMarket, "helpers" | "listings">> {
  const { data: roles, error: rolesError } = await supabaseAdmin
    .from("user_roles")
    .select("user_id, role")
    .in("role", ["helper_youth", "helper_adult", "helper_pro"]);
  if (rolesError) throw rolesError;
  const youth = new Set((roles ?? []).filter((r) => r.role === "helper_youth").map((r) => r.user_id));
  const pros = new Set((roles ?? []).filter((r) => r.role === "helper_pro").map((r) => r.user_id));
  const adults = [...new Set((roles ?? []).map((r) => r.user_id))].filter((id) => !youth.has(id));
  if (adults.length === 0) return { helpers: [], listings: [] };

  const facts = await fetchTrustFacts(adults);
  const checked = adults.filter((id) => facts.get(id)?.verified);
  if (checked.length === 0) return { helpers: [], listings: [] };

  const [profileRows, listingRows] = await Promise.all([
    supabaseAdmin.from("profiles").select("id, city, available_today, vacation_mode, vacation_return_date").in("id", checked),
    supabaseAdmin
      .from("service_listings")
      .select(
        "helper_id, service_type, listing_type, price_cents, start_price_cents, current_price_cents, auction_end_time, created_at",
      )
      .eq("status", "active")
      .in("helper_id", checked)
      .order("created_at", { ascending: false }),
  ]);
  if (profileRows.error) throw profileRows.error;
  if (listingRows.error) throw listingRows.error;

  const people = new Map((profileRows.data ?? []).filter((p) => !onVacation(p)).map((p) => [p.id, p]));
  const offers = (listingRows.data ?? []).filter((l) => people.has(l.helper_id));
  const level = (id: string) => {
    const f = facts.get(id);
    return f ? trustLevel(f) : null;
  };

  return {
    helpers: [...people.values()].slice(0, LIMIT).map((p, i) => {
      const own = offers.filter((l) => l.helper_id === p.id);
      const prices = own.map((l) => l.price_cents ?? l.start_price_cents ?? 0).filter((c) => c > 0);
      const rating = facts.get(p.id)?.rating ?? null;
      return {
        id: `h${i + 1}`,
        pro: pros.has(p.id),
        city: p.city,
        rating: rating?.average ?? null,
        reviewCount: rating?.count ?? 0,
        availableToday: p.available_today ?? false,
        serviceTypes: [...new Set(own.map((l) => l.service_type))],
        fromPriceCents: prices.length > 0 ? Math.min(...prices) : null,
        trustLevel: level(p.id),
      };
    }),
    listings: offers.slice(0, LIMIT).map((l, i) => ({
      id: `l${i + 1}`,
      pro: pros.has(l.helper_id),
      serviceType: l.service_type,
      listingType: l.listing_type,
      priceCents: l.listing_type === "auction" ? (l.current_price_cents ?? l.start_price_cents) : l.price_cents,
      auctionEndTime: l.auction_end_time,
      city: people.get(l.helper_id)?.city ?? null,
      createdAt: l.created_at,
      trustLevel: level(l.helper_id),
    })),
  };
}

async function loadJobs(): Promise<GuestMarket["jobs"]> {
  const { data, error } = await supabaseAdmin
    .from("gigs")
    .select("customer_id, service_type, budget_cents, district, scheduled_at, duration_minutes, status, created_at")
    .in("status", ["open", "negotiating"])
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (error) throw error;
  const facts = await fetchTrustFacts((data ?? []).map((g) => g.customer_id));
  return (data ?? [])
    .filter((g) => facts.get(g.customer_id)?.verified)
    .map((g, i) => ({
      id: `a${i + 1}`,
      serviceType: g.service_type,
      budgetCents: g.budget_cents,
      district: g.district,
      day: g.scheduled_at ? berlinDateKey(new Date(g.scheduled_at)) : null,
      durationMinutes: g.duration_minutes,
      negotiating: g.status === "negotiating",
      createdAt: g.created_at,
    }));
}
