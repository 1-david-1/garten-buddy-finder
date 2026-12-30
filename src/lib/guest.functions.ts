import { createServerFn } from "@tanstack/react-start";
import type { TrustLevel } from "@/lib/trust";

/** Was Gäste von echten Einträgen sehen: nie Namen, Texte, Fotos, Postleitzahlen oder Nutzer-IDs, nie Jugendliche. */
export interface GuestMarket {
  helpers: {
    id: string;
    pro: boolean;
    city: string | null;
    rating: number | null;
    reviewCount: number;
    availableToday: boolean;
    serviceTypes: string[];
    fromPriceCents: number | null;
    trustLevel: TrustLevel | null;
  }[];
  listings: {
    id: string;
    pro: boolean;
    serviceType: string;
    listingType: "fixed_price" | "auction" | "negotiable";
    priceCents: number | null;
    auctionEndTime: string | null;
    city: string | null;
    createdAt: string;
    trustLevel: TrustLevel | null;
  }[];
  jobs: {
    id: string;
    serviceType: string;
    budgetCents: number;
    district: string | null;
    /** Nur der Tag, ohne Uhrzeit */
    day: string | null;
    durationMinutes: number;
    negotiating: boolean;
    createdAt: string;
  }[];
}

/** Ohne Anmeldung aufrufbar: Marktübersicht zum Umsehen. */
export const getGuestMarket = createServerFn({ method: "GET" }).handler(async (): Promise<GuestMarket> => {
  const { getPublicSettings } = await import("@/lib/server/app-status.server");
  if ((await getPublicSettings()).maintenanceMode) {
    throw new Error("GreenMatch wird gerade gewartet. Bitte versuche es in Kürze noch einmal.");
  }
  const { enforceIpRateLimit } = await import("@/lib/server/rate-limit.server");
  await enforceIpRateLimit("guest_market", 60, 600);
  const { guestMarket } = await import("@/lib/server/guest-market.server");
  return guestMarket();
});
