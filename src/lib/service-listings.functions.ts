import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fetchBusinessIds, fetchProfilesByIds } from "@/lib/profile-lookup";
import {
  buyListingSchema,
  createServiceListingSchema,
  listingAmountSchema,
  listingIdSchema,
  makeOfferSchema,
  offerAmountSchema,
  offerIdSchema,
  parseInput,
  purchaseWithScheduleSchema,
  respondToBookingSchema,
  serviceListingFiltersSchema,
  updateServiceListingSchema,
} from "@/lib/validation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { GuardianRequestHint } from "@/lib/job-approval-gaps";
import { rpcError } from "@/lib/rpc-errors";
import type { TrustLevel } from "@/lib/trust";

export type ListingType = "fixed_price" | "auction" | "negotiable";
export type ListingStatus =
  "draft" | "active" | "sold" | "expired" | "cancelled";
export type OfferStatus =
  "pending" | "accepted" | "rejected" | "countered" | "withdrawn";

export interface ServiceListingInput {
  title: string;
  description: string;
  serviceType: string;
  listingType: ListingType;
  priceCents: number | null;
  startPriceCents: number | null;
  reservePriceCents: number | null;
  buyNowPriceCents: number | null;
  auctionEndTime: string | null;
  minBidIncrementCents: number | null;
  location: string;
  postalCode: string;
  photos: string[];
}

export interface ServiceListing {
  id: string;
  helperId: string;
  title: string;
  description: string | null;
  serviceType: string;
  listingType: ListingType;
  priceCents: number | null;
  startPriceCents: number | null;
  currentPriceCents: number | null;
  reservePriceCents: number | null;
  buyNowPriceCents: number | null;
  auctionEndTime: string | null;
  minBidIncrementCents: number | null;
  status: ListingStatus;
  location: string | null;
  postalCode: string | null;
  photos: string[];
  createdAt: string;
  updatedAt: string;
  helperName?: string | null;
  helperVerifiedAt?: string | null;
  /** Gewerblicher Anbieter nach eigener Angabe (Pflichtangabe auf Marktplätzen: Art. 246d § 1 EGBGB) */
  helperIsBusiness?: boolean;
  /** Vertrauens-Schild des Helfers (lib/trust.ts), null = keins */
  helperTrust?: TrustLevel | null;
}

export interface AuctionBid {
  id: string;
  listingId: string;
  bidderId: string;
  amountCents: number;
  createdAt: string;
  bidderName?: string | null;
}

export interface ServiceOffer {
  id: string;
  listingId: string;
  offererId: string;
  amountCents: number;
  /** Gegenangebot des Anbieters; amountCents bleibt der ursprüngliche Vorschlag */
  counterAmountCents: number | null;
  message: string | null;
  status: OfferStatus;
  createdAt: string;
  updatedAt: string;
  offererName?: string | null;
  listingTitle?: string | null;
}

// ---------------------------------------------------------------------------
// Mapping helpers (snake_case DB rows -> camelCase app types)
// ---------------------------------------------------------------------------

// Minimal shapes for the raw rows we map — avoids depending on the generated
// Database["public"]["Tables"][...] types directly so this stays readable.
type ListingRow = {
  id: string;
  helper_id: string;
  title: string;
  description: string | null;
  service_type: string;
  listing_type: ListingType;
  price_cents: number | null;
  start_price_cents: number | null;
  current_price_cents: number | null;
  reserve_price_cents: number | null;
  buy_now_price_cents: number | null;
  auction_end_time: string | null;
  min_bid_increment_cents: number | null;
  status: ListingStatus;
  location: string | null;
  postal_code: string | null;
  photos: string[] | null;
  created_at: string;
  updated_at: string;
  profiles?: { display_name: string | null; verified_at: string | null; is_business?: boolean } | null;
};

function mapListing(row: ListingRow): ServiceListing {
  return {
    id: row.id,
    helperId: row.helper_id,
    title: row.title,
    description: row.description,
    serviceType: row.service_type,
    listingType: row.listing_type,
    priceCents: row.price_cents,
    startPriceCents: row.start_price_cents,
    currentPriceCents: row.current_price_cents,
    reservePriceCents: row.reserve_price_cents,
    buyNowPriceCents: row.buy_now_price_cents,
    auctionEndTime: row.auction_end_time,
    minBidIncrementCents: row.min_bid_increment_cents,
    status: row.status,
    location: row.location,
    postalCode: row.postal_code,
    photos: row.photos ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    helperName: row.profiles?.display_name ?? null,
    helperVerifiedAt: row.profiles?.verified_at ?? null,
    helperIsBusiness: row.profiles?.is_business ?? false,
  };
}

/** Für fremde Augen: ohne geheimen Mindestpreis, bei Jugendlichen auch ohne PLZ. */
function publicListing(listing: ServiceListing, viewerId: string, youthIds: Set<string>): ServiceListing {
  if (listing.helperId === viewerId) return listing;
  return {
    ...listing,
    reservePriceCents: null,
    postalCode: youthIds.has(listing.helperId) ? null : listing.postalCode,
  };
}

async function youthAmong(userIds: string[]): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("user_id")
    .eq("role", "helper_youth")
    .in("user_id", [...new Set(userIds)]);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.user_id));
}

/** Fotos nur aus dem eigenen Ordner im GreenMatch-Speicher, keine fremden Bildadressen. */
function assertOwnPhotos(photos: string[], userId: string) {
  const base = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const prefix = `${base}/storage/v1/object/public/listing-photos/${userId}/`;
  if (photos.some((p) => !p.startsWith(prefix) || /\.\.|[?#\\]/.test(p))) {
    throw new Error("Bitte lade Fotos direkt bei GreenMatch hoch. Bilder von anderen Seiten sind nicht möglich.");
  }
}

type BidRow = {
  id: string;
  listing_id: string;
  bidder_id: string;
  amount_cents: number;
  created_at: string;
  profiles?: { display_name: string | null } | null;
};

function mapBid(row: BidRow): AuctionBid {
  return {
    id: row.id,
    listingId: row.listing_id,
    bidderId: row.bidder_id,
    amountCents: row.amount_cents,
    createdAt: row.created_at,
    bidderName: row.profiles?.display_name ?? null,
  };
}

type OfferRow = {
  id: string;
  listing_id: string;
  offerer_id: string;
  amount_cents: number;
  counter_amount_cents?: number | null;
  message: string | null;
  status: string;
  created_at: string;
  updated_at: string;
  profiles?: { display_name: string | null } | null;
  service_listings?: { title: string | null } | null;
};

function mapOffer(row: OfferRow): ServiceOffer {
  return {
    id: row.id,
    listingId: row.listing_id,
    offererId: row.offerer_id,
    amountCents: row.amount_cents,
    counterAmountCents: row.counter_amount_cents ?? null,
    message: row.message,
    status: row.status as OfferStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    offererName: row.profiles?.display_name ?? null,
    listingTitle: row.service_listings?.title ?? null,
  };
}

/**
 * Validates a listing's fields for the given listing type. Pure function so
 * it can be unit tested and reused for both create and publish.
 */
export function validateListingInput(data: ServiceListingInput): string | null {
  if (!data.title.trim()) return "Bitte gib einen Titel an.";
  if (!data.serviceType) return "Bitte wähle eine Leistungsart aus.";

  if (data.listingType === "fixed_price" || data.listingType === "negotiable") {
    if (!data.priceCents || data.priceCents <= 0) {
      return "Bitte gib einen Preis größer als 0€ an.";
    }
  }

  if (data.listingType === "auction") {
    if (!data.startPriceCents || data.startPriceCents <= 0) {
      return "Bitte gib einen Startpreis größer als 0€ an.";
    }
    if (!data.auctionEndTime) {
      return "Bitte gib ein Enddatum für die Auktion an.";
    }
    if (new Date(data.auctionEndTime).getTime() <= Date.now()) {
      return "Das Auktionsende muss in der Zukunft liegen.";
    }
    if (
      data.reservePriceCents !== null &&
      data.reservePriceCents < data.startPriceCents
    ) {
      return "Der Mindestpreis darf nicht unter dem Startpreis liegen.";
    }
    if (
      data.buyNowPriceCents !== null &&
      data.buyNowPriceCents <= data.startPriceCents
    ) {
      return "Der Sofortkauf-Preis muss über dem Startpreis liegen.";
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Jugendschutz: Jugendliche (13-17) dürfen erst veröffentlichen, wenn die Eltern
// zugestimmt haben (profiles.verification_method = 'guardian_consent'). Entwürfe
// bleiben erlaubt. Gebote auf Aufträge sind zusätzlich per RLS-Policy gesperrt.
// ---------------------------------------------------------------------------
async function assertCanPublish(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Alle Nutzer: nicht gesperrt/eingeschränkt, und - solange die Verifizierungspflicht gilt - verifiziert.
  const { data: restricted, error: restrictedError } = await supabaseAdmin.rpc("is_restricted", { _user_id: userId, _scope: "jobs" });
  if (restrictedError) throw restrictedError;
  if (restricted) {
    throw new Error("Dein Konto ist derzeit eingeschränkt. Du kannst keine Angebote veröffentlichen.");
  }
  const { data: required, error: requiredError } = await supabaseAdmin.rpc("verification_required");
  if (requiredError) throw requiredError;
  if (required) {
    const { data: verified } = await supabaseAdmin.rpc("is_verified", { _user_id: userId });
    if (!verified) {
      throw new Error(
        "Bitte schließe zuerst deine Verifizierung ab, bevor du Angebote veröffentlichst (Profil → Verifizierung).",
      );
    }
  }

  const { data: isYouth, error: youthError } = await supabaseAdmin.rpc("has_role", {
    _user_id: userId,
    _role: "helper_youth",
  });
  if (youthError) throw youthError;
  if (!isYouth) return;

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("verified_at, verification_method")
    .eq("id", userId)
    .maybeSingle();
  if (!profile?.verified_at || profile.verification_method !== "guardian_consent") {
    throw new Error(
      "Zum Veröffentlichen brauchst du zuerst die Zustimmung deiner Eltern (Profil → Verifizierung).",
    );
  }
  // Außerdem: Eltern-Konto verknüpft, nicht pausiert, Konto nicht gesperrt.
  const { data: active } = await supabaseAdmin.rpc("has_guardian_consent", { _user_id: userId });
  if (!active) {
    throw new Error(
      "Dein Eltern-Konto ist nicht aktiv (nicht verknüpft oder pausiert) oder dein Konto ist gesperrt. Bitte prüfe Profil → Verifizierung.",
    );
  }
}

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

/**
 * Erstellt ein neues Leistungsangebot. Wird standardmäßig sofort
 * veröffentlicht (status "active"); publish=false speichert es als Entwurf.
 */
/** Liefert das Ergebnis des RPC zurück und stößt bei minderjährigen Helfern die Eltern-Anfrage an. */
async function withGuardianRequest<T extends object>(gig: T): Promise<T & { guardian: GuardianRequestHint | null }> {
  const id = (gig as { id?: string }).id;
  if (!id) return { ...gig, guardian: null };
  const { requestJobApprovalIfNeeded } = await import("@/lib/server/verification.server");
  return { ...gig, guardian: await requestJobApprovalIfNeeded(id) };
}

/** Adresse der buchenden Person prüfen: nur Freiburg, Straße und Hausnummer, richtige PLZ. */
async function checkedAddress(input: { address: string; postalCode: string }) {
  const { checkFreiburgAddress, describeAddressIssues } = await import("@/lib/address-rules");
  const check = checkFreiburgAddress(input.address, input.postalCode);
  if (!check.ok) throw new Error(describeAddressIssues(check));
  return { address: check.normalizedAddress as string, postalCode: check.postalCode as string };
}

/** Preisvorschläge: Die Gegenseite erfährt von jedem Schritt (E-Mail und Glocke). */
async function notifyAboutOffer(
  userId: string,
  category: "new_bid" | "bid_updates" | "gig_updates",
  heading: string,
  body: string,
  path: string,
): Promise<void> {
  const { notifyUserByEmail } = await import("@/lib/server/notifications.server");
  const { emailTemplate, escapeHtml } = await import("@/lib/server/email.server");
  await notifyUserByEmail({
    userId,
    category,
    subject: heading,
    html: emailTemplate({ heading, bodyLines: [escapeHtml(body)], ctaLabel: "Ansehen", ctaPath: path }),
    inApp: { title: heading, body, link: path },
  });
}

/** Titel und Verkäufer zu einem Preisvorschlag (Berechtigung prüft vorher die Datenbank-Funktion). */
async function offerListing(listingId: string): Promise<{ title: string; helper_id: string } | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("service_listings")
    .select("title, helper_id")
    .eq("id", listingId)
    .maybeSingle();
  return data;
}

const euros = (cents: number) => (cents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });

export const createServiceListing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(createServiceListingSchema, data))
  .handler(async ({ context, data }) => {
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "create_listing", 30, 3600);
    const { supabase, userId } = context;

    const validationError = validateListingInput(data);
    if (data.publish !== false && validationError) {
      throw new Error(validationError);
    }
    if (data.publish !== false) await assertCanPublish(userId);
    assertOwnPhotos(data.photos ?? [], userId);

    // Jugendschutz: Jugendliche veröffentlichen nicht selbst. Das Angebot wird als Entwurf gespeichert
    // und den Eltern zur Freigabe vorgelegt (siehe youth-offers.server.ts).
    const { isYouthUser } = await import("@/lib/server/youth-offers.server");
    const needsGuardian = data.publish !== false && (await isYouthUser(userId));

    const { data: listing, error } = await supabase
      .from("service_listings")
      .insert({
        // Vom Client vorab generierte ID (crypto.randomUUID()), damit Fotos
        // schon vor dem Speichern in den richtigen Storage-Ordner
        // hochgeladen werden können. Fällt sonst auf den DB-Default zurück.
        ...(data.id ? { id: data.id } : {}),
        helper_id: userId,
        title: data.title,
        description: data.description || null,
        service_type: data.serviceType,
        listing_type: data.listingType,
        price_cents: data.priceCents,
        start_price_cents: data.startPriceCents,
        current_price_cents:
          data.listingType === "auction" ? data.startPriceCents : null,
        reserve_price_cents: data.reservePriceCents,
        buy_now_price_cents: data.buyNowPriceCents,
        auction_end_time: data.auctionEndTime,
        min_bid_increment_cents: data.minBidIncrementCents ?? 50,
        location: data.location || null,
        postal_code: data.postalCode || null,
        photos: data.photos ?? [],
        status: data.publish === false || needsGuardian ? "draft" : "active",
      })
      .select()
      .single();

    if (error) throw error;
    if (needsGuardian) {
      const { ensureListingApproval, OfferApprovalRequired } = await import("@/lib/server/youth-offers.server");
      try {
        await ensureListingApproval(userId, (listing as ListingRow).id);
      } catch (e) {
        if (e instanceof OfferApprovalRequired) {
          return { ...mapListing(listing as ListingRow), awaitingGuardian: e.message as string | null };
        }
        throw e;
      }
    }
    return { ...mapListing(listing as ListingRow), awaitingGuardian: null as string | null };
  });

export interface ServiceListingFilters {
  serviceType?: string;
  listingType?: ListingType;
  search?: string;
  /** PLZ des Suchenden, für eine grobe "Nähe"-Sortierung (siehe postalCodeProximity). */
  nearPostalCode?: string;
}

/**
 * Grobe Näherungs-Sortierung nach Postleitzahl-Präfix, OHNE echte
 * Geo-Koordinaten (die stehen uns nicht zur Verfügung). Deutsche PLZ sind
 * hierarchisch aufgebaut — je mehr führende Ziffern übereinstimmen, desto
 * näher liegen zwei Orte typischerweise. Das ist keine Kilometer-genaue
 * Entfernung, aber eine ehrliche, ohne externe Geocoding-Daten
 * berechenbare Näherung. Rückgabe: 0 (keine Übereinstimmung/fehlende PLZ)
 * bis 5 (identische PLZ).
 */
export function postalCodeProximity(
  a: string | null,
  b: string | null,
): number {
  if (!a || !b) return 0;
  let matched = 0;
  for (let i = 0; i < Math.min(a.length, b.length, 5); i++) {
    if (a[i] !== b[i]) break;
    matched++;
  }
  return matched;
}

/**
 * Öffentliche Suche/Browse-Ansicht: nur aktive Angebote anderer. Die eigenen stehen unter "Meine Angebote".
 */
export const getServiceListings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((filters: unknown) => parseInput(serviceListingFiltersSchema, filters))
  .handler(async ({ context, data: filters }) => {
    const { supabase, userId } = context;

    let query = supabase
      .from("service_listings")
      .select("*")
      .eq("status", "active")
      .neq("helper_id", userId)
      .order("created_at", { ascending: false });

    if (filters.serviceType) {
      query = query.eq("service_type", filters.serviceType);
    }
    if (filters.listingType) {
      query = query.eq("listing_type", filters.listingType);
    }
    if (filters.search) {
      query = query.ilike("title", `%${filters.search}%`);
    }

    const { data, error } = await query;
    if (error) throw error;

    const profiles = await fetchProfilesByIds(
      supabase,
      (data ?? []).map((listing) => listing.helper_id),
    );
    const business = await fetchBusinessIds(supabase, (data ?? []).map((listing) => (listing as unknown as ListingRow).helper_id));
    const youthIds = await youthAmong((data as ListingRow[]).map((row) => row.helper_id));
    const { fetchTrustLevels } = await import("@/lib/server/trust.server");
    const trust = await fetchTrustLevels((data as ListingRow[]).map((row) => row.helper_id));
    const listings = (data as ListingRow[]).map((row) => {
      const profile = profiles.get(row.helper_id);
      const listing = publicListing(mapListing({
        ...row,
        profiles: profile
          ? {
              display_name: profile.displayName,
              verified_at: profile.verifiedAt,
              is_business: business.has(row.helper_id),
            }
          : null,
      }), userId, youthIds);
      return { ...listing, helperTrust: trust.get(row.helper_id) ?? null };
    });

    if (filters.nearPostalCode) {
      const near = filters.nearPostalCode;
      return listings
        .map((l) => ({
          listing: l,
          score: postalCodeProximity(l.postalCode, near),
        }))
        .sort((a, b) => b.score - a.score)
        .map((x) => x.listing);
    }

    return listings;
  });

/**
 * Eigene Angebote (alle Status) für das Verkäufer-Dashboard.
 */
export const getMyServiceListings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data, error } = await supabase
      .from("service_listings")
      .select("*")
      .eq("helper_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return (data as ListingRow[]).map(mapListing);
  });

/**
 * Details zu einem einzelnen Angebot (RLS erlaubt aktive Angebote für alle,
 * eigene Angebote unabhängig vom Status).
 */
export const getServiceListingById = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((id: unknown) => parseInput(listingIdSchema, id))
  .handler(async ({ context, data: id }) => {
    const { supabase, userId } = context;

    const { data, error } = await supabase
      .from("service_listings")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;
    const profiles = await fetchProfilesByIds(supabase, [data.helper_id]);
    const business = await fetchBusinessIds(supabase, [(data as unknown as ListingRow).helper_id]);
    const profile = profiles.get(data.helper_id);
    const { canChat } = await import("@/lib/server/chat-access.server");
    const canMessage = await canChat(userId, data.helper_id);
    const listing = publicListing(mapListing({
      ...(data as ListingRow),
      profiles: profile
        ? {
            display_name: profile.displayName,
            verified_at: profile.verifiedAt,
            is_business: business.has((data as unknown as ListingRow).helper_id),
          }
        : null,
    }), userId, await youthAmong([data.helper_id]));
    const { fetchTrustLevels } = await import("@/lib/server/trust.server");
    const helperTrust = (await fetchTrustLevels([data.helper_id])).get(data.helper_id) ?? null;
    return { ...listing, canMessage, helperTrust };
  });

export const updateServiceListing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => parseInput(updateServiceListingSchema, input))
  .handler(async ({ context, data: input }) => {
    const { supabase } = context;
    const d = input.data;
    if (d.photos) assertOwnPhotos(d.photos, context.userId);

    const patch: {
      title?: string;
      description?: string | null;
      service_type?: string;
      price_cents?: number | null;
      start_price_cents?: number | null;
      reserve_price_cents?: number | null;
      buy_now_price_cents?: number | null;
      auction_end_time?: string | null;
      min_bid_increment_cents?: number | null;
      location?: string | null;
      postal_code?: string | null;
      photos?: string[];
    } = {};
    if (d.title !== undefined) patch.title = d.title;
    if (d.description !== undefined) patch.description = d.description || null;
    if (d.serviceType !== undefined) patch.service_type = d.serviceType;
    if (d.priceCents !== undefined) patch.price_cents = d.priceCents;
    if (d.startPriceCents !== undefined)
      patch.start_price_cents = d.startPriceCents;
    if (d.reservePriceCents !== undefined)
      patch.reserve_price_cents = d.reservePriceCents;
    if (d.buyNowPriceCents !== undefined)
      patch.buy_now_price_cents = d.buyNowPriceCents;
    if (d.auctionEndTime !== undefined)
      patch.auction_end_time = d.auctionEndTime;
    if (d.minBidIncrementCents !== undefined)
      patch.min_bid_increment_cents = d.minBidIncrementCents;
    if (d.location !== undefined) patch.location = d.location || null;
    if (d.postalCode !== undefined) patch.postal_code = d.postalCode || null;
    if (d.photos !== undefined) patch.photos = d.photos;

    // Gleiche Regeln wie beim Anlegen, geprüft am Ergebnis: Sonst ließe sich ein aktives Angebot ohne Preis speichern.
    const { data: current, error: currentError } = await supabase
      .from("service_listings")
      .select("*")
      .eq("id", input.id)
      .maybeSingle();
    if (currentError) throw currentError;
    if (!current) throw new Error("Dieses Angebot gibt es nicht mehr.");
    if (current.status === "active") {
      const next = mapListing({ ...current, ...patch } as ListingRow);
      const problem = validateListingInput({
        ...next,
        description: next.description ?? "",
        location: next.location ?? "",
        postalCode: next.postalCode ?? "",
      });
      if (problem) throw new Error(problem);
    }

    const { data: listing, error } = await supabase
      .from("service_listings")
      .update(patch)
      .eq("id", input.id)
      .select()
      .single();

    if (error) throw error;
    return mapListing(listing as ListingRow);
  });

export const deleteServiceListing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((id: unknown) => parseInput(listingIdSchema, id))
  .handler(async ({ context, data: id }) => {
    const { supabase } = context;

    const { data: existing, error: fetchError } = await supabase
      .from("service_listings")
      .select("status")
      .eq("id", id)
      .single();
    if (fetchError) throw fetchError;
    if (existing.status === "sold") {
      throw new Error("Verkaufte Angebote können nicht gelöscht werden.");
    }

    const { error } = await supabase
      .from("service_listings")
      .delete()
      .eq("id", id);
    if (error) throw error;
    return { success: true };
  });

/**
 * Entwurf veröffentlichen (draft -> active). Validiert die Pflichtfelder
 * für den jeweiligen Angebotstyp erneut serverseitig.
 */
export const publishServiceListing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((id: unknown) => parseInput(listingIdSchema, id))
  .handler(async ({ context, data: id }) => {
    const { supabase, userId } = context;
    await assertCanPublish(userId);

    // Jugendliche: zuerst die Eltern fragen (liegt die Freigabe schon vor, geht es normal weiter).
    {
      const { isYouthUser, ensureListingApproval, OfferApprovalRequired } = await import(
        "@/lib/server/youth-offers.server"
      );
      if (await isYouthUser(userId)) {
        try {
          await ensureListingApproval(userId, id);
        } catch (e) {
          if (e instanceof OfferApprovalRequired) {
            const { data: current, error: curError } = await supabase
              .from("service_listings")
              .select("*")
              .eq("id", id)
              .single();
            if (curError) throw curError;
            return { ...mapListing(current as ListingRow), awaitingGuardian: e.message as string | null };
          }
          throw e;
        }
      }
    }

    const { data: existing, error: fetchError } = await supabase
      .from("service_listings")
      .select("*")
      .eq("id", id)
      .single();
    if (fetchError) throw fetchError;

    const row = existing as ListingRow;
    const validationError = validateListingInput({
      title: row.title,
      description: row.description ?? "",
      serviceType: row.service_type,
      listingType: row.listing_type,
      priceCents: row.price_cents,
      startPriceCents: row.start_price_cents,
      reservePriceCents: row.reserve_price_cents,
      buyNowPriceCents: row.buy_now_price_cents,
      auctionEndTime: row.auction_end_time,
      minBidIncrementCents: row.min_bid_increment_cents,
      location: row.location ?? "",
      postalCode: row.postal_code ?? "",
      photos: row.photos ?? [],
    });
    if (validationError) throw new Error(validationError);

    const { data: listing, error } = await supabase
      .from("service_listings")
      .update({ status: "active" })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return { ...mapListing(listing as ListingRow), awaitingGuardian: null as string | null };
  });

/**
 * Aktives Angebot pausieren (active -> draft). Bei Auktionen mit bereits
 * platzierten Geboten nicht erlaubt, um Bieter nicht im Regen stehen zu lassen.
 */
export const unpublishServiceListing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((id: unknown) => parseInput(listingIdSchema, id))
  .handler(async ({ context, data: id }) => {
    const { supabase } = context;

    const { count, error: countError } = await supabase
      .from("auction_bids")
      .select("id", { count: "exact", head: true })
      .eq("listing_id", id);
    if (countError) throw countError;
    if (count && count > 0) {
      throw new Error(
        "Auktionen mit Geboten können nicht mehr pausiert werden.",
      );
    }

    const { data: listing, error } = await supabase
      .from("service_listings")
      .update({ status: "draft" })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return mapListing(listing as ListingRow);
  });

// ---------------------------------------------------------------------------
// Auctions
// ---------------------------------------------------------------------------

export const getAuctionBids = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((listingId: unknown) => parseInput(listingIdSchema, listingId))
  .handler(async ({ context, data: listingId }) => {
    const { supabase } = context;

    const { data, error } = await supabase
      .from("auction_bids")
      .select("*")
      .eq("listing_id", listingId)
      .order("amount_cents", { ascending: false });

    if (error) throw error;
    const profiles = await fetchProfilesByIds(
      supabase,
      (data ?? []).map((bid) => bid.bidder_id),
    );
    return (data as BidRow[]).map((row) => {
      const profile = profiles.get(row.bidder_id);
      return mapBid({
        ...row,
        profiles: profile
          ? {
              display_name: profile.displayName,
            }
          : null,
      });
    });
  });

/**
 * Gebot auf eine Auktion abgeben. Läuft über die place_auction_bid()
 * Datenbankfunktion, da das Erhöhen von current_price_cents durch den
 * Bieter (nicht den Verkäufer) über normale RLS-Policies nicht möglich ist.
 */
export const placeAuctionBid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => parseInput(listingAmountSchema, input))
  .handler(async ({ context, data: input }) => {
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "auction_bid", 60, 3600);
    const { supabase } = context;
    const where = await checkedAddress(input);

    const { data, error } = await supabase.rpc("place_auction_bid", {
      p_listing_id: input.listingId,
      p_amount_cents: input.amountCents,
      p_address: where.address,
      p_postal_code: where.postalCode,
      p_district: input.district,
    });

    if (error) throw rpcError(error);
    return mapBid(data as BidRow);
  });

/**
 * Auktion abschließen (nach Ablauf der Endzeit). Kann von jedem ausgelöst
 * werden (z.B. beim Aufrufen der Detailseite) — die Funktion selbst ist
 * idempotent und wirkt nur auf noch aktive, bereits abgelaufene Auktionen.
 */
export const endAuction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((listingId: unknown) => parseInput(listingIdSchema, listingId))
  .handler(async ({ context, data: listingId }) => {
    const { supabase } = context;

    const { data, error } = await supabase.rpc("end_auction_listing", {
      p_listing_id: listingId,
    });
    if (error) throw rpcError(error);

    const result = Array.isArray(data) ? data[0] : data;
    // Nur der Aufruf, der die Auktion wirklich beendet hat, benachrichtigt (alle späteren liefern ended = false).
    if (result?.ended) {
      const listing = await offerListing(listingId);
      if (listing && result.winner_id && result.winning_bid_cents) {
        await notifyAboutOffer(
          result.winner_id,
          "bid_updates",
          "Du hast die Auktion gewonnen",
          `Dein Gebot von ${euros(result.winning_bid_cents)} für „${listing.title}“ war das höchste. Schlage jetzt einen Termin vor.`,
          "/my-gigs",
        );
        await notifyAboutOffer(
          listing.helper_id,
          "gig_updates",
          "Deine Auktion ist beendet",
          `„${listing.title}“ ging für ${euros(result.winning_bid_cents)} weg. Bitte bestätige den Auftrag.`,
          "/gigs",
        );
      } else if (listing) {
        await notifyAboutOffer(
          listing.helper_id,
          "gig_updates",
          "Deine Auktion ist beendet",
          result.reserve_not_met
            ? `Für „${listing.title}“ wurde dein Mindestpreis nicht erreicht. Du kannst das Angebot neu einstellen.`
            : `Für „${listing.title}“ gab es kein gültiges Gebot. Du kannst das Angebot neu einstellen.`,
          "/sell",
        );
      }
      if (result.gig_id) await withGuardianRequest({ id: result.gig_id });
    }
    return {
      ended: !!result?.ended,
      winnerId: result?.winner_id ?? null,
      winningBidCents: result?.winning_bid_cents ?? null,
      reserveNotMet: !!result?.reserve_not_met,
      gigId: result?.gig_id ?? null,
    };
  });

// ---------------------------------------------------------------------------
// Offers (negotiable / fixed-price listings)
// ---------------------------------------------------------------------------

export const makeOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => parseInput(makeOfferSchema, input))
  .handler(async ({ context, data: input }) => {
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "make_offer", 30, 3600);
    const where = await checkedAddress(input);
    const { data, error } = await context.supabase.rpc("make_service_offer", {
      p_listing_id: input.listingId,
      p_amount_cents: input.amountCents,
      p_message: input.message || null,
      p_address: where.address,
      p_postal_code: where.postalCode,
      p_district: input.district,
    });
    if (error) throw rpcError(error);

    const listing = await offerListing(input.listingId);
    if (listing) {
      await notifyAboutOffer(
        listing.helper_id,
        "new_bid",
        "Neuer Preisvorschlag",
        `Jemand schlägt dir ${euros(input.amountCents)} für „${listing.title}“ vor.`,
        "/sell",
      );
    }
    return mapOffer(data as OfferRow);
  });

/**
 * Angebote, die auf ein eigenes Listing eingegangen sind (Verkäufer-Sicht).
 */
export const getOffersForListing = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((listingId: unknown) => parseInput(listingIdSchema, listingId))
  .handler(async ({ context, data: listingId }) => {
    const { supabase } = context;

    const { data, error } = await supabase
      .from("offers")
      .select("*")
      .eq("listing_id", listingId)
      .order("amount_cents", { ascending: false });

    if (error) throw error;
    const profiles = await fetchProfilesByIds(
      supabase,
      (data ?? []).map((offer) => offer.offerer_id),
    );
    return (data as OfferRow[]).map((row) => {
      const profile = profiles.get(row.offerer_id);
      return mapOffer({
        ...row,
        profiles: profile
          ? {
              display_name: profile.displayName,
            }
          : null,
      });
    });
  });

/**
 * Eigene abgegebene Angebote (Käufer-Sicht).
 */
export const getMyOffers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data, error } = await supabase
      .from("offers")
      .select("*, service_listings(title)")
      .eq("offerer_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return (data as OfferRow[]).map(mapOffer);
  });

/**
 * Angebote, die auf die eigenen Listings eingegangen sind, über alle
 * Listings hinweg (Verkäufer-Postfach).
 */
export const getReceivedOffers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data: ownListings, error: listingsError } = await supabase
      .from("service_listings")
      .select("id")
      .eq("helper_id", userId);
    if (listingsError) throw listingsError;

    const listingIds = (ownListings ?? []).map((l) => l.id);
    if (listingIds.length === 0) return [];

    const { data, error } = await supabase
      .from("offers")
      .select("*, service_listings(title)")
      .in("listing_id", listingIds)
      .order("created_at", { ascending: false });

    if (error) throw error;
    const profiles = await fetchProfilesByIds(
      supabase,
      (data ?? []).map((offer) => offer.offerer_id),
    );
    return (data as OfferRow[]).map((row) => {
      const profile = profiles.get(row.offerer_id);
      return mapOffer({
        ...row,
        profiles: profile
          ? {
              display_name: profile.displayName,
            }
          : null,
      });
    });
  });

export const counterOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => parseInput(offerAmountSchema, input))
  .handler(async ({ context, data: input }) => {
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "counter_offer", 30, 3600);
    const { data, error } = await context.supabase.rpc("counter_service_offer", {
      p_offer_id: input.offerId,
      p_amount_cents: input.amountCents,
    });
    if (error) throw rpcError(error);

    const offer = data as OfferRow;
    const listing = await offerListing(offer.listing_id);
    if (listing) {
      await notifyAboutOffer(
        offer.offerer_id,
        "bid_updates",
        "Gegenangebot erhalten",
        `Für „${listing.title}“ bietet dir der Helfer ${euros(input.amountCents)} an. Du kannst annehmen oder absagen.`,
        "/service-listings",
      );
    }
    return mapOffer(offer);
  });

/** Verkäufer lehnt ab, Käufer zieht zurück. Welche Seite handelt, stellt die Datenbank fest. */
async function closeOffer(
  supabase: SupabaseClient<Database>,
  userId: string,
  offerId: string,
): Promise<ServiceOffer> {
  const { data, error } = await supabase.rpc("close_service_offer", { p_offer_id: offerId });
  if (error) throw rpcError(error);

  const offer = data as OfferRow;
  const listing = await offerListing(offer.listing_id);
  if (listing) {
    const byBuyer = offer.offerer_id === userId;
    await notifyAboutOffer(
      byBuyer ? listing.helper_id : offer.offerer_id,
      "bid_updates",
      byBuyer ? "Preisvorschlag zurückgezogen" : "Preisvorschlag abgelehnt",
      byBuyer
        ? `Der Preisvorschlag für „${listing.title}“ wurde zurückgezogen.`
        : `Dein Preisvorschlag für „${listing.title}“ wurde leider abgelehnt.`,
      byBuyer ? "/sell" : "/service-listings",
    );
  }
  return mapOffer(offer);
}

export const rejectOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((offerId: unknown) => parseInput(offerIdSchema, offerId))
  .handler(({ context, data: offerId }) => closeOffer(context.supabase, context.userId, offerId));

export const withdrawOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((offerId: unknown) => parseInput(offerIdSchema, offerId))
  .handler(({ context, data: offerId }) => closeOffer(context.supabase, context.userId, offerId));

/**
 * Preisvorschlag annehmen: der Verkäufer den Vorschlag, der Käufer das Gegenangebot. Erstellt Auftrag und
 * Zahlungseintrag und beendet das Angebot (Datenbankfunktion accept_service_offer).
 */
export const acceptOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((offerId: unknown) => parseInput(offerIdSchema, offerId))
  .handler(async ({ context, data: offerId }) => {
    const { supabase, userId } = context;

    const { data, error } = await supabase.rpc("accept_service_offer", {
      p_offer_id: offerId,
    });

    if (error || !data) throw rpcError(error);
    const byBuyer = data.customer_id === userId;
    const other = byBuyer ? data.assigned_helper_id : data.customer_id;
    if (other) {
      await notifyAboutOffer(
        other,
        "bid_updates",
        byBuyer ? "Gegenangebot angenommen" : "Preisvorschlag angenommen",
        byBuyer
          ? `Dein Gegenangebot für „${data.title}“ wurde angenommen. Bitte bestätige den Auftrag.`
          : `Dein Preisvorschlag für „${data.title}“ wurde angenommen. Schlage jetzt einen Termin vor.`,
        byBuyer ? "/gigs" : "/my-gigs",
      );
    }
    return withGuardianRequest(data);
  });

// ---------------------------------------------------------------------------
// Purchase
// ---------------------------------------------------------------------------

/**
 * Angebot kaufen: Festpreis/Verhandlungspreis direkt, oder Sofortkauf-Preis
 * bei einer Auktion. Läuft über die purchase_service_listing()
 * Datenbankfunktion, da der Käufer einen Gig anlegt, der auf einen anderen
 * Nutzer (den Verkäufer) verweist.
 */
export const purchaseServiceListing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => parseInput(buyListingSchema, input))
  .handler(async ({ context, data: input }) => {
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "purchase_listing", 20, 3600);
    const { supabase } = context;
    const where = await checkedAddress(input);

    const { data, error } = await supabase.rpc("purchase_service_listing", {
      p_listing_id: input.listingId,
      p_buy_now: input.buyNow ?? false,
      p_address: where.address,
      p_postal_code: where.postalCode,
      p_district: input.district,
      ...(input.expectedPriceCents !== undefined ? { p_expected_price_cents: input.expectedPriceCents } : {}),
    });

    if (error || !data) throw rpcError(error);
    const listing = await offerListing(input.listingId);
    if (listing) {
      await notifyAboutOffer(
        listing.helper_id,
        "gig_updates",
        "Dein Angebot wurde gebucht",
        `„${listing.title}“ wurde zum Sofortpreis gebucht. Bitte bestätige den Auftrag.`,
        "/gigs",
      );
    }
    return withGuardianRequest(data);
  });

export const purchaseWithSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => parseInput(purchaseWithScheduleSchema, input))
  .handler(async ({ context, data: input }) => {
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "purchase_schedule", 20, 3600);
    const { supabase, userId } = context;
    const where = await checkedAddress(input);
    const { checkBookingContent } = await import("@/lib/gig-quality");
    const issues = checkBookingContent({
      description: input.message ?? "",
      scheduledAt: input.scheduledAt,
      address: input.address,
    });
    if (issues.length > 0) throw new Error(issues.map((i) => i.message).join(" "));

    // Echte Daten des Helfers prüfen, bevor der Auftrag angelegt wird (Urlaub, belegte Termine,
    // Jugendschutz-Zeiten, Eltern-Zustimmung). Die Datenbank-Funktion prüft zusätzlich.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: listingRow } = await supabaseAdmin
      .from("service_listings")
      .select("helper_id, title")
      .eq("id", input.listingId)
      .maybeSingle();
    if (!listingRow) throw new Error("Dieses Angebot ist nicht mehr verfügbar.");
    const minutes = input.scheduledEnd
      ? Math.max(
          15,
          Math.round((new Date(input.scheduledEnd).getTime() - new Date(input.scheduledAt).getTime()) / 60_000),
        )
      : 60;
    const { assertBookable, BookingError } = await import("@/lib/server/booking.server");
    try {
      await assertBookable(listingRow.helper_id, userId, input.scheduledAt, minutes);
    } catch (e) {
      if (e instanceof BookingError) throw new Error(e.message);
      throw e;
    }

    const { data, error } = await supabase.rpc("purchase_with_schedule", {
      p_listing_id: input.listingId,
      p_scheduled_at: input.scheduledAt,
      p_scheduled_end: input.scheduledEnd || null,
      p_message: input.message || null,
      p_address: where.address,
      p_postal_code: where.postalCode,
      p_district: input.district,
      ...(input.expectedPriceCents !== undefined ? { p_expected_price_cents: input.expectedPriceCents } : {}),
    });

    if (error || !data) throw rpcError(error);

    // Der Helfer muss von der Anfrage erfahren (vorher gab es keine Benachrichtigung).
    const { notifyUserByEmail } = await import("@/lib/server/notifications.server");
    const { emailTemplate, escapeHtml } = await import("@/lib/server/email.server");
    const when = new Date(input.scheduledAt).toLocaleString("de-DE", {
      dateStyle: "full",
      timeStyle: "short",
      timeZone: "Europe/Berlin",
    });
    await notifyUserByEmail({
      userId: listingRow.helper_id,
      category: "gig_updates",
      subject: `Neue Buchungsanfrage: ${listingRow.title}`,
      html: emailTemplate({
        heading: "Neue Buchungsanfrage erhalten",
        bodyLines: [
          `Ein Kunde möchte „${escapeHtml(listingRow.title)}“ bei dir buchen (${escapeHtml(when)}). Bitte bestätige oder lehne die Anfrage ab.`,
        ],
        ctaLabel: "Anfrage ansehen",
        ctaPath: "/gigs",
      }),
      inApp: {
        title: "Neue Buchungsanfrage",
        body: `„${listingRow.title}“ – ${when}`,
        link: "/gigs",
      },
    });

    return withGuardianRequest(data);
  });

export const respondToBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => parseInput(respondToBookingSchema, input))
  .handler(async ({ context, data: input }) => {
    const { supabase, userId } = context;

    // Jugendschutz: Jugendliche dürfen einen Auftrag erst annehmen, wenn die Eltern
    // genau diesen Auftrag freigegeben haben (sonst geht die Anfrage per Mail an die Eltern).
    if (input.accept) {
      const { ensureJobApproval } = await import("@/lib/server/verification.server");
      await ensureJobApproval(userId, input.gigId);
    }

    const { data: gigBefore } = await supabase
      .from("gigs")
      .select("customer_id, title, service_type, status, scheduled_at")
      .eq("id", input.gigId)
      .maybeSingle();

    if (input.accept && input.expectedScheduledAt === null && gigBefore?.scheduled_at) {
      throw rpcError({ message: "date_changed" });
    }

    const { data, error } = await supabase.rpc("respond_to_booking", {
      p_gig_id: input.gigId,
      p_accept: input.accept,
      ...(input.accept && input.expectedScheduledAt ? { p_expected_scheduled_at: input.expectedScheduledAt } : {}),
    });

    if (error) throw rpcError(error);

    if (input.accept) {
      const { confirmContract } = await import("@/lib/server/contract.server");
      await confirmContract(input.gigId);
    }

    // Bei einer Zusage bekommt der Auftraggeber schon die Auftragsbestätigung, hier nur noch der Eintrag in der Glocke.
    // War er schon zugesagt, gab es die Nachricht bereits (wiederholtes Tippen erzeugt keine weiteren).
    if (gigBefore && !(input.accept && gigBefore.status !== "pending_helper")) {
      const { notifyUserByEmail } = await import("@/lib/server/notifications.server");
      const { emailTemplate, escapeHtml } = await import("@/lib/server/email.server");
      await notifyUserByEmail({
        userId: gigBefore.customer_id,
        category: "gig_updates",
        subject: input.accept
          ? `Buchung bestätigt: ${gigBefore.title}`
          : `Buchungsanfrage abgelehnt: ${gigBefore.title}`,
        html: emailTemplate({
          heading: input.accept ? "Buchung bestätigt" : "Buchungsanfrage abgelehnt",
          bodyLines: [
            input.accept
              ? `Deine Buchungsanfrage für „${escapeHtml(gigBefore.title)}“ wurde bestätigt.`
              : `Deine Buchungsanfrage für „${escapeHtml(gigBefore.title)}“ wurde leider abgelehnt.`,
          ],
          ctaLabel: "Details ansehen",
          ctaPath: "/my-gigs",
        }),
        skipEmail: input.accept,
        inApp: {
          title: input.accept ? "Buchung bestätigt" : "Buchungsanfrage abgelehnt",
          body: `„${gigBefore.title}“`,
          link: "/my-gigs",
        },
      });
    }

    // Lehnt ein Jugendlicher eine Buchung ab, erfahren auch die Eltern davon.
    if (gigBefore && !input.accept) {
      const { isYouthUser, notifyGuardiansAboutRefusal } = await import("@/lib/server/refusal.server");
      if (await isYouthUser(userId)) {
        await notifyGuardiansAboutRefusal({ childId: userId, title: gigBefore.title, by: "helper", kind: "booking" });
      }
    }

    return data;
  });
