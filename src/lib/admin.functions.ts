import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdminAuth } from "@/lib/admin-middleware";

const DAY = 86_400_000;

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10); // YYYY-MM-DD
}

// ------------------------------------------------------------------
// Übersicht
// ------------------------------------------------------------------

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireAdminAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const since14 = new Date(Date.now() - 14 * DAY).toISOString();

    const [
      profilesRes,
      rolesRes,
      gigsRes,
      escrowRes,
      auditRes,
      settingsRes,
      recentProfilesRes,
      recentGigsRes,
    ] = await Promise.all([
      db.from("profiles").select("id, created_at"),
      db.from("user_roles").select("user_id, role"),
      db.from("gigs").select("id, status, created_at"),
      db
        .from("escrow_transactions")
        .select("bid_cents, customer_fee_cents, helper_fee_cents, state, paid_out_at"),
      db
        .from("admin_audit_log")
        .select("id, admin_id, action, target_type, target_id, created_at")
        .order("created_at", { ascending: false })
        .limit(10),
      db.from("admin_settings").select("key, value"),
      db.from("profiles").select("id, created_at").gte("created_at", since14),
      db.from("gigs").select("id, created_at").gte("created_at", since14),
    ]);

    if (profilesRes.error) throw profilesRes.error;
    if (rolesRes.error) throw rolesRes.error;
    if (gigsRes.error) throw gigsRes.error;
    if (escrowRes.error) throw escrowRes.error;
    if (auditRes.error) throw auditRes.error;
    if (settingsRes.error) throw settingsRes.error;
    if (recentProfilesRes.error) throw recentProfilesRes.error;
    if (recentGigsRes.error) throw recentGigsRes.error;

    const gigs = gigsRes.data ?? [];
    const roles = rolesRes.data ?? [];
    const escrow = escrowRes.data ?? [];

    const activeStatuses = new Set(["open", "negotiating", "assigned", "in_progress"]);
    const activeGigs = gigs.filter((g) => activeStatuses.has(g.status)).length;
    const completedGigs = gigs.filter((g) => g.status === "completed").length;

    const gigStatusBreakdown = [
      "draft",
      "open",
      "negotiating",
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
    const dayLabels = Array.from({ length: 14 }, (_, i) => {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - (13 - i));
      return d;
    });
    const signupsByDay = new Map<string, number>();
    for (const p of recentProfilesRes.data ?? []) {
      const k = dayKey(new Date(p.created_at));
      signupsByDay.set(k, (signupsByDay.get(k) ?? 0) + 1);
    }
    const gigsByDay = new Map<string, number>();
    for (const g of recentGigsRes.data ?? []) {
      const k = dayKey(new Date(g.created_at));
      gigsByDay.set(k, (gigsByDay.get(k) ?? 0) + 1);
    }
    const growthChart = dayLabels.map((d) => {
      const k = dayKey(d);
      return {
        label: d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" }),
        signups: signupsByDay.get(k) ?? 0,
        gigs: gigsByDay.get(k) ?? 0,
      };
    });

    // Admin-Namen für's Audit-Log nachladen
    const auditRows = auditRes.data ?? [];
    const adminIds = Array.from(new Set(auditRows.map((a) => a.admin_id)));
    const { data: adminProfiles } = adminIds.length
      ? await db.from("profiles").select("id, display_name").in("id", adminIds)
      : { data: [] as { id: string; display_name: string }[] };
    const adminNameById = new Map((adminProfiles ?? []).map((p) => [p.id, p.display_name]));

    const recentAuditLog = auditRows.map((a) => ({
      id: a.id,
      adminName: adminNameById.get(a.admin_id) ?? "—",
      action: a.action,
      targetType: a.target_type,
      targetId: a.target_id,
      createdAt: a.created_at,
    }));

    const settingsByKey = new Map((settingsRes.data ?? []).map((s) => [s.key, s.value]));

    return {
      kpis: {
        totalUsers: (profilesRes.data ?? []).length,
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

    const [profilesRes, rolesRes, pendingRes] = await Promise.all([
      db
        .from("profiles")
        .select(
          "id, display_name, city, trust_score, verified_at, verification_method, business_name, ust_id, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(200),
      db.from("user_roles").select("user_id, role"),
      db
        .from("verification_requests")
        .select("user_id, kind, guardian_email, documents, created_at")
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
    ]);

    if (profilesRes.error) throw profilesRes.error;
    if (rolesRes.error) throw rolesRes.error;
    if (pendingRes.error) throw pendingRes.error;

    const rolesByUser = new Map<string, string[]>();
    for (const r of rolesRes.data ?? []) {
      const list = rolesByUser.get(r.user_id) ?? [];
      list.push(r.role);
      rolesByUser.set(r.user_id, list);
    }

    // Kontakt- und Altersdaten Minderjähriger sind absichtlich nicht öffentlich.
    // Sie werden hier ausschließlich nach der Admin-Prüfung mit dem Service-Client
    // geladen und nur an den geschützten Admin-Bereich zurückgegeben.
    const youthIds = (profilesRes.data ?? [])
      .filter((p) => (rolesByUser.get(p.id) ?? []).includes("helper_youth"))
      .map((p) => p.id);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [privateRes, linksRes] = await Promise.all([
      youthIds.length > 0
        ? supabaseAdmin
            .from("profile_private")
            .select("id, birthdate, guardian_email")
            .in("id", youthIds)
        : Promise.resolve({
            data: [] as { id: string; birthdate: string | null; guardian_email: string | null }[],
            error: null,
          }),
      youthIds.length > 0
        ? supabaseAdmin
            .from("guardian_links")
            .select("child_id, guardian_user_id, invited_email, status, created_at")
            .in("child_id", youthIds)
            .in("status", ["invited", "active"])
            .order("created_at", { ascending: false })
        : Promise.resolve({
            data: [] as {
              child_id: string;
              guardian_user_id: string | null;
              invited_email: string | null;
              status: "invited" | "active";
              created_at: string;
            }[],
            error: null,
          }),
    ]);
    if (privateRes.error) throw privateRes.error;
    if (linksRes.error) throw linksRes.error;

    const privateByUser = new Map((privateRes.data ?? []).map((p) => [p.id, p]));
    type GuardianLink = {
      child_id: string;
      guardian_user_id: string | null;
      invited_email: string | null;
      status: string;
    };
    const linkByChild = new Map<string, GuardianLink>();
    for (const link of linksRes.data ?? []) {
      if (!linkByChild.has(link.child_id)) linkByChild.set(link.child_id, link);
    }

    const guardianIds = [...new Set((linksRes.data ?? []).flatMap((link) => (link.guardian_user_id ? [link.guardian_user_id] : [])))];
    const guardianProfilesRes = guardianIds.length > 0
      ? await supabaseAdmin.from("profiles").select("id, display_name").in("id", guardianIds)
      : { data: [] as { id: string; display_name: string | null }[], error: null };
    if (guardianProfilesRes.error) throw guardianProfilesRes.error;
    const guardianNameById = new Map((guardianProfilesRes.data ?? []).map((p) => [p.id, p.display_name]));

    // Die Login-Adressen liegen ausschließlich in auth.users. Sie werden nur für
    // Jugendkonten und zugehörige Elternkonten in den Admin-Abgleich geladen.
    const relevantAuthIds = [...new Set([...youthIds, ...guardianIds])];
    const authUsersRes = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (authUsersRes.error) throw authUsersRes.error;
    const authEmailById = new Map(
      (authUsersRes.data.users ?? []).map((user) => [user.id, user.email ?? null]),
    );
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
    for (const r of pendingRes.data ?? []) {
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
      users: (profilesRes.data ?? []).map((p) => {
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
    }
    const { error } = await db
      .from("profiles")
      .update({
        verified_at: data.verified ? nowIso : null,
        verification_method: data.verified ? "admin_review" : null,
      })
      .eq("id", data.userId);
    if (error) throw error;

    // Offene Identitäts-Anfrage des Nutzers mit erledigen (RLS: nur Lesen für Admins,
    // daher über den Service-Client; die Admin-Rolle wurde oben schon geprüft).
    if (data.verified) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: pendingIdentity } = await supabaseAdmin
        .from("verification_requests")
        .select("id, documents")
        .eq("user_id", data.userId)
        .eq("kind", "identity")
        .eq("status", "pending");
      await supabaseAdmin
        .from("verification_requests")
        .update({ status: "approved", decided_at: nowIso })
        .eq("user_id", data.userId)
        .eq("kind", "identity")
        .eq("status", "pending");

      // Ausweiskopie nach der Prüfung löschen (nur Ergebnis, Datum und Verfahren bleiben).
      for (const req of pendingIdentity ?? []) {
        const files = ((req.documents ?? {}) as { files?: Record<string, string> }).files ?? {};
        const paths = Object.values(files);
        if (paths.length === 0) continue;
        const { error: removeError } = await supabaseAdmin.storage.from("verification-docs").remove(paths);
        if (!removeError) {
          await supabaseAdmin
            .from("verification_requests")
            .update({ documents: { deletedAt: nowIso } })
            .eq("id", req.id);
        }
      }
    }

    await context.supabase.rpc("log_admin_action", {
      _action: data.verified ? "user.verify" : "user.unverify",
      _target_type: "user",
      _target_id: data.userId,
      _metadata: null,
    });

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

    await context.supabase.rpc("log_admin_action", {
      _action: "user.adjust_trust_score",
      _target_type: "user",
      _target_id: data.userId,
      _metadata: { delta: data.delta, next_score: nextScore },
    });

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

    await context.supabase.rpc("log_admin_action", {
      _action: "user.delete",
      _target_type: "user",
      _target_id: data.userId,
      _metadata: { reason: data.reason },
    });

    const { endAllGuardianLinks } = await import("@/lib/server/guardian.server");
    await endAllGuardianLinks(data.userId);
    const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (delErr) throw delErr;
    const { removeUserFiles } = await import("@/lib/server/user-files.server");
    await removeUserFiles(data.userId);

    return { ok: true };
  });

// ------------------------------------------------------------------
// Aufträge
// ------------------------------------------------------------------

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
      .limit(100);
    if (data.status !== "all") query = query.eq("status", data.status);

    const { data: gigs, error } = await query;
    if (error) throw error;

    const rows = gigs ?? [];
    const userIds = Array.from(
      new Set(
        rows.flatMap((g) => [g.customer_id, g.assigned_helper_id].filter(Boolean) as string[]),
      ),
    );
    const gigIds = rows.map((g) => g.id);

    const [profilesRes, negotiationsRes, escrowRes] = await Promise.all([
      userIds.length
        ? db.from("profiles").select("id, display_name").in("id", userIds)
        : Promise.resolve({ data: [] as { id: string; display_name: string }[], error: null }),
      gigIds.length
        ? db.from("negotiations").select("gig_id").in("gig_id", gigIds)
        : Promise.resolve({ data: [] as { gig_id: string }[], error: null }),
      gigIds.length
        ? db.from("escrow_transactions").select("gig_id, state").in("gig_id", gigIds)
        : Promise.resolve({ data: [] as { gig_id: string; state: string }[], error: null }),
    ]);
    if (profilesRes.error) throw profilesRes.error;
    if (negotiationsRes.error) throw negotiationsRes.error;
    if (escrowRes.error) throw escrowRes.error;

    const nameById = new Map((profilesRes.data ?? []).map((p) => [p.id, p.display_name]));
    const negotiationCountByGig = new Map<string, number>();
    for (const n of negotiationsRes.data ?? []) {
      negotiationCountByGig.set(n.gig_id, (negotiationCountByGig.get(n.gig_id) ?? 0) + 1);
    }
    const escrowStateByGig = new Map((escrowRes.data ?? []).map((e) => [e.gig_id, e.state]));

    return {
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

    await context.supabase.rpc("log_admin_action", {
      _action: "setting.update",
      _target_type: "setting",
      _target_id: null,
      _metadata: { key: data.key, value: data.value },
    });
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
    const adminIds = Array.from(new Set(rows.map((r) => r.admin_id)));
    const { data: admins } = adminIds.length
      ? await db.from("profiles").select("id, display_name").in("id", adminIds)
      : { data: [] as { id: string; display_name: string }[] };
    const nameById = new Map((admins ?? []).map((p) => [p.id, p.display_name]));

    return {
      entries: rows.map((r) => ({
        id: r.id,
        adminName: nameById.get(r.admin_id) ?? "—",
        action: r.action,
        targetType: r.target_type,
        targetId: r.target_id,
        metadata: r.metadata,
        createdAt: r.created_at,
      })),
    };
  });
