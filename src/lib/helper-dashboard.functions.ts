import { onVacation } from "@/lib/vacation";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { allRows } from "@/lib/chunks";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { attachGigLocations, fetchGigLocations, GIG_PUBLIC_COLUMNS } from "@/lib/gig-location";
import { berlinDayFrom, berlinParts, berlinWallTimeToDate } from "@/lib/berlin-time";
import { monthlyEarnings, pendingPayoutCents } from "@/lib/helper-dashboard-data";
import { isActiveStatus } from "@/lib/gig-status";


export const getHelperDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    // Jahr der Verdienst-Statistik nach deutscher Ortszeit (passt zur Datenbank-Funktion complete_gig_and_release)
    const year = berlinParts(new Date()).year;

    const [
      profileRes,
      privateRes,
      gigsRes,
      pendingGigsRes,
      escrow,
      reviewsRes,
      earningsRes,
      agendaRes,
      completedRes,
      cancelledRes,
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "display_name, available_today, vacation_mode, vacation_return_date",
        )
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("profile_private")
        .select("birthdate")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("gigs")
        .select(
          "id, title, service_type, description, budget_cents, district, scheduled_at, status, customer_id",
        )
        .eq("assigned_helper_id", userId)
        .order("scheduled_at", { ascending: false, nullsFirst: false })
        .limit(20),
      supabase
        .from("gigs")
        .select(
          "id, title, service_type, budget_cents, district, scheduled_at, status, customer_id, created_at",
        )
        .eq("assigned_helper_id", userId)
        .eq("status", "pending_helper")
        .order("created_at", { ascending: false }),
      // Alle Zahlungen: Offene Beträge und Monatssummen wären sonst bei vielen Aufträgen zu klein.
      allRows((from, to) =>
        supabase
          .from("escrow_transactions")
          .select(
            "id, gig_id, bid_cents, helper_fee_cents, state, paid_out_at, created_at",
          )
          .eq("helper_id", userId)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      ),
      supabase.from("reviews").select("rating").eq("helper_id", userId).eq("direction", "customer_to_helper"),
      supabase
        .from("earnings_tracker")
        .select("tx_count, gross_cents, payouts_locked")
        .eq("helper_id", userId)
        .eq("year", year)
        .maybeSingle(),
      // Bestätigte und laufende Einsätze, der nächste zuerst. Bewusst eigene Abfrage: Die Liste "letzte Aufträge"
      // ist nach Datum absteigend und würde bei vielen Terminen gerade die nächsten abschneiden.
      supabase
        .from("gigs")
        .select(
          "id, title, service_type, description, budget_cents, district, scheduled_at, status, customer_id",
        )
        .eq("assigned_helper_id", userId)
        .in("status", ["assigned", "in_progress"])
        .order("scheduled_at", { ascending: true, nullsFirst: false })
        .limit(20),
      // Kennzahlen über alle Aufträge zählen, nicht nur über die 20 geladenen.
      supabase
        .from("gigs")
        .select("id", { count: "exact", head: true })
        .eq("assigned_helper_id", userId)
        .eq("status", "completed"),
      supabase
        .from("gigs")
        .select("id", { count: "exact", head: true })
        .eq("assigned_helper_id", userId)
        .eq("status", "cancelled"),
    ]);

    if (profileRes.error) throw profileRes.error;
    if (privateRes.error) throw privateRes.error;
    if (gigsRes.error) throw gigsRes.error;
    if (pendingGigsRes.error) throw pendingGigsRes.error;
    if (reviewsRes.error) throw reviewsRes.error;
    if (earningsRes.error) throw earningsRes.error;
    if (agendaRes.error) throw agendaRes.error;
    if (completedRes.error) throw completedRes.error;
    if (cancelledRes.error) throw cancelledRes.error;

    const gigs = gigsRes.data ?? [];
    const pendingGigs = pendingGigsRes.data ?? [];
    const agenda = agendaRes.data ?? [];
    const reviews = reviewsRes.data ?? [];

    // Genaue Adresse: nur für Aufträge, die der Helfer angenommen hat (Status assigned / in_progress).
    // Für Buchungsanfragen (pending_helper) liefert die Datenbank bewusst keine Adresse - dort nur der Stadtteil.
    const locations = await fetchGigLocations(supabase, [
      ...new Set([
        ...gigs.slice(0, 8).map((g) => g.id),
        ...agenda.map((g) => g.id),
        ...pendingGigs.map((g) => g.id),
      ]),
    ]);

    const customerIds = Array.from(
      new Set([
        ...gigs.map((g) => g.customer_id),
        ...agenda.map((g) => g.customer_id),
        ...pendingGigs.map((g) => g.customer_id),
      ]),
    );
    const { data: customerProfiles } = customerIds.length
      ? await supabase
          .from("profiles")
          .select("id, display_name")
          .in("id", customerIds)
      : { data: [] as { id: string; display_name: string }[] };
    const nameById = new Map(
      (customerProfiles ?? []).map((p) => [p.id, p.display_name]),
    );

    const completedCount = completedRes.count ?? 0;
    const finishedCount = completedCount + (cancelledRes.count ?? 0);
    const completionRate = finishedCount > 0 ? completedCount / finishedCount : null;

    const ratingCount = reviews.length;
    const avgRating =
      ratingCount > 0
        ? reviews.reduce((s, r) => s + r.rating, 0) / ratingCount
        : null;

    const paidOut = escrow.filter(
      (e) => e.state === "paid_out" && e.paid_out_at,
    );
    const netCentsOf = (e: (typeof escrow)[number]) =>
      e.bid_cents - e.helper_fee_cents;

    const now = Date.now();
    const dayStartAt = (offset: number) => {
      const day = berlinDayFrom(new Date(now), offset);
      return berlinWallTimeToDate(day.year, day.month, day.day, 0, 0).getTime();
    };
    const paidBetween = (from: number, to: number) =>
      paidOut
        .filter((e) => {
          const t = new Date(e.paid_out_at!).getTime();
          return t >= from && t < to;
        })
        .reduce((s, e) => s + netCentsOf(e), 0);
    // Dieselben sieben Kalendertage wie im Diagramm, damit Summe und Trend dazu passen
    const last7Total = paidBetween(dayStartAt(-6), dayStartAt(1));
    const prev7Total = paidBetween(dayStartAt(-13), dayStartAt(-6));

    const dayLabels = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
    // Letzte 7 Tage nach deutscher Ortszeit (Tagesgrenze = Mitternacht in Deutschland, nicht in UTC)
    const chart = Array.from({ length: 7 }, (_, i) => {
      const day = berlinDayFrom(new Date(now), -(6 - i));
      const cents = paidBetween(dayStartAt(i - 6), dayStartAt(i - 5));
      return {
        label: dayLabels[day.isoWeekday % 7],
        euros: cents / 100,
      };
    });

    const tracker = earningsRes.data ?? {
      tx_count: 0,
      gross_cents: 0,
      payouts_locked: false,
    };
    // Neueste Treuhand-Zahlung je Auftrag (escrow ist nach Erstellung absteigend sortiert)
    const paymentStateByGig = new Map<string, string>();
    for (const e of escrow) {
      if (!paymentStateByGig.has(e.gig_id)) paymentStateByGig.set(e.gig_id, e.state);
    }

    const recentGigs = gigs.slice(0, 8).map((g) => ({
      id: g.id,
      title: g.title,
      serviceType: g.service_type,
      description: g.description,
      budgetCents: g.budget_cents,
      address: locations.get(g.id)?.address ?? null,
      district: g.district,
      scheduledAt: g.scheduled_at,
      status: g.status,
      paymentState: paymentStateByGig.get(g.id) ?? null,
      customerId: g.customer_id,
      customerName: nameById.get(g.customer_id) ?? "—",
    }));

    const agendaJobs = agenda.map((g) => ({
      id: g.id,
      title: g.title,
      serviceType: g.service_type,
      description: g.description,
      budgetCents: g.budget_cents,
      address: locations.get(g.id)?.address ?? null,
      district: g.district,
      scheduledAt: g.scheduled_at,
      status: g.status,
      customerName: nameById.get(g.customer_id) ?? "—",
    }));

    const pendingBookings = pendingGigs.map((g) => ({
      id: g.id,
      title: g.title,
      serviceType: g.service_type,
      budgetCents: g.budget_cents,
      address: locations.get(g.id)?.address ?? null,
      district: g.district,
      scheduledAt: g.scheduled_at,
      status: g.status,
      customerId: g.customer_id,
      customerName: nameById.get(g.customer_id) ?? "—",
      createdAt: g.created_at,
    }));

    const vacationReturnDate = profileRes.data?.vacation_return_date ?? null;
    const vacationMode = !!profileRes.data && onVacation(profileRes.data);
    const vacationExpired = !!profileRes.data?.vacation_mode && !vacationMode;

    if (vacationExpired) {
      await supabase
        .from("profiles")
        .update({ vacation_mode: false, vacation_return_date: null })
        .eq("id", userId);
    }

    return {
      profile: {
        displayName: profileRes.data?.display_name ?? "",
        availableToday: profileRes.data?.available_today ?? false,
        vacationMode,
        vacationReturnDate: vacationExpired ? null : vacationReturnDate,
        birthdate: privateRes.data?.birthdate ?? null,
      },
      stats: {
        earningsLast7Cents: last7Total,
        earningsPrev7Cents: prev7Total,
        pendingPayoutCents: pendingPayoutCents(escrow),
        earningsTrendPct:
          prev7Total > 0
            ? ((last7Total - prev7Total) / prev7Total) * 100
            : null,
        completionRate,
        completedCount,
        finishedCount,
        avgRating,
        ratingCount,
      },
      chart,
      // Verdienst je Monat (letzte 6 Monate)
      earningsMonths: monthlyEarnings(escrow, new Date(now), 6),
      recentGigs,
      agenda: agendaJobs,
      pendingBookings,
    };
  });

export const setAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ availableToday: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({ available_today: data.availableToday })
      .eq("id", context.userId);
    if (error) throw error;
    return { ok: true };
  });

export const setVacationMode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        vacationMode: z.boolean(),
        returnDate: z.string().date().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const update: {
      vacation_mode: boolean;
      vacation_return_date: string | null;
      available_today?: boolean;
    } = {
      vacation_mode: data.vacationMode,
      vacation_return_date: data.vacationMode
        ? (data.returnDate ?? null)
        : null,
    };
    if (data.vacationMode) update.available_today = false;

    const { error } = await context.supabase
      .from("profiles")
      .update(update)
      .eq("id", context.userId);
    if (error) throw error;

    return { ok: true };
  });

/**
 * Alle Aufträge des Helfers - in der Schreibweise, die die Seite "Aufträge" liest (camelCase).
 * Vorher kamen hier die rohen Datenbank-Felder (budget_cents ...) an, die Seite las aber budgetCents/scheduledAt/customerId:
 * Beträge und Termine blieben leer, und "Annehmen" schickte keine Kunden-ID mit (der Chat mit dem Kunden startete nicht).
 */
export const getHelperGigs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data: gigRows, error } = await supabase
      .from("gigs")
      .select(`${GIG_PUBLIC_COLUMNS}, cancelled_by, cancelled_at` as const)
      .eq("assigned_helper_id", userId)
      .order("updated_at", { ascending: false })
      .limit(300);

    if (error) throw error;
    // Adresse nur für angenommene Aufträge (RLS auf gig_locations), sonst null.
    const gigs = await attachGigLocations(supabase, gigRows ?? []);

    const customerIds = Array.from(new Set(gigs.map((g) => g.customer_id)));
    const { data: customerProfiles } = customerIds.length
      ? await supabase
          .from("profiles")
          .select("id, display_name")
          .in("id", customerIds)
      : { data: [] as { id: string; display_name: string }[] };
    const nameById = new Map(
      (customerProfiles ?? []).map((p) => [p.id, p.display_name]),
    );

    // Zahlungsstatus je Auftrag (Treuhand)
    const { data: escrowRows } = await supabase
      .from("escrow_transactions")
      .select("gig_id, state")
      .in("gig_id", gigs.map((g) => g.id));
    const paymentByGig = new Map((escrowRows ?? []).map((e) => [e.gig_id, String(e.state)]));

    const rows = gigs.map((g) => ({
      id: g.id,
      title: g.title,
      description: g.description,
      serviceType: g.service_type,
      budgetCents: g.budget_cents,
      scheduledAt: g.scheduled_at,
      durationMinutes: g.duration_minutes,
      status: g.status,
      customerId: g.customer_id,
      customerName: nameById.get(g.customer_id) ?? "—",
      address: g.address,
      district: g.district,
      paymentState: paymentByGig.get(g.id) ?? null,
      updatedAt: g.updated_at,
      // Nur gesetzt, wenn ein Termin abgesagt wurde. Eine abgelehnte Anfrage hat keinen Zeitpunkt.
      cancelledAt: g.cancelled_at,
      // Wer sonst abgesagt hat, bleibt auf dem Server.
      cancelledByMe: g.cancelled_by === userId,
    }));

    // Was auf dich wartet zuerst, dann anstehende Aufträge nach Termin, dann der Verlauf (neueste zuerst)
    const rank = (r: (typeof rows)[number]) =>
      r.status === "pending_helper" ? 0 : isActiveStatus(r.status) ? 1 : 2;
    return rows.sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      if (ra === 1) return (a.scheduledAt ?? "9999") < (b.scheduledAt ?? "9999") ? -1 : 1;
      return a.updatedAt < b.updatedAt ? 1 : -1;
    });
  });
