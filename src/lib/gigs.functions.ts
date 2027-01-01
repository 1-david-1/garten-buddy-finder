import { CUSTOMER_RULES_VERSION, GIG_SAFETY_VERSION } from "@/lib/consent-texts";
import { createServerFn } from "@tanstack/react-start";
import { NO_SHOW_REASON, noShowPossible } from "@/lib/trust";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { rpcError } from "@/lib/rpc-errors";
import { fetchProfilesByIds } from "@/lib/profile-lookup";
import { containsPrivateContact } from "@/lib/contact-detection";
import { attachGigLocations, containsStreetAddress, fetchGigLocations, GIG_PUBLIC_COLUMNS } from "@/lib/gig-location";
import {
  cancelGigSchema,
  directBookingSchema,
  gigIdSchema,
  gigInputSchema,
  parseInput,
  proposeDateSchema,
} from "@/lib/validation";

export interface GigInput {
  title: string;
  description: string;
  serviceType: string;
  budgetCents: number;
  address: string;
  postalCode: string;
  /** Öffentliche Ortsangabe (Stadtteil). Adresse und PLZ bleiben bis zur Annahme verborgen. */
  district: string;
  scheduledAt: string | null;
  durationMinutes: number;
  allowedAgeGroups: string[];
  /** Bestätigung "Tätigkeit geeignet, leicht und ungefährlich" - vor JEDER Veröffentlichung Pflicht */
  safetyConfirmed: boolean;
}

export interface Gig {
  id: string;
  customerId: string;
  title: string;
  description: string | null;
  serviceType: string;
  budgetCents: number;
  address: string | null;
  postalCode: string | null;
  scheduledAt: string | null;
  durationMinutes: number;
  status: string;
  assignedHelperId: string | null;
  allowedAgeGroups: string[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Erstellt einen neuen Gig (Auftrag)
 */
export const createGig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(gigInputSchema, data))
  .handler(async ({ context, data }) => {
    const { enforceUserRateLimit, releaseUserRateLimit } = await import("@/lib/server/rate-limit.server");
    const { GIG_LIMITS, checkGigPosting, describeGigIssues, duplicateKey } = await import("@/lib/gig-quality");
    // Bremst nur Dauerversuche. Die eigentliche Grenze zählt weiter unten, und zwar nur veröffentlichte Aufträge.
    await enforceUserRateLimit(context.userId, "create_gig_try", GIG_LIMITS.triesPerHour, 3600);
    const { supabase, userId } = context;

    // Qualität und Spam: nur Freiburg, echte Adressstruktur (mit Beispielen), sinnvoller Inhalt, keine Kontaktdaten.
    const check = checkGigPosting({
      title: data.title,
      description: data.description,
      address: data.address,
      postalCode: data.postalCode,
      budgetCents: data.budgetCents,
      durationMinutes: data.durationMinutes,
      scheduledAt: data.scheduledAt,
    });
    if (!check.ok) throw new Error(describeGigIssues(check));
    const cleanAddress = check.address.normalizedAddress as string;
    const cleanPostalCode = check.address.postalCode as string;

    // Kinderschutz: Regeln akzeptiert + Eignung der Tätigkeit bestätigt (mit Auftrags-ID und Zeitpunkt gespeichert).
    if (data.safetyConfirmed !== true) {
      throw new Error("Bitte bestätige, dass die Tätigkeit geeignet, leicht und ungefährlich ist.");
    }
    const { data: rulesRow } = await supabase
      .from("user_consents")
      .select("id")
      .eq("user_id", userId)
      .eq("kind", "customer_child_protection_rules")
      .eq("text_version", CUSTOMER_RULES_VERSION)
      .maybeSingle();
    if (!rulesRow) {
      throw new Error(
        "Bitte akzeptiere zuerst die Kinderschutzregeln und die verbotenen Tätigkeiten (Profil → Verifizierung).",
      );
    }

    // Jugendschutz: Verbotene Tätigkeiten und Heckenschnitt mit sehr gefährlichem Gerät / großer Höhe werden
    // Jugendlichen gar nicht erst angezeigt. (Normaler Heckenschnitt bleibt möglich - mit Freigabe der Eltern.)
    const { isYouthEligible } = await import("@/lib/hedge-rules");
    const allowedAgeGroups = isYouthEligible(data.serviceType, data.title, data.description)
      ? data.allowedAgeGroups
      : data.allowedAgeGroups.filter((g) => g !== "helper_youth");

    // Begrenzung gleichzeitig offener Aufträge und Schutz vor doppelten Einträgen
    const since = new Date(Date.now() - GIG_LIMITS.duplicateDays * 24 * 3600 * 1000).toISOString();
    const [{ count: openCount }, { data: recent }] = await Promise.all([
      supabase.from("gigs").select("id", { count: "exact", head: true }).eq("customer_id", userId).in("status", ["open", "negotiating"]),
      supabase
        .from("gigs")
        .select("id, title")
        .eq("customer_id", userId)
        .neq("status", "cancelled")
        .gte("created_at", since),
    ]);
    if ((openCount ?? 0) >= GIG_LIMITS.maxOpen) {
      throw new Error(
        `Du hast schon ${GIG_LIMITS.maxOpen} offene Aufträge. Bitte schließe oder storniere einen, bevor du einen neuen veröffentlichst.`,
      );
    }
    const newKey = duplicateKey(data.title, cleanAddress, cleanPostalCode);
    // Adressen liegen in gig_locations (nur der Auftraggeber sieht seine eigenen).
    const recentLocations = await fetchGigLocations(supabase, (recent ?? []).map((g) => g.id));
    if (
      (recent ?? []).some((g) => {
        const loc = recentLocations.get(g.id);
        return duplicateKey(g.title, loc?.address ?? null, loc?.postalCode ?? null) === newKey;
      })
    ) {
      throw new Error("Diesen Auftrag hast du an dieser Adresse schon veröffentlicht. Bitte nutze den vorhandenen Auftrag.");
    }

    // Erst hier zählen: Wer vorher an einer Prüfung scheitert, hat nichts veröffentlicht.
    await enforceUserRateLimit(
      userId,
      "create_gig",
      GIG_LIMITS.perHour,
      3600,
      `Du kannst höchstens ${GIG_LIMITS.perHour} Aufträge pro Stunde veröffentlichen. Bitte versuche es in einer Stunde noch einmal.`,
    );
    try {
      await enforceUserRateLimit(
        userId,
        "create_gig_day",
        GIG_LIMITS.perDay,
        86400,
        `Du kannst höchstens ${GIG_LIMITS.perDay} Aufträge pro Tag veröffentlichen. Bitte versuche es morgen noch einmal.`,
      );
    } catch (e) {
      await releaseUserRateLimit(userId, "create_gig");
      throw e;
    }
    const uncount = async () => {
      await releaseUserRateLimit(userId, "create_gig");
      await releaseUserRateLimit(userId, "create_gig_day");
    };

    const { data: gig, error } = await supabase
      .from("gigs")
      .insert({
        customer_id: userId,
        title: data.title,
        description: data.description,
        service_type: data.serviceType,
        budget_cents: data.budgetCents,
        // address / postal_code leitet die Datenbank in die geschützte Tabelle gig_locations um.
        address: cleanAddress,
        postal_code: cleanPostalCode,
        district: data.district,
        scheduled_at: data.scheduledAt,
        duration_minutes: data.durationMinutes,
        allowed_age_groups: allowedAgeGroups,
        status: "open",
      })
      .select()
      .single();

    if (error) {
      // Zum Beispiel die fehlende Ausweisprüfung: Die lehnt erst die Datenbank ab.
      await uncount();
      throw rpcError(error);
    }

    const { error: confirmError } = await supabase.from("gig_safety_confirmations").insert({
      gig_id: gig.id,
      user_id: userId,
      text_version: GIG_SAFETY_VERSION,
    });
    if (confirmError) {
      // Ohne gespeicherte Bestätigung darf der Auftrag nicht stehen bleiben.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("gigs").delete().eq("id", gig.id);
      await uncount();
      throw confirmError;
    }
    return { gig };
  });

export interface DirectBookingInput {
  helperId: string;
  serviceType: string;
  description: string;
  address: string;
  scheduledAt: string;
  budgetCents: number;
}

/**
 * Kunde bucht einen Helfer direkt (aus "Helfer finden"), ohne vorheriges
 * Gebotsverfahren. Legt einen Gig mit status "pending_helper" an, damit er
 * dieselbe Annehmen/Ablehnen-Strecke durchläuft wie ein angenommenes Gebot
 * (siehe acceptBid in negotiations.functions.ts und respondToBooking in
 * service-listings.functions.ts).
 */
export const createDirectBookingRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(directBookingSchema, data))
  .handler(async ({ context, data }) => {
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "direct_booking", 20, 3600);
    const { supabase, userId } = context;

    if (data.helperId === userId) {
      throw new Error("Du kannst dich nicht selbst buchen.");
    }

    // Maßgebliche Prüfung auf dem Server mit echten Daten des Helfers: Helfer-Rolle, Konto-Status,
    // Urlaub, Eltern-Zustimmung (Jugendliche), Termin frei, Jugendschutz-Zeiten.
    const { assertBookable, BookingError } = await import("@/lib/server/booking.server");
    let info;
    try {
      info = await assertBookable(data.helperId, userId, data.scheduledAt);
    } catch (e) {
      if (e instanceof BookingError) throw new Error(e.message);
      throw e;
    }

    // Preis und Leistung kommen vom gebuchten Angebot des Helfers (nicht vom Browser).
    let serviceType: string = data.serviceType;
    let budgetCents = data.budgetCents;
    let title = `Buchungsanfrage: ${data.serviceType}`;
    let listingId: string | null = null;
    if (data.listingId) {
      const service = info.services.find((s) => s.listingId === data.listingId);
      if (!service) throw new Error("Dieses Angebot ist nicht (mehr) buchbar. Bitte lade die Seite neu.");
      serviceType = service.serviceType;
      budgetCents = service.priceCents;
      title = `Buchung: ${service.title}`;
      listingId = service.listingId;
    }

    // Adresse: nur Freiburg, Straße + Hausnummer + PLZ (PLZ aus dem Feld, der Adresse oder dem Profil)
    const { checkFreiburgAddress, describeAddressIssues, splitAddress } = await import("@/lib/address-rules");
    const { checkBookingContent } = await import("@/lib/gig-quality");
    let bookingPlz: string | null = data.postalCode ?? splitAddress(data.address).postalCode;
    if (!bookingPlz) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: me } = await supabaseAdmin.from("profiles").select("postal_code").eq("id", userId).maybeSingle();
      bookingPlz = me?.postal_code ?? null;
    }
    const addressCheck = checkFreiburgAddress(data.address, bookingPlz);
    if (!addressCheck.ok) throw new Error(describeAddressIssues(addressCheck));
    const noteIssues = checkBookingContent({ description: data.description, scheduledAt: data.scheduledAt, address: data.address });
    if (noteIssues.length > 0) throw new Error(noteIssues.map((i) => i.message).join(" "));

    const { data: gig, error } = await supabase
      .from("gigs")
      .insert({
        customer_id: userId,
        title,
        description: data.description || null,
        service_type: serviceType,
        budget_cents: budgetCents,
        address: addressCheck.normalizedAddress,
        postal_code: addressCheck.postalCode,
        district: data.district ?? null,
        scheduled_at: data.scheduledAt,
        duration_minutes: 60,
        assigned_helper_id: data.helperId,
        source_listing_id: listingId,
        status: "pending_helper",
      })
      .select()
      .single();

    if (error) throw rpcError(error);

    // Zahlungsvorgang wie bei Geboten und Angebots-Buchungen (vorher fehlte er bei Direktbuchungen).
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { PLATFORM_FEE_CUSTOMER_RATE, PLATFORM_FEE_HELPER_RATE } = await import("@/lib/platform-fees");
    const { error: escrowError } = await supabaseAdmin.from("escrow_transactions").insert({
      gig_id: gig.id,
      customer_id: userId,
      helper_id: data.helperId,
      bid_cents: budgetCents,
      customer_fee_cents: Math.round(budgetCents * PLATFORM_FEE_CUSTOMER_RATE),
      helper_fee_cents: Math.round(budgetCents * PLATFORM_FEE_HELPER_RATE),
      state: "pending",
    });
    if (escrowError) {
      await supabaseAdmin.from("gigs").delete().eq("id", gig.id);
      throw escrowError;
    }

    const { notifyUserByEmail } = await import("@/lib/server/notifications.server");
    const { emailTemplate, escapeHtml } = await import("@/lib/server/email.server");
    await notifyUserByEmail({
      userId: data.helperId,
      category: "gig_updates",
      subject: `Neue Buchungsanfrage: ${title}`,
      html: emailTemplate({
        heading: "Neue Buchungsanfrage erhalten",
        bodyLines: [
          `Ein Kunde möchte dich direkt für „${escapeHtml(title)}“ buchen (${new Date(data.scheduledAt).toLocaleString("de-DE", { dateStyle: "full", timeStyle: "short", timeZone: "Europe/Berlin" })}). Bitte bestätige oder lehne die Anfrage ab.`,
        ],
        ctaLabel: "Anfrage ansehen",
        ctaPath: "/dashboard",
      }),
      inApp: {
        title: "Neue Buchungsanfrage",
        body: `Ein Kunde möchte dich für „${title}“ buchen.`,
        link: "/dashboard",
      },
    });

    // Jugendliche: Die Eltern werden wie bei allen anderen Buchungswegen sofort gefragt.
    const { requestJobApprovalIfNeeded } = await import("@/lib/server/verification.server");
    return { gig, guardian: await requestJobApprovalIfNeeded(gig.id) };
  });

export interface GigReviewRef {
  id: string;
  direction: string;
}

/**
 * Lädt alle eigenen Gigs (als Customer)
 */
export const getMyGigs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data: gigs, error } = await supabase
      .from("gigs")
      .select(`${GIG_PUBLIC_COLUMNS}, cancelled_by, cancelled_at, reviews(id, direction)` as const)
      .eq("customer_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    // Der Auftraggeber sieht die Adresse seiner eigenen Aufträge (RLS auf gig_locations).
    const withLocations = await attachGigLocations(supabase, gigs ?? []);

    // Zahlungsstatus je Auftrag (Treuhand), damit die Oberfläche zeigen kann, ob die Zahlung schon freigegeben ist.
    const { inChunks, rowsOf } = await import("@/lib/chunks");
    const escrows = await inChunks(withLocations.map((g) => g.id), (ids) =>
      rowsOf(supabase.from("escrow_transactions").select("gig_id, state").in("gig_id", ids)),
    );
    const paymentByGig = new Map(escrows.map((e) => [e.gig_id, e.state as string]));

    // Offene Gebote: Nur bei ihnen ist der Kunde am Zug, nach einem Gegenangebot der Helfer.
    const offers = await inChunks(withLocations.filter((g) => g.status === "negotiating").map((g) => g.id), (ids) =>
      rowsOf(supabase.from("negotiations").select("gig_id").eq("status", "pending").in("gig_id", ids)),
    );
    const offersByGig = new Map<string, number>();
    for (const o of offers) offersByGig.set(o.gig_id, (offersByGig.get(o.gig_id) ?? 0) + 1);

    // Wann ein Helfer abgesprungen ist. Fehlt die Tabelle noch (Migration 20270101090000), gibt es nur diesen Hinweis nicht.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const openIds = withLocations.filter((g) => g.status === "open" || g.status === "negotiating").map((g) => g.id);
    const reopenings = await inChunks(openIds, (ids) =>
      rowsOf(supabaseAdmin.from("gig_reopenings").select("gig_id, reopened_at").in("gig_id", ids)),
    ).catch((e: unknown) => {
      console.error("[getMyGigs] gig_reopenings", e);
      return [];
    });
    const reopenedAt = new Map(reopenings.map((r) => [r.gig_id, r.reopened_at]));

    // Name des gewählten Helfers (für Bewertung, Nachrichten und die Anzeige in der Liste)
    const helperProfiles = await fetchProfilesByIds(
      supabase,
      withLocations.map((g) => g.assigned_helper_id),
    );

    return {
      gigs: withLocations.map(({ cancelled_by, ...g }) => ({
        ...g,
        // Wer sonst abgesagt hat, bleibt auf dem Server (z. B. Eltern eines Jugendlichen).
        cancelled_by_me: cancelled_by === userId,
        reviews: (Array.isArray(g.reviews)
          ? g.reviews
          : g.reviews && typeof g.reviews === "object" && "id" in g.reviews
            ? [g.reviews]
            : []) as GigReviewRef[],
        payment_state: paymentByGig.get(g.id) ?? null,
        pending_offers: offersByGig.get(g.id) ?? 0,
        helper_left_at: reopenedAt.get(g.id) ?? null,
        helper_name: g.assigned_helper_id ? (helperProfiles.get(g.assigned_helper_id)?.displayName ?? null) : null,
      })),
    };
  });

/**
 * Lädt alle offenen Gigs (als Helper)
 */
export const getAvailableGigs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;

    const { data: gigs, error } = await supabase
      .from("gigs")
      .select(GIG_PUBLIC_COLUMNS)
      .in("status", ["open", "negotiating"])
      .order("created_at", { ascending: false });

    if (error) throw error;

    const profiles = await fetchProfilesByIds(
      supabase,
      (gigs ?? []).map((gig) => gig.customer_id),
    );
    const gigsWithProfiles = (gigs ?? []).map((gig) => {
      const profile = profiles.get(gig.customer_id);
      return {
        ...gig,
        profiles: profile
          ? {
              id: profile.id,
              display_name: profile.displayName,
              // Nur die Stadt - die PLZ des Auftraggebers wird nie an Helfer geliefert.
              city: profile.city,
            }
          : null,
      };
    });

    return { gigs: gigsWithProfiles };
  });

/**
 * Lädt Details eines einzelnen Gigs
 */
export const getGigDetails = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(gigIdSchema, data))
  .handler(async ({ context, data }) => {
    const { supabase } = context;

    const { data: gigRow, error } = await supabase
      .from("gigs")
      .select(GIG_PUBLIC_COLUMNS)
      .eq("id", data.gigId)
      .single();

    if (error) throw error;

    // Adresse nur, wenn die Datenbank sie diesem Nutzer zeigt (Auftraggeber; zugewiesener Helfer nach der Annahme; Admin).
    const [gig] = await attachGigLocations(supabase, [gigRow]);
    const profiles = await fetchProfilesByIds(supabase, [gig.customer_id]);
    const profile = profiles.get(gig.customer_id);
    return {
      gig: {
        ...gig,
        profiles: profile
          ? {
              id: profile.id,
              display_name: profile.displayName,
              city: profile.city,
            }
          : null,
      },
    };
  });

/**
 * Schlägt ein Datum für einen existierenden Auftrag vor (Kunde)
 */
export const proposeGigDate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(proposeDateSchema, data))
  .handler(async ({ context, data }) => {
    // Jeder Vorschlag löst Mails an Helfer und ggf. Eltern aus
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "propose_date", 10, 3600);
    // Prüft Besitz, Zukunft und Status: Nach der Zusage lässt sich ein Termin nicht mehr einseitig verschieben.
    const { data: gig, error } = await context.supabase.rpc("propose_gig_date", {
      p_gig_id: data.gigId,
      p_scheduled_at: data.scheduledAt,
    });
    if (error || !gig) throw rpcError(error);

    if (gig.assigned_helper_id) {
      const { notifyUserByEmail } = await import("@/lib/server/notifications.server");
      const { emailTemplate, escapeHtml } = await import("@/lib/server/email.server");
      const when = new Date(data.scheduledAt).toLocaleString("de-DE", {
        dateStyle: "full",
        timeStyle: "short",
        timeZone: "Europe/Berlin",
      });
      await notifyUserByEmail({
        userId: gig.assigned_helper_id,
        category: "gig_updates",
        subject: `Termin für „${gig.title}“`,
        html: emailTemplate({
          heading: "Der Kunde hat einen Termin vorgeschlagen",
          bodyLines: [`„${escapeHtml(gig.title)}“: ${escapeHtml(when)}. Passt das nicht, melde dich bitte im Chat.`],
          ctaLabel: "Auftrag ansehen",
          ctaPath: "/gigs",
        }),
        inApp: { title: "Termin vorgeschlagen", body: `„${gig.title}“ – ${when}`, link: "/gigs" },
      });
    }

    // Neuer Termin: bei einem minderjährigen Helfer gehen die Eltern jetzt (erneut) um Freigabe an.
    const { requestJobApprovalIfNeeded } = await import("@/lib/server/verification.server");
    const guardian = gig.assigned_helper_id ? await requestJobApprovalIfNeeded(gig.id) : null;
    return { gig, guardian };
  });

/** Ergebnis von „Auftrag abschließen & Zahlung freigeben“ (siehe Migration 20261117000000_complete_gig_release.sql) */
export type CompleteGigPayout = "released" | "already_released" | "disputed" | "none";

/**
 * Schließt den Auftrag ab und gibt die Zahlung frei - in EINER Datenbank-Transaktion (Funktion complete_gig_and_release).
 * Vorher waren das drei getrennte Schritte; schlug der letzte fehl, blieb der Auftrag halb abgeschlossen.
 * Wiederholung ist ungefährlich: nichts wird doppelt gezählt, eine fehlende Freigabe wird nachgeholt.
 */
export const completeGig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(gigIdSchema, data))
  .handler(async ({ context, data }) => {
    const { supabase } = context;

    const { data: result, error } = await supabase.rpc("complete_gig_and_release", { p_gig_id: data.gigId });
    if (error) throw rpcError(error);
    const outcome = (result ?? {}) as { newly_completed?: boolean; payout?: CompleteGigPayout };
    const payout: CompleteGigPayout = outcome.payout ?? "none";
    const newlyCompleted = outcome.newly_completed === true;

    const { data: gig } = await supabase
      .from("gigs")
      .select("id, title, assigned_helper_id")
      .eq("id", data.gigId)
      .maybeSingle();

    // Benachrichtigung nur beim ersten Abschluss - nicht bei Wiederholungen
    if (newlyCompleted && gig?.assigned_helper_id) {
      try {
        const { notifyUserByEmail } = await import("@/lib/server/notifications.server");
        const { emailTemplate, escapeHtml } = await import("@/lib/server/email.server");
        const payoutLine =
          payout === "released"
            ? "Der Auftraggeber hat bestätigt, dass er dich bezahlt hat. Stimmt das nicht, melde dich bitte bei uns."
            : payout === "disputed"
              ? "Die Zahlung ist noch in Klärung."
              : "";
        await notifyUserByEmail({
          userId: gig.assigned_helper_id,
          category: "gig_updates",
          subject: `Auftrag „${gig.title}“ abgeschlossen`,
          html: emailTemplate({
            heading: "Auftrag abgeschlossen",
            bodyLines: [`Der Auftrag „${escapeHtml(gig.title)}“ wurde als abgeschlossen markiert. ${payoutLine}`.trim()],
            ctaLabel: "Zum Dashboard",
            ctaPath: "/dashboard",
          }),
          inApp: {
            title: "Auftrag abgeschlossen",
            body: `„${gig.title}“ wurde als abgeschlossen markiert.${payoutLine ? ` ${payoutLine}` : ""}`,
            link: "/dashboard",
          },
        });
      } catch (notifyError) {
        // Der Abschluss ist gespeichert; eine fehlgeschlagene Benachrichtigung darf ihn nicht als Fehler erscheinen lassen.
        console.error("completeGig: Benachrichtigung fehlgeschlagen", notifyError);
      }
    }

    return { gigId: data.gigId, status: "completed" as const, newlyCompleted, payout };
  });

export interface CancelGigInput {
  gigId: string;
  reason: string;
}

/**
 * Storniert einen laufenden Auftrag. Sowohl Kunde als auch zugewiesener
 * Helfer dürfen stornieren (Annahmen, da bisher nicht festgelegt):
 * - Keine zeitliche Frist (z.B. "nicht mehr < 2h vor Termin") - bewusst
 *   einfach gehalten, kann bei Bedarf später ergänzt werden.
 * - Ein Grund ist Pflicht, für Nachvollziehbarkeit im Streitfall.
 * - Auch offene Aufträge ohne Helfer kann der Kunde zurückziehen.
 * Prüfung, Zahlungseintrag, offene Gebote und das gebuchte Angebot erledigt die Datenbank in einem Schritt (cancel_gig).
 */
export const cancelGig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(cancelGigSchema, data))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;

    if (!data.reason?.trim()) {
      throw new Error("Bitte gib einen Grund für die Stornierung an.");
    }
    if (containsPrivateContact(data.reason) || containsStreetAddress(data.reason)) {
      throw new Error("Bitte keine Kontaktdaten und keine Adresse in den Grund schreiben.");
    }

    const { data: gig, error: gigError } = await supabase
      .from("gigs")
      .select("id, title, service_type, status, customer_id, assigned_helper_id, scheduled_at")
      .eq("id", data.gigId)
      .single();

    if (gigError || !gig) throw new Error("Auftrag nicht gefunden.");

    const isCustomer = gig.customer_id === userId;
    const isHelper = gig.assigned_helper_id === userId;
    if (!isCustomer && !isHelper) {
      throw new Error("Nicht berechtigt, diesen Auftrag zu stornieren.");
    }
    // Dieser Grund zählt beim Vertrauens-Schild des Helfers mit (lib/trust.ts).
    if (isCustomer && data.reason.trim() === NO_SHOW_REASON && !noShowPossible(gig)) {
      throw new Error("„Nicht gekommen“ lässt sich erst melden, wenn der Termin begonnen hat.");
    }
    // Wer hat auf einen noch offenen Auftrag geboten? Diese Helfer warten sonst vergeblich.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: openBids } = await supabaseAdmin
      .from("negotiations")
      .select("helper_id")
      .eq("gig_id", data.gigId)
      .in("status", ["pending", "countered"]);

    const { error: cancelError } = await supabase.rpc("cancel_gig", {
      p_gig_id: data.gigId,
      p_reason: data.reason.trim(),
    });
    if (cancelError) throw rpcError(cancelError);

    if (!gig.assigned_helper_id && openBids?.length) {
      const { notifyUserByEmail } = await import("@/lib/server/notifications.server");
      const { emailTemplate, escapeHtml } = await import("@/lib/server/email.server");
      for (const bid of openBids) {
        await notifyUserByEmail({
          userId: bid.helper_id,
          category: "bid_updates",
          subject: `Auftrag zurückgezogen: ${gig.title}`,
          html: emailTemplate({
            heading: "Der Auftrag wurde zurückgezogen",
            bodyLines: [`Der Auftraggeber hat „${escapeHtml(gig.title)}“ zurückgezogen. Dein Gebot ist damit erledigt.`],
            ctaLabel: "Weitere Aufträge finden",
            ctaPath: "/marketplace",
          }),
          inApp: { title: "Auftrag zurückgezogen", body: `„${gig.title}“ wurde vom Auftraggeber zurückgezogen.`, link: "/marketplace" },
        });
      }
    }

    const otherUserId = isCustomer ? gig.assigned_helper_id : gig.customer_id;
    if (otherUserId) {
      const { notifyUserByEmail } = await import("@/lib/server/notifications.server");
      const { emailTemplate, escapeHtml } = await import("@/lib/server/email.server");
      await notifyUserByEmail({
        userId: otherUserId,
        category: "gig_updates",
        subject: `Auftrag storniert: ${gig.title}`,
        html: emailTemplate({
          heading: "Ein Auftrag wurde storniert",
          bodyLines: [
            `„${escapeHtml(gig.title)}“ (${escapeHtml(gig.service_type)}) wurde von ${
              isCustomer ? "der Kundin/dem Kunden" : "der Helferin/dem Helfer"
            } storniert.`,
            `Grund: ${escapeHtml(data.reason.trim())}`,
          ],
          ctaLabel: "Details ansehen",
          ctaPath: "/dashboard",
        }),
        inApp: {
          title: "Auftrag storniert",
          body: `„${gig.title}“ wurde storniert. Grund: ${data.reason.trim()}`,
          link: "/dashboard",
        },
      });
    }

    // Ist der Helfer ein Jugendlicher, erfahren auch die Eltern von der Stornierung (egal von wem).
    if (gig.assigned_helper_id) {
      const { isYouthUser, notifyGuardiansAboutRefusal } = await import("@/lib/server/refusal.server");
      if (await isYouthUser(gig.assigned_helper_id)) {
        await notifyGuardiansAboutRefusal({
          childId: gig.assigned_helper_id,
          title: gig.title,
          by: isCustomer ? "customer" : "helper",
          kind: "cancel",
          reason: data.reason,
        });
      }
    }

    return { ok: true };
  });
