/**
 * Datenzugang für Gäste. Die Seiten der App fragen wie immer über React Query, nur antwortet hier dieser Client: mit der
 * öffentlichen, namenlosen Marktübersicht oder mit "noch nichts da". Geschützte Serverfunktionen ruft er nie auf, und jede
 * Aktion (Mutation) öffnet das Fenster zum Registrieren, statt etwas abzuschicken.
 */
import {
  QueryClient,
  type DefaultedQueryObserverOptions,
  type MutationOptions,
  type QueryKey,
} from "@tanstack/react-query";
import { berlinDayFrom } from "@/lib/berlin-time";
import type { GuestRole } from "@/lib/guest";
import { getGuestMarket, type GuestMarket } from "@/lib/guest.functions";
import type * as Blocks from "@/lib/helper-blocks.functions";
import type * as Dashboard from "@/lib/helper-dashboard.functions";
import type * as Gigs from "@/lib/gigs.functions";
import type * as Reminders from "@/lib/job-reminders.functions";
import type { MarketplaceHelper } from "@/lib/marketplace.functions";
import type * as Messaging from "@/lib/messaging.functions";
import type * as Negotiations from "@/lib/negotiations.functions";
import type * as Partners from "@/lib/partners.functions";
import type * as Reschedule from "@/lib/reschedule.functions";
import type { ServiceListing } from "@/lib/service-listings.functions";
import { monthlyEarnings } from "@/lib/helper-dashboard-data";

type Answer<F extends (...args: never[]) => unknown> = Awaited<ReturnType<F>>;
type Text = (key: string) => string;

export interface GuestTexts {
  t: Text;
  /** Name der Leistung in der gewählten Sprache */
  service: (type: string) => string;
}

export const GUEST_ERROR = "guest_needs_account";

function emptyDashboard(now: Date): Answer<typeof Dashboard.getHelperDashboard> {
  const days = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  return {
    profile: { displayName: "", availableToday: false, vacationMode: false, vacationReturnDate: null, birthdate: null },
    stats: {
      earningsLast7Cents: 0,
      earningsPrev7Cents: 0,
      pendingPayoutCents: 0,
      earningsTrendPct: null,
      completionRate: null,
      completedCount: 0,
      finishedCount: 0,
      avgRating: null,
      ratingCount: 0,
    },
    chart: Array.from({ length: 7 }, (_, i) => ({
      label: days[berlinDayFrom(now, i - 6).isoWeekday % 7],
      euros: 0,
    })),
    earningsMonths: monthlyEarnings([], now, 6),
    recentGigs: [],
    agenda: [],
    pendingBookings: [],
  };
}

const kind = (pro: boolean, t: Text) => t(pro ? "guest.kind.pro" : "guest.kind.adult");

export function asHelpers(m: GuestMarket, { t }: GuestTexts): { helpers: MarketplaceHelper[] } {
  return {
    helpers: m.helpers.map(({ pro, ...h }) => ({
      ...h,
      displayName: kind(pro, t),
      postalCode: null,
      bio: null,
      role: pro ? "helper_pro" : "helper_adult",
      businessName: null,
    })),
  };
}

export function asListings(m: GuestMarket, key: QueryKey, { t, service }: GuestTexts): ServiceListing[] {
  const [, search, serviceType, listingType] = key as [string, string?, string?, string?];
  const needle = (search ?? "").trim().toLowerCase();
  return m.listings
    .filter((l) => !serviceType || serviceType === "all" || l.serviceType === serviceType)
    .filter((l) => !listingType || listingType === "all" || l.listingType === listingType)
    .map((l) => ({
      id: l.id,
      helperId: "",
      title: service(l.serviceType),
      description: null,
      serviceType: l.serviceType,
      listingType: l.listingType,
      priceCents: l.priceCents,
      startPriceCents: l.priceCents,
      currentPriceCents: l.priceCents,
      reservePriceCents: null,
      buyNowPriceCents: null,
      auctionEndTime: l.auctionEndTime,
      minBidIncrementCents: null,
      status: "active" as const,
      location: l.city,
      postalCode: null,
      photos: [],
      createdAt: l.createdAt,
      updatedAt: l.createdAt,
      helperName: kind(l.pro, t),
      helperVerifiedAt: l.createdAt,
      helperIsBusiness: l.pro,
      helperTrust: l.trustLevel,
    }))
    .filter((l) => l.title.toLowerCase().includes(needle));
}

export function asJobs(m: GuestMarket, { service }: GuestTexts): Answer<typeof Gigs.getAvailableGigs> {
  return {
    gigs: m.jobs.map((j) => ({
      id: j.id,
      customer_id: "",
      title: service(j.serviceType),
      description: null,
      service_type: j.serviceType,
      budget_cents: j.budgetCents,
      district: j.district,
      // Mittags, damit der Tag in jeder Zeitzone derselbe bleibt
      scheduled_at: j.day ? `${j.day}T12:00:00Z` : null,
      duration_minutes: j.durationMinutes,
      status: j.negotiating ? ("negotiating" as const) : ("open" as const),
      exclusive_until: null,
      assigned_helper_id: null,
      allowed_age_groups: [],
      source_listing_id: null,
      created_at: j.createdAt,
      updated_at: j.createdAt,
      profiles: null,
    })),
  };
}

/** Eine Antwort je Abfrage der offenen Seiten. Fehlt eine, zeigt die Seite einen Fehler, statt heimlich den Server zu fragen. */
export function guestAnswers(
  role: GuestRole,
  texts: GuestTexts,
  market: () => Promise<GuestMarket>,
): Record<string, (key: QueryKey) => unknown> {
  const roles = [role === "helper" ? "helper_adult" : "customer"];
  return {
    "my-roles": () => ({ roles, profile: null }),
    "my-profile": () => ({ profile: null, roles, email: undefined }),
    "my-partners": (): Answer<typeof Partners.getMyPartners> => ({
      relation: role === "helper" ? "customers" : "helpers",
      partners: [],
    }),
    "my-gigs": (): Answer<typeof Gigs.getMyGigs> => ({ gigs: [] }),
    "my-favorites": () => ({ favorites: [] }),
    "my-offers": () => [],
    "my-bids": (): Answer<typeof Negotiations.getMyBids> => ({ negotiations: [] }),
    "my-service-listings": () => [],
    "received-offers": () => [],
    "helper-gigs": () => [],
    "helper-requests": () => [],
    "walk-messages": (): Answer<typeof Reminders.getWalkMessages> => ({}),
    "helper-dashboard": () => emptyDashboard(new Date()),
    "dashboard-conversations": (): Answer<typeof Messaging.getMyConversations> => ({ conversations: [] }),
    "my-recurring-blocks": (): Answer<typeof Blocks.getMyRecurringBlocks> => ({ blocks: [] }),
    "reschedule-proposals": (): Answer<typeof Reschedule.getMyRescheduleProposals> => ({ available: false, proposals: [] }),
    "marketplace-helpers": async () => asHelpers(await market(), texts),
    "service-listings": async (key) => asListings(await market(), key, texts),
    "available-gigs": async () => asJobs(await market(), texts),
  };
}

export class GuestClient extends QueryClient {
  constructor(
    role: GuestRole,
    texts: GuestTexts,
    private readonly onAction: () => void,
    load: () => Promise<GuestMarket> = () => getGuestMarket(),
  ) {
    super({ defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false } } });
    let current: Promise<GuestMarket> | null = null;
    // Mehrere Seiten teilen sich eine Abfrage.
    this.answers = guestAnswers(role, texts, () => {
      const p = (current ??= load());
      p.catch(() => (current = null));
      return p;
    });
  }
  private readonly answers: ReturnType<typeof guestAnswers>;

  // Beide Methoden durchläuft jede Abfrage und jede Aktion, bevor React Query sie ausführt.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- die Signatur von React Query hat fünf freie Typen
  override defaultQueryOptions(options: any): any {
    const defaulted = super.defaultQueryOptions(options) as unknown as DefaultedQueryObserverOptions;
    const key = defaulted.queryKey ?? [];
    defaulted.queryFn = async () => {
      const answer = this.answers[String(key[0])];
      if (!answer) throw new Error(GUEST_ERROR);
      return answer(key);
    };
    defaulted.retry = (count: number, error: Error) => error.message !== GUEST_ERROR && count < 2;
    defaulted.refetchInterval = false;
    return defaulted;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- wie oben
  override defaultMutationOptions<T extends MutationOptions<any, any, any, any>>(options?: T): T {
    return {
      ...super.defaultMutationOptions(options),
      mutationFn: async () => {
        this.onAction();
        throw new Error(GUEST_ERROR);
      },
      // Kein Lade-Zustand, keine Fehlermeldung: Das Fenster sagt schon alles.
      onMutate: undefined,
      onSuccess: undefined,
      onError: undefined,
      onSettled: undefined,
      retry: false,
    } as T;
  }
}
