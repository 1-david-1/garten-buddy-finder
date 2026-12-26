import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { HelperBookingInfo } from "@/lib/booking-slots";

/**
 * Echte Daten für die Buchungsmaske: Verfügbarkeit (bestehende Termine, Urlaub, Jugendschutz) und die
 * buchbaren Angebote mit Preis des Helfers. Es werden nur Zeitspannen übertragen, keine Auftragsdetails.
 */
export const getHelperBookingInfo = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ helperId: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }): Promise<HelperBookingInfo> => {
    // Ohne diese Prüfung bekäme jedes Konto mit einer Kennung den Kalender eines Jugendlichen zu sehen.
    const { data: visible, error } = await context.supabase.rpc("can_view_person", { p_target: data.helperId });
    if (error) throw error;
    if (!visible) {
      return {
        helperId: data.helperId,
        helperName: "Helfer",
        isYouth: false,
        bookable: false,
        reason: "Dieser Helfer ist für dich nicht buchbar.",
        unavailableUntil: null,
        busy: [],
        blocked: [],
        services: [],
      };
    }
    const { loadHelperBookingInfo } = await import("@/lib/server/booking.server");
    return loadHelperBookingInfo(data.helperId, context.userId);
  });
