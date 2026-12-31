/**
 * Gemeinsame Eingabe-Schemas für Server-Functions.
 *
 * Hintergrund: `.validator((data: Foo) => data)` prüft nur zur Compile-Zeit. Ein Angreifer ruft die
 * RPC-Endpunkte direkt auf und kann beliebige Werte senden (negative Beträge, 10-MB-Texte,
 * ungültige IDs). Deshalb laufen alle Eingaben zur Laufzeit durch Zod.
 *
 * Bewusst ohne Server-only-Imports, damit die Datei auch in *.functions.ts (Client-Bundle) genutzt
 * werden kann.
 */
import { z } from "zod";
import { SERVICE_TYPES } from "@/lib/service-types";
import { containsPrivateContact } from "@/lib/contact-detection";
import { ADDRESS_IN_TEXT_MESSAGE, GIG_DISTRICTS, containsStreetAddress } from "@/lib/gig-location";

export const uuidSchema = z.string().uuid();

const DEFAULT_ZOD_MESSAGE =
  /^(Expected|Invalid|String must|Number must|Array must|Required|Too |Unrecognized|Input not)/;

/**
 * Prüft Eingaben zur Laufzeit. Bei Fehlern wird eine verständliche deutsche Meldung geworfen
 * (eigene Meldungen der Schemas werden durchgereicht, Zod-Standardtexte nicht).
 */
export function parseInput<S extends z.ZodTypeAny>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const first = result.error.issues[0];
  const custom = first && !DEFAULT_ZOD_MESSAGE.test(first.message) ? first.message : null;
  throw new Error(custom ?? "Ungültige Eingabe. Bitte prüfe deine Angaben.");
}

/** Höchstbetrag für Einzelbeträge in Cent (50.000 €) - schützt vor Überläufen und Unsinnswerten. */
export const MAX_AMOUNT_CENTS = 5_000_000;

export const centsSchema = z.number().int().min(1).max(MAX_AMOUNT_CENTS);

const serviceTypeValues = SERVICE_TYPES.map((t) => t.value) as [string, ...string[]];
export const serviceTypeSchema = z.enum(serviceTypeValues);

export const helperRoleSchema = z.enum(["helper_youth", "helper_adult", "helper_pro"]);

/** Deutsche Postleitzahl (5 Ziffern). */
export const postalCodeSchema = z.string().trim().regex(/^\d{5}$/, "Bitte eine gültige PLZ (5 Ziffern) angeben.");

/** Umsatzsteuer-ID, Leerzeichen und Punkte dürfen beim Eintippen dabei sein. Leer ist erlaubt (Pflicht prüft, wer sie braucht). */
export const vatIdSchema = z
  .string()
  .max(40)
  .transform((v) => v.replace(/[\s.-]/g, "").toUpperCase())
  .refine((v) => v === "" || /^(DE\d{9}|(?!DE)[A-Z]{2}[A-Z0-9]{2,12})$/.test(v), "Diese USt-ID stimmt nicht. Eine deutsche USt-ID besteht aus DE und 9 Ziffern.");

export const isoDateTimeSchema = z.string().datetime();

// ---------------------------------------------------------------------------
// Aufträge
// ---------------------------------------------------------------------------

/** Titel landen in Mails und Benachrichtigungen: keine spitzen Klammern (HTML). */
const NO_MARKUP = /^[^<>]*$/;
const NO_MARKUP_MESSAGE = "Der Titel darf keine spitzen Klammern enthalten.";

export const gigInputSchema = z.object({
  title: z.string().trim().min(1, "Bitte gib einen Titel an.").max(150).regex(NO_MARKUP, NO_MARKUP_MESSAGE),
  description: z.string().trim().max(5000),
  serviceType: serviceTypeSchema,
  budgetCents: centsSchema,
  address: z.string().trim().min(1, "Bitte gib eine Adresse an.").max(250),
  postalCode: postalCodeSchema,
  /** Öffentliche Ortsangabe (Stadtteil). Die genaue Adresse bleibt bis zur Annahme verborgen. */
  district: z.enum(GIG_DISTRICTS, { message: "Bitte wähle den Stadtteil aus der Liste." }),
  scheduledAt: isoDateTimeSchema.nullable(),
  durationMinutes: z.number().int().min(15).max(12 * 60),
  allowedAgeGroups: z.array(helperRoleSchema).min(1).max(3),
  safetyConfirmed: z.boolean(),
});

export const directBookingSchema = z.object({
  helperId: uuidSchema,
  serviceType: serviceTypeSchema,
  description: z.string().trim().max(5000),
  address: z.string().trim().min(1).max(250),
  /** Freiburger PLZ; fehlt sie, wird sie aus der Adresse oder dem Profil abgeleitet */
  postalCode: z.string().trim().regex(/^\d{5}$/).optional(),
  /** Öffentliche Ortsangabe (Stadtteil), die der Helfer vor der Annahme sieht */
  district: z.enum(GIG_DISTRICTS, { message: "Bitte wähle den Stadtteil aus der Liste." }).optional(),
  scheduledAt: isoDateTimeSchema,
  budgetCents: centsSchema,
  /** Angebot des Helfers, das gebucht wird: Preis und Leistung kommen dann vom Angebot, nicht vom Browser */
  listingId: uuidSchema.optional(),
});

export const gigIdSchema = z.object({ gigId: uuidSchema });

export const proposalIdSchema = z.object({ proposalId: uuidSchema });
export const respondRescheduleSchema = z.object({ proposalId: uuidSchema, accept: z.boolean() });

export const proposeDateSchema = z.object({ gigId: uuidSchema, scheduledAt: isoDateTimeSchema });

export const cancelGigSchema = z.object({
  gigId: uuidSchema,
  // Leerer Grund wird im Handler mit freundlicher Meldung abgelehnt.
  reason: z.string().trim().max(500),
});

// ---------------------------------------------------------------------------
// Gebote
// ---------------------------------------------------------------------------

/**
 * Freitext, den der Gegenüber VOR der Annahme sieht (Gebots-Nachricht, Preisvorschlag, Buchungsnotiz):
 * Die genaue Adresse wird erst nach der Annahme freigegeben und darf hier nicht stehen.
 */
export const CONTACT_IN_TEXT_MESSAGE =
  "Bitte keine Telefonnummern, E-Mail-Adressen oder Links angeben. Kontakt läuft über den Chat in GreenMatch.";
const preAcceptanceMessage = z
  .string()
  .trim()
  .max(1000)
  .refine((m) => !containsStreetAddress(m), { message: ADDRESS_IN_TEXT_MESSAGE })
  .refine((m) => !containsPrivateContact(m), { message: CONTACT_IN_TEXT_MESSAGE });

export const negotiationInputSchema = z.object({
  gigId: uuidSchema,
  bidCents: centsSchema,
  message: preAcceptanceMessage.optional(),
});

export const counterBidSchema = z.object({ negotiationId: uuidSchema, counterBidCents: centsSchema });

export const negotiationIdSchema = z.object({ negotiationId: uuidSchema });

/** Helfer macht nach einem Gegenangebot ein neues Gebot (gleiche Verhandlung, neuer Preis). */
export const rebidSchema = z.object({
  negotiationId: uuidSchema,
  bidCents: centsSchema,
  message: preAcceptanceMessage.optional(),
});

// ---------------------------------------------------------------------------
// Bewertungen, Profile, Benachrichtigungen
// ---------------------------------------------------------------------------

export const reviewInputSchema = z.object({
  gigId: uuidSchema,
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
});

export const helperIdSchema = z.object({ helperId: uuidSchema });

export const customerIdSchema = z.object({ customerId: uuidSchema });

export const reviewsForGigSchema = z.object({
  gigId: uuidSchema,
  direction: z.enum(["customer_to_helper", "helper_to_customer"]).optional(),
});

export const toggleFavoriteSchema = z.object({ helperId: uuidSchema, add: z.boolean() });

export const notificationPrefsSchema = z
  .object({
    enabled: z.boolean().optional(),
    newBid: z.boolean().optional(),
    bidUpdates: z.boolean().optional(),
    gigUpdates: z.boolean().optional(),
  })
  .strict();

export const markNotificationsReadSchema = z.object({
  notificationId: uuidSchema.optional(),
  all: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Leistungsangebote (Inserate)
// ---------------------------------------------------------------------------

/** Einsatzadresse der buchenden Person. Straße, PLZ und Gebiet prüft der Server mit checkFreiburgAddress. */
const jobAddress = {
  address: z.string().trim().min(1, "Bitte gib die Adresse an, an der gearbeitet werden soll.").max(250),
  postalCode: postalCodeSchema,
  district: z.enum(GIG_DISTRICTS, { message: "Bitte wähle den Stadtteil aus der Liste." }),
};

// Felder, die der Client als null ODER weglässt senden darf; im Ergebnis immer number | null.
const nullableCents = z
  .number()
  .int()
  .min(0)
  .max(MAX_AMOUNT_CENTS)
  .nullish()
  .transform((v) => v ?? null);

export const serviceListingInputSchema = z.object({
  title: z.string().trim().max(150).regex(NO_MARKUP, NO_MARKUP_MESSAGE),
  description: z.string().trim().max(5000),
  // leer nur im Entwurf, veröffentlicht wird nur mit gültiger Tätigkeit
  serviceType: z.union([z.literal(""), serviceTypeSchema]),
  listingType: z.enum(["fixed_price", "auction", "negotiable"]),
  priceCents: nullableCents,
  startPriceCents: nullableCents,
  reservePriceCents: nullableCents,
  buyNowPriceCents: nullableCents,
  // Bewusst nur Länge geprüft: das genaue Format prüft validateListingInput / die Datenbank.
  auctionEndTime: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((v) => v || null),
  minBidIncrementCents: z
    .number()
    .int()
    .min(1)
    .max(MAX_AMOUNT_CENTS)
    .nullish()
    .transform((v) => v ?? null),
  location: z.string().trim().max(250),
  postalCode: z.string().trim().max(10),
  photos: z.array(z.string().trim().max(1000)).max(12).default([]),
});

export const createServiceListingSchema = serviceListingInputSchema.extend({
  publish: z.boolean().optional(),
  id: uuidSchema.optional(),
});

export const updateServiceListingSchema = z.object({
  id: uuidSchema,
  data: serviceListingInputSchema.partial(),
});

const serviceListingFiltersObject = z.object({
  serviceType: z.string().trim().max(60).optional(),
  listingType: z.enum(["fixed_price", "auction", "negotiable"]).optional(),
  search: z.string().trim().max(100).optional(),
  nearPostalCode: z.string().trim().max(10).optional(),
});

export const serviceListingFiltersSchema = serviceListingFiltersObject
  .optional()
  .transform((v) => v ?? ({} as z.infer<typeof serviceListingFiltersObject>));

export const listingIdSchema = uuidSchema;
export const offerIdSchema = uuidSchema;

export const makeOfferSchema = z.object({
  listingId: uuidSchema,
  amountCents: centsSchema,
  message: preAcceptanceMessage,
  ...jobAddress,
});

export const listingAmountSchema = z.object({ listingId: uuidSchema, amountCents: centsSchema, ...jobAddress });

export const offerAmountSchema = z.object({ offerId: uuidSchema, amountCents: centsSchema });

/** Preis, den die Kundin beim Klick vor sich sah. So bucht niemand zu einem heimlich geänderten Preis. */
const expectedPriceCents = z.number().int().min(0).max(MAX_AMOUNT_CENTS).optional();

export const buyListingSchema = z.object({
  listingId: uuidSchema,
  buyNow: z.boolean().optional(),
  expectedPriceCents,
  ...jobAddress,
});

export const purchaseWithScheduleSchema = z.object({
  listingId: uuidSchema,
  scheduledAt: isoDateTimeSchema,
  scheduledEnd: isoDateTimeSchema.optional(),
  message: preAcceptanceMessage.optional(),
  expectedPriceCents,
  ...jobAddress,
});

export const respondToBookingSchema = z.object({
  gigId: uuidSchema,
  accept: z.boolean(),
  /** Termin, den der Helfer beim Zusagen vor sich sah (null = noch keiner). So sagt niemand einem heimlich geänderten Termin zu. */
  expectedScheduledAt: z.string().datetime({ offset: true }).nullable().optional(),
});

// ---------------------------------------------------------------------------
// Wiederkehrende Sperrzeiten der Helfer (Stundenplan)
// ---------------------------------------------------------------------------

/** Höchstzahl gespeicherter Zeitbereiche pro Helfer über die Oberfläche (die Datenbank erlaubt 100, damit der Austausch alt gegen neu passt). */
export const MAX_BLOCK_RULES = 50;

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Ungültige Uhrzeit.");
const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ungültiges Datum.")
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), "Ungültiges Datum.");

// Bezeichnung wird nur dem Helfer selbst angezeigt. Trotzdem: nur sichtbare Zeichen, keine Steuerzeichen/Markup.
const labelSchema = z
  .string()
  .trim()
  .max(40, "Die Bezeichnung darf höchstens 40 Zeichen lang sein.")
  .refine((v) => !/[<>\u0000-\u001F\u007F]/.test(v), "Die Bezeichnung enthält ungültige Zeichen.");

const blockRuleSchema = z
  .object({
    weekday: z.number().int().min(1).max(7),
    startTime: timeSchema,
    endTime: timeSchema,
    label: labelSchema.nullish(),
    validFrom: dateSchema.nullish(),
    validUntil: dateSchema.nullish(),
  })
  .refine((r) => r.endTime > r.startTime, { message: "Das Ende muss nach dem Beginn liegen." })
  .refine((r) => r.startTime >= "05:00" && r.endTime <= "23:00", {
    message: "Sperrzeiten sind zwischen 05:00 und 23:00 Uhr möglich.",
  })
  .refine((r) => !r.validFrom || !r.validUntil || r.validUntil >= r.validFrom, {
    message: "„Gilt bis“ darf nicht vor „Gilt ab“ liegen.",
  });

export const saveRecurringBlocksSchema = z.object({
  blocks: z.array(blockRuleSchema).max(MAX_BLOCK_RULES, `Es sind höchstens ${MAX_BLOCK_RULES} Zeitbereiche möglich.`),
});

// ---------------------------------------------------------------------------
// Partner (Kunden bzw. Helfer, mit denen man zusammenarbeitet)
// ---------------------------------------------------------------------------

export const partnerIdSchema = z.object({
  partnerId: z.string().uuid("Ungültige Kennung."),
});
