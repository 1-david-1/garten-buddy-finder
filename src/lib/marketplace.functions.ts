import { onVacation } from "@/lib/vacation";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { TrustLevel } from "@/lib/trust";

export interface MarketplaceHelper {
  id: string;
  displayName: string;
  city: string | null;
  postalCode: string | null;
  bio: string | null;
  role: "helper_youth" | "helper_adult" | "helper_pro";
  businessName: string | null;
  rating: number | null;
  reviewCount: number;
  availableToday: boolean;
  /** Leistungsarten (service_type) der aktiven Angebote des Helfers, z. B. "heckenschnitt". */
  serviceTypes: string[];
  /** Niedrigster Preis seiner aktiven Angebote in Cent; null, wenn keine Preise hinterlegt sind. */
  fromPriceCents: number | null;
  /** Vertrauens-Schild (lib/trust.ts), null = keins */
  trustLevel: TrustLevel | null;
}

/**
 * Lädt alle Nutzer mit einer Helfer-Rolle aus der Datenbank, damit
 * Arbeitgeber jeden registrierten Helfer sehen können (nicht nur eine
 * fest einprogrammierte Beispiel-Liste). Bewertungen werden aus der
 * reviews-Tabelle aggregiert.
 *
 * Helfer im Urlaubsmodus werden ausgeblendet - sie haben explizit
 * angegeben, aktuell nicht verfügbar zu sein. "Heute verfügbar" wird
 * zusätzlich mit ausgeliefert, damit die Kundenliste das auch zeigen
 * und danach filtern kann (vorher wurde beides serverseitig gar nicht
 * erst mitgeschickt).
 */
export const getAvailableHelpers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;

    const { allRows, inChunks, rowsOf } = await import("@/lib/chunks");
    const roles = await allRows((from, to) =>
      supabase
        .from("user_roles")
        .select("user_id, role")
        .in("role", ["helper_youth", "helper_adult", "helper_pro"])
        .order("user_id")
        .order("role")
        .range(from, to),
    );

    const helperIds = [...new Set(roles.map((r) => r.user_id))];
    if (helperIds.length === 0) return { helpers: [] as MarketplaceHelper[] };

    const roleByUserId = new Map(roles.map((r) => [r.user_id, r.role]));

    const listed = await inChunks(helperIds, (ids) =>
      rowsOf(
        supabase
          .from("profiles")
          .select("id, display_name, city, bio, business_name, available_today, vacation_mode, vacation_return_date")
          .in("id", ids),
      ),
    );
    const visible = listed.filter((p) => !onVacation(p));

    const { fetchHelperRatings } = await import("@/lib/server/ratings.server");
    const ratingsByHelper = await fetchHelperRatings(helperIds);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const internalRows = await inChunks(visible.map((p) => p.id), (ids) =>
      rowsOf(supabaseAdmin.from("profiles").select("id, postal_code, suspended_at").in("id", ids)),
    );
    const internalById = new Map(internalRows.map((p) => [p.id, p]));
    // Gesperrte Helfer gehören nicht in die Suche.
    const profiles = visible.filter((p) => internalById.get(p.id)?.suspended_at === null);
    // PLZ für die Umkreissuche: nur von Erwachsenen. Bei Jugendlichen bleibt es bei der Stadt.
    const postalById = new Map(
      profiles
        .filter((p) => roleByUserId.get(p.id) !== "helper_youth")
        .map((p) => [p.id, internalById.get(p.id)?.postal_code ?? null]),
    );

    // Angebote der Helfer: damit Kunden nach Leistung filtern und einen "ab"-Preis sehen können.
    // Reine Zusatzinfo - schlägt das fehl, bleibt die Helferliste trotzdem nutzbar.
    const listings = await inChunks(helperIds, (ids) =>
      allRows((from, to) =>
        supabase
          .from("service_listings")
          .select("helper_id, service_type, price_cents, start_price_cents")
          .eq("status", "active")
          .in("helper_id", ids)
          .order("id")
          .range(from, to),
      ),
    ).catch((e: unknown) => {
      console.error("[marketplace] service_listings:", e);
      return [];
    });

    const typesByHelper = new Map<string, Set<string>>();
    const fromPriceByHelper = new Map<string, number>();
    for (const l of listings) {
      const types = typesByHelper.get(l.helper_id) ?? new Set<string>();
      types.add(l.service_type);
      typesByHelper.set(l.helper_id, types);
      const price = l.price_cents ?? l.start_price_cents;
      if (typeof price === "number" && price > 0) {
        const current = fromPriceByHelper.get(l.helper_id);
        if (current === undefined || price < current) fromPriceByHelper.set(l.helper_id, price);
      }
    }

    const { fetchTrustLevels } = await import("@/lib/server/trust.server");
    const trust = await fetchTrustLevels(profiles.map((p) => p.id));

    const helpers: MarketplaceHelper[] = profiles.map((p) => {
      const rating = ratingsByHelper.get(p.id);
      return {
        id: p.id,
        displayName: p.display_name || "Unbenannter Helfer",
        city: p.city,
        postalCode: postalById.get(p.id) ?? null,
        bio: p.bio,
        role: (roleByUserId.get(p.id) as MarketplaceHelper["role"]) ?? "helper_adult",
        businessName: p.business_name,
        rating: rating?.average ?? null,
        reviewCount: rating?.count ?? 0,
        availableToday: p.available_today ?? false,
        serviceTypes: [...(typesByHelper.get(p.id) ?? [])],
        fromPriceCents: fromPriceByHelper.get(p.id) ?? null,
        trustLevel: trust.get(p.id) ?? null,
      };
    });

    return { helpers };
  });
