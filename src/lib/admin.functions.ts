import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { logAdminAction } from "@/lib/admin-audit";
import { requireAdminAuth } from "@/lib/admin-middleware";
import { berlinDateKey, berlinDayFrom } from "@/lib/berlin-time";
import { allRows, inChunks, rowsOf } from "@/lib/chunks";

const DAY = 86_400_000;

// ------------------------------------------------------------------
// Übersicht
// ------------------------------------------------------------------

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireAdminAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

    // Kennzahlen über alle Zeilen: seitenweise laden, sonst enden sie bei 1000.
    const [profiles, roles, gigs, escrow, auditRes, settingsRes] = await Promise.all([
      allRows((from, to) => db.from("profiles").select("id, created_at").order("id").range(from, to)),
      allRows((from, to) => db.from("user_roles").select("user_id, role").order("user_id").order("role").range(from, to)),
      allRows((from, to) => db.from("gigs").select("id, status, created_at").order("id").range(from, to)),
      allRows((from, to) =>
        db
          .from("escrow_transactions")
          .select("bid_cents, customer_fee_cents, helper_fee_cents, state, paid_out_at")
          .order("id")
          .range(from, to),
      ),
      db
        .from("admin_audit_log")
        .select("id, admin_id, action, target_type, target_id, created_at")
        .order("created_at", { ascending: false })
        .limit(10),
      db.from("admin_settings").select("key, value"),
    ]);

    if (auditRes.error) throw auditRes.error;
    if (settingsRes.error) throw settingsRes.error;

    const activeStatuses = new Set(["open", "negotiating", "pending_helper", "assigned", "in_progress"]);
    const activeGigs = gigs.filter((g) => activeStatuses.has(g.status)).length;
    const completedGigs = gigs.filter((g) => g.status === "completed").length;

    const gigStatusBreakdown = [
      "draft",
      "open",
      "negotiating",
      "pending_helper",
      "assigned",
      "in_progress",
      "completed",
      "cancelled",
    ].map((status) => ({
      status,
      count: gigs.filter((g) => g.status === status).length,
    }));

    const helperRoleSet = new Set(["helper_youth", "helper_adult", "helper_pro"]);
    const helperIds = new Set(roles.filter((r) => helperRoleSet.has(r.role)).map((r) => r.user_id));
    const customerIds = new Set(
      roles.filter((r) => r.role === "customer").map((r) => r.user_id),
    );

    const paidOut = escrow.filter((e) => e.state === "paid_out");
    const grossVolumeCents = paidOut.reduce((s, e) => s + e.bid_cents, 0);
    const platformFeesCents = paidOut.reduce(
      (s, e) => s + e.customer_fee_cents + e.helper_fee_cents,
      0,
    );
    const openDisputes = escrow.filter((e) => e.state === "disputed").length;

    // 14-Tage Buckets für Signups & neue Aufträge
    const now = new Date();
    const days = Array.from({ length: 14 }, (_, i) => berlinDayFrom(now, i - 13));
    const since = now.getTime() - 15 * DAY;
    const isRecent = (row: { created_at: string }) => new Date(row.created_at).getTime() >= since;
    const signupsByDay = new Map<string, number>();
    for (const p of profiles.filter(isRecent)) {
      const k = berlinDateKey(new Date(p.created_at));
      signupsByDay.set(k, (signupsByDay.get(k) ?? 0) + 1);
    }
    const gigsByDay = new Map<string, number>();
    for (const g of gigs.filter(isRecent)) {
      const k = berlinDateKey(new Date(g.created_at));
      gigsByDay.set(k, (gigsByDay.get(k) ?? 0) + 1);
    }
    const growthChart = days.map((d) => ({
      label: `${d.key.slice(8, 10)}.${d.key.slice(5, 7)}.`,
      signups: signupsByDay.get(d.key) ?? 0,
      gigs: gigsByDay.get(d.key) ?? 0,
    }));

    // Admin-Namen für's Audit-Log nachladen
    const auditRows = auditRes.data ?? [];
    const adminIds = Array.from(new Set(auditRows.flatMap((a) => a.admin_id ?? [])));
    const { data: adminProfiles } = adminIds.length
      ? await db.from("profiles").select("id, display_name").in("id", adminIds)
      : { data: [] as { id: string; display_name: string }[] };
    const adminNameById = new Map((adminProfiles ?? []).map((p) => [p.id, p.display_name]));

    const recentAuditLog = auditRows.map((a) => ({
      id: a.id,
      adminName: adminNameById.get(a.admin_id ?? "") ?? "—",
      action: a.action,
      targetType: a.target_type,
      targetId: a.target_id,
      createdAt: a.created_at,
    }));

    const settingsByKey = new Map((settingsRes.data ?? []).map((s) => [s.key, s.value]));

    return {
      kpis: {
        totalUsers: profiles.length,
        totalHelpers: helperIds.size,
        totalCustomers: customerIds.size,
        activeGigs,
        completedGigs,
        grossVolumeCents,
        platformFeesCents,
        openDisputes,
      },
      growthChart,
      gigStatusBreakdown,
      recentAuditLog,
      quickSettings: {
        maintenanceMode: Boolean(settingsByKey.get("maintenance_mode") ?? false),
        registrationEnabled: Boolean(settingsByKey.get("registration_enabled") ?? true),
      },
    };
  });

// ------------------------------------------------------------------
// Nutzer
// ------------------------------------------------------------------

export const getAdminUsers = createServerFn({ method: "GET" })
  .middleware([requireAdminAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

    // Alle Konten, sonst findet die Suche auf der Seite ältere Nutzer nie.
    const [profiles, roleRows, pendingRows] = await Promise.all([
      allRows((from, to) =>
        db
          .from("profiles")
          .select(
            "id, display_name, city, trust_score, verified_at, verification_method, business_name, ust_id, created_at",
          )
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      ),
      allRows((from, to) => db.from("user_roles").select("user_id, role").order("user_id").order("role").range(from, to)),
      allRows((from, to) =>
        db
          .from("verification_requests")
          .select("user_id, kind, guardian_email, documents, created_at")
          .eq("status", "pending")
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      ),
    ]);

    const rolesByUser = new Map<string, string[]>();
    for (const r of roleRows) {
      const list = rolesByUser.get(r.user_id) ?? [];
      list.push(r.role);
      rolesByUser.set(r.user_id, list);
    }

    // Kontakt- und Altersdaten Minderjähriger sind absichtlich nicht öffentlich.
    // Sie werden hier ausschließlich nach der Admin-Prüfung mit dem Service-Client
    // geladen und nur an den geschützten Admin-Bereich zurückgegeben.
    const youthIds = profiles
      .filter((p) => (rolesByUser.get(p.id) ?? []).includes("helper_youth"))
      .map((p) => p.id);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [privateRows, links] = await Promise.all([
      inChunks(youthIds, (ids) =>
        rowsOf(supabaseAdmin.from("profile_private").select("id, birthdate, guardian_email").in("id", ids)),
      ),
      inChunks(youthIds, (ids) =>
        rowsOf(
          supabaseAdmin
            .from("guardian_links")
            .select("child_id, guardian_user_id, invited_email, status, created_at")
            .in("child_id", ids)
            .in("status", ["invited", "active"])
            .order("created_at", { ascending: false }),
        ),
      ),
    ]);

    const privateByUser = new Map(privateRows.map((p) => [p.id, p]));
    type GuardianLink = {
      child_id: string;
      guardian_user_id: string | null;
      invited_email: string | null;
      status: string;
    };
    const linkByChild = new Map<string, GuardianLink>();
    for (const link of links) {
      if (!linkByChild.has(link.child_id)) linkByChild.set(link.child_id, link);
    }

    const guardianIds = [...new Set(links.flatMap((link) => (link.guardian_user_id ? [link.guardian_user_id] : [])))];
    const guardianProfiles = await inChunks(guardianIds, (ids) =>
      rowsOf(supabaseAdmin.from("profiles").select("id, display_name").in("id", ids)),
    );
    const guardianNameById = new Map(guardianProfiles.map((p) => [p.id, p.display_name]));

    // Die Login-Adressen liegen ausschließlich in auth.users. Sie werden nur für
    // Jugendkonten und zugehörige Elternkonten in den Admin-Abgleich geladen.
    const relevantAuthIds = [...new Set([...youthIds, ...guardianIds])];
    const authEmailById = new Map<string, string | null>();
    for (let page = 1; ; page++) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      for (const user of data.users) authEmailById.set(user.id, user.email ?? null);
      if (data.users.length < 1000) break;
    }
    const missingAuthIds = relevantAuthIds.filter((id) => !authEmailById.has(id));
    const missingAuthUsers = await Promise.all(
      missingAuthIds.map(async (id) => ({ id, ...(await supabaseAdmin.auth.admin.getUserById(id)) })),
    );
    for (const result of missingAuthUsers) {
      if (result.error) throw result.error;
      authEmailById.set(result.id, result.data.user?.email ?? null);
    }

    type YouthRequestSnapshot = {
      guardianName?: string;
      guardianEmail?: string;
      childBirthdate?: string;
      guardianAccount?: { name: string | null; email: string | null } | null;
    };
    const pendingByUser = new Map<string, "identity" | "youth_documents">();
    const youthRequestByUser = new Map<
      string,
      { guardianEmail: string | null; snapshot: YouthRequestSnapshot }
    >();
    for (const r of pendingRows) {
      if (r.kind !== "identity" && r.kind !== "youth_documents") continue;
      if (!pendingByUser.has(r.user_id)) pendingByUser.set(r.user_id, r.kind);
      if (r.kind === "youth_documents" && !youthRequestByUser.has(r.user_id)) {
        youthRequestByUser.set(r.user_id, {
          guardianEmail: r.guardian_email,
          snapshot: (r.documents ?? {}) as YouthRequestSnapshot,
        });
      }
    }

    return {
      users: profiles.map((p) => {
        const roles = rolesByUser.get(p.id) ?? [];
        const isYouth = roles.includes("helper_youth");
        const privateProfile = privateByUser.get(p.id);
        const link = linkByChild.get(p.id);
        const request = youthRequestByUser.get(p.id);
        const snapshot = request?.snapshot;

        return {
          id: p.id,
          displayName: p.display_name,
          city: p.city,
          trustScore: p.trust_score,
          verifiedAt: p.verified_at,
          verificationMethod: p.verification_method ?? null,
          pendingVerification: pendingByUser.get(p.id) ?? null,
          businessName: p.business_name,
          ustId: p.ust_id,
          createdAt: p.created_at,
          roles,
          youthDetails: isYouth
            ? {
                childEmail: authEmailById.get(p.id) ?? null,
                birthdate: snapshot?.childBirthdate ?? privateProfile?.birthdate ?? null,
                guardianName: snapshot?.guardianName ?? null,
                guardianEmail:
                  request?.guardianEmail ??
                  snapshot?.guardianEmail ??
                  privateProfile?.guardian_email ??
                  link?.invited_email ??
                  null,
                guardianAccountName:
                  (link?.guardian_user_id
                    ? guardianNameById.get(link.guardian_user_id)?.trim()
                    : undefined) ??
                  snapshot?.guardianAccount?.name ??
                  null,
                guardianAccountEmail:
                  (link?.guardian_user_id
                    ? authEmailById.get(link.guardian_user_id)
                    : undefined) ??
                  link?.invited_email ??
                  snapshot?.guardianAccount?.email ??
                  null,
                guardianLinkState: link?.status ?? null,
              }
            : null,
        };
      }),
    };
  });

export const setUserVerified = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) =>
    z.object({ userId: z.string().uuid(), verified: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const nowIso = new Date().toISOString();
    // „Identität geprüft“ darf nur an Konten stehen, deren Ausweis wirklich geprüft wurde. Ein Klick in der
    // Nutzerliste reicht dafür nicht, sonst wäre die Aussage falsch (und die Prüfung nicht belegbar).
    if (data.verified) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: result } = await supabaseAdmin
        .from("verification_results")
        .select("status")
        .eq("user_id", data.userId)
        .maybeSingle();
      if (result?.status !== "verified") {
        throw new Error("Bitte prüfe zuerst den Ausweis unter „Ausweisprüfung“ bzw. „Jugend-Prüfung“.");
      }
      // Liegt schon ein neuer Ausweis vor, zählt nur dessen Prüfung. Sonst wäre er hier ungesehen mit freigegeben.
      const { data: waiting, error: waitingError } = await supabaseAdmin
        .from("verification_requests")
        .select("id")
        .eq("user_id", data.userId)
        .eq("kind", "identity")
        .eq("status", "pending")
        .limit(1);
      if (waitingError) throw waitingError;
      if (waiting?.length) throw new Error("Es liegt ein neuer Ausweis vor. Bitte prüfe ihn unter „Ausweisprüfung“ bzw. „Jugend-Prüfung“.");
    }
    const { error } = await db
      .from("profiles")
      .update({
        verified_at: data.verified ? nowIso : null,
        verification_method: data.verified ? "admin_review" : null,
      })
      .eq("id", data.userId);
    if (error) throw error;
    // Zurückgenommen heißt: neu prüfen. Bliebe das alte Ergebnis stehen, käme das Konto mit einem Klick ohne neuen Ausweis zurück.
    if (!data.verified) {
      const { error: resultError } = await db
        .from("verification_results")
        .update({ status: "reverification_required" })
        .eq("user_id", data.userId)
        .eq("status", "verified");
      if (resultError) throw resultError;
    }

    await logAdminAction(context.supabase, data.verified ? "user.verify" : "user.unverify", "user", data.userId, null);

    return { ok: true };
  });

export const adjustTrustScore = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) =>
    z
      .object({ userId: z.string().uuid(), delta: z.number().int().min(-100).max(100) })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: profile, error: readErr } = await db
      .from("profiles")
      .select("trust_score")
      .eq("id", data.userId)
      .maybeSingle();
    if (readErr) throw readErr;

    const nextScore = Math.max(0, Math.min(100, (profile?.trust_score ?? 50) + data.delta));
    const { error } = await db
      .from("profiles")
      .update({ trust_score: nextScore })
      .eq("id", data.userId);
    if (error) throw error;

    await logAdminAction(context.supabase, "user.adjust_trust_score", "user", data.userId, { delta: data.delta, next_score: nextScore });

    return { ok: true, trustScore: nextScore };
  });

/**
 * Löscht ein Nutzerprofil vollständig (auth.users → Cascade auf profiles & Co.).
 * Speichert vorher den Löschgrund im account_deletion_log.
 */
export const deleteAdminUser = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        reason: z
          .string()
          .trim()
          .min(3, "Bitte einen kurzen Löschgrund angeben.")
          .max(500),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { userId: adminId } = context;
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

    if (data.userId === adminId) {
      throw new Error("Du kannst dein eigenes Admin-Konto hier nicht löschen.");
    }

    const { data: targetRoles, error: rolesError } = await db
      .from("user_roles")
      .select("role")
      .eq("user_id", data.userId);
    if (rolesError) throw rolesError;
    if ((targetRoles ?? []).some((r) => r.role === "admin")) {
      throw new Error("Andere Admin-Konten können nicht gelöscht werden.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("display_name")
      .eq("id", data.userId)
      .maybeSingle();

    let email: string | null = null;
    const authUser = await supabaseAdmin.auth.admin.getUserById(data.userId);
    if (!authUser.error) email = authUser.data.user?.email ?? null;

    const roles = (targetRoles ?? []).map((r) => r.role);

    const { error: logErr } = await supabaseAdmin.from("account_deletion_log").insert({
      deleted_user_id: data.userId,
      deleted_by: adminId,
      initiator: "admin",
      reason: data.reason,
      display_name: profile?.display_name ?? null,
      email,
      roles,
    });
    if (logErr) throw logErr;

    await logAdminAction(context.supabase, "user.delete", "user", data.userId, { reason: data.reason });

    const { settleGigsBeforeDeletion } = await import("@/lib/server/account-gigs.server");
    const notifyHelpers = await settleGigsBeforeDeletion(data.userId);
    const { endAllGuardianLinks } = await import("@/lib/server/guardian.server");
    await endAllGuardianLinks(data.userId);
    const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (delErr) throw delErr;
    await notifyHelpers();
    const { removeUserFiles } = await import("@/lib/server/user-files.server");
    await removeUserFiles(data.userId);

    return { ok: true };
  });

// ------------------------------------------------------------------
// Aufträge
// ------------------------------------------------------------------

/** So viele Aufträge zeigt die Liste je Statusfilter höchstens. */
const GIG_LIST_LIMIT = 500;

export const getAdminGigs = createServerFn({ method: "GET" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) =>
    z
      .object({
        status: z
          .enum([
            "all",
            "draft",
            "open",
            "negotiating",
            "pending_helper",
            "assigned",
            "in_progress",
            "completed",
            "cancelled",
          ])
          .default("all"),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

    let query = db
      .from("gigs")
      .select(
        "id, title, service_type, budget_cents, status, customer_id, assigned_helper_id, scheduled_at, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(GIG_LIST_LIMIT);
    if (data.status !== "all") query = query.eq("status", data.status);

    const rows = await rowsOf(query);
    const userIds = rows.flatMap((g) => (g.assigned_helper_id ? [g.customer_id, g.assigned_helper_id] : [g.customer_id]));
    const gigIds = rows.map((g) => g.id);

    const [profiles, negotiations, escrows] = await Promise.all([
      inChunks(userIds, (ids) => rowsOf(db.from("profiles").select("id, display_name").in("id", ids))),
      inChunks(gigIds, (ids) =>
        allRows((from, to) => db.from("negotiations").select("gig_id").in("gig_id", ids).order("id").range(from, to)),
      ),
      inChunks(gigIds, (ids) => rowsOf(db.from("escrow_transactions").select("gig_id, state").in("gig_id", ids))),
    ]);

    const nameById = new Map(profiles.map((p) => [p.id, p.display_name]));
    const negotiationCountByGig = new Map<string, number>();
    for (const n of negotiations) {
      negotiationCountByGig.set(n.gig_id, (negotiationCountByGig.get(n.gig_id) ?? 0) + 1);
    }
    const escrowStateByGig = new Map(escrows.map((e) => [e.gig_id, e.state]));

    return {
      truncated: rows.length === GIG_LIST_LIMIT,
      gigs: rows.map((g) => ({
        id: g.id,
        title: g.title,
        serviceType: g.service_type,
        budgetCents: g.budget_cents,
        status: g.status,
        customerName: nameById.get(g.customer_id) ?? "—",
        helperName: g.assigned_helper_id ? (nameById.get(g.assigned_helper_id) ?? "—") : null,
        scheduledAt: g.scheduled_at,
        createdAt: g.created_at,
        negotiationCount: negotiationCountByGig.get(g.id) ?? 0,
        escrowState: escrowStateByGig.get(g.id) ?? null,
      })),
    };
  });

// ------------------------------------------------------------------
// Einstellungen
// ------------------------------------------------------------------

/** Einstellungen, die wirklich etwas bewirken. Weitere Zeilen der Tabelle (Gebühren, PStTG) wertet niemand aus. */
const SETTING_SCHEMAS = {
  maintenance_mode: z.boolean(),
  registration_enabled: z.boolean(),
  max_gig_budget_cents: z.number().int().min(100).max(5_000_000),
} as const;
type SettingKey = keyof typeof SETTING_SCHEMAS;
const SETTING_KEYS = Object.keys(SETTING_SCHEMAS) as [SettingKey, ...SettingKey[]];

export const getAdminSettings = createServerFn({ method: "GET" })
  .middleware([requireAdminAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data, error } = await db
      .from("admin_settings")
      .select("key, value, description, updated_at")
      .in("key", SETTING_KEYS)
      .order("key", { ascending: true });
    if (error) throw error;
    return { settings: data ?? [] };
  });

const settingValueSchema = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);

export const updateAdminSetting = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) =>
    z.object({ key: z.enum(SETTING_KEYS), value: settingValueSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const parsed = SETTING_SCHEMAS[data.key].safeParse(data.value);
    if (!parsed.success) {
      throw new Error(
        data.key === "max_gig_budget_cents" ? "Bitte gib einen Betrag zwischen 1 € und 50.000 € an." : "Dieser Wert ist nicht möglich.",
      );
    }
    const { error } = await db
      .from("admin_settings")
      .update({ value: parsed.data })
      .eq("key", data.key);
    if (error) throw error;

    await logAdminAction(context.supabase, "setting.update", "setting", null, { key: data.key, value: data.value });
    const { clearSettingsCache } = await import("@/lib/server/app-status.server");
    clearSettingsCache();

    return { ok: true };
  });

// ------------------------------------------------------------------
// Audit-Log
// ------------------------------------------------------------------

export const getAdminAuditLog = createServerFn({ method: "GET" })
  .middleware([requireAdminAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data, error } = await db
      .from("admin_audit_log")
      .select("id, admin_id, action, target_type, target_id, metadata, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;

    const rows = data ?? [];
    const adminIds = Array.from(new Set(rows.flatMap((r) => r.admin_id ?? [])));
    const { data: admins } = adminIds.length
      ? await db.from("profiles").select("id, display_name").in("id", adminIds)
      : { data: [] as { id: string; display_name: string }[] };
    const nameById = new Map((admins ?? []).map((p) => [p.id, p.display_name]));

    return {
      entries: rows.map((r) => ({
        id: r.id,
        adminName: nameById.get(r.admin_id ?? "") ?? "—",
        action: r.action,
        targetType: r.target_type,
        targetId: r.target_id,
        metadata: r.metadata,
        createdAt: r.created_at,
      })),
    };
  });
