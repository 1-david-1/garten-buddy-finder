import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { rpcError } from "@/lib/rpc-errors";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdminAuth } from "@/lib/admin-middleware";

/**
 * Melden, Blockieren und Sperren.
 *  - Jede/r angemeldete Nutzer/in kann melden und blockieren.
 *  - Eltern können im Namen ihres Kindes melden und blockieren (onBehalfOfChildId).
 *  - Das GreenMatch-Team bearbeitet Meldungen und kann Konten sperren.
 * Durchgesetzt wird in der Datenbank (Trigger/Policies in der Migration 20261008...).
 */

export const REPORT_REASONS = [
  { value: "inappropriate_message", label: "Unangemessene Nachricht" },
  { value: "sexualized_contact", label: "Sexualisierte Nachricht oder Kontaktaufnahme" },
  { value: "pressure_or_threat", label: "Druck oder Drohung" },
  { value: "dangerous_activity", label: "Gefährliche Tätigkeit" },
  { value: "forbidden_activity", label: "Verbotene Tätigkeit" },
  { value: "off_platform_contact", label: "Versuch, die Kommunikation außerhalb der Plattform zu verlagern" },
  { value: "false_age", label: "Falsche Altersangabe" },
  { value: "false_identity", label: "Falsche Identitätsangabe" },
  { value: "job_changed", label: "Änderung des Auftrags" },
  { value: "harassment", label: "Belästigung" },
  { value: "fraud_suspicion", label: "Betrugsverdacht" },
  { value: "other_safety_risk", label: "Sonstige Sicherheitsgefahr" },
] as const;

/** Frühere Kategorien (Runde 1) - bleiben für die Anzeige bereits gespeicherter Meldungen gültig. */
export const LEGACY_REPORT_REASON_LABELS: Record<string, string> = {
  inappropriate_behavior: "Unangemessenes Verhalten",
  unsafe_conditions: "Unsichere Arbeitsbedingungen",
  fraud: "Betrug oder falsche Angaben",
  rules_violation: "Verstoß gegen Jugendschutz-Regeln",
  other: "Sonstiges",
};

/** Schwere Meldungen: automatische Pause für beteiligte Jugendliche + Eskalation + Information der Eltern. */
export const SEVERE_REPORT_REASONS = [
  "sexualized_contact",
  "pressure_or_threat",
  "dangerous_activity",
  "forbidden_activity",
  "other_safety_risk",
] as const;

export const RESTRICTION_KINDS = [
  { value: "review_hold", label: "Vorübergehende Sperre während einer Prüfung" },
  { value: "job_ban", label: "Auftragssperre" },
  { value: "communication_ban", label: "Kommunikationssperre" },
  { value: "youth_profile", label: "Sperre des Minderjährigenprofils" },
  { value: "account", label: "Vollständige Kontosperre" },
  { value: "permanent", label: "Dauerhafte Sperre (schwere oder wiederholte Verstöße)" },
] as const;

/** Alle Sperrarten für die Anzeige. chat_ban setzt nur die Datenbank, weil sie einen bestimmten Chat braucht. */
export const RESTRICTION_LABELS: Record<string, string> = {
  ...Object.fromEntries(RESTRICTION_KINDS.map((r) => [r.value, r.label])),
  chat_ban: "Sperre für einen Chat und alle Chats mit Jugendlichen",
};

const reasonValues = [
  ...REPORT_REASONS.map((r) => r.value),
  ...Object.keys(LEGACY_REPORT_REASON_LABELS),
] as [string, ...string[]];
const restrictionValues = RESTRICTION_KINDS.map((r) => r.value) as [string, ...string[]];

// ---- Melden ----------------------------------------------------------------

export const reportUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        reportedUserId: z.string().uuid(),
        reason: z.enum(reasonValues),
        details: z.string().trim().max(1000).optional(),
        gigId: z.string().uuid().optional(),
        messageId: z.string().uuid().optional(),
        onBehalfOfChildId: z.string().uuid().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "report_user", 10, 3600, "Du hast in kurzer Zeit viele Meldungen gesendet. Bitte versuche es später erneut oder wende dich an den Support.");
    const { supabase, userId } = context;
    if (data.reportedUserId === userId) throw new Error("Du kannst dich nicht selbst melden.");

    if (data.onBehalfOfChildId) {
      const { assertIsGuardianOf } = await import("@/lib/server/guardian.server");
      await assertIsGuardianOf(userId, data.onBehalfOfChildId);
    }

    const severe = (SEVERE_REPORT_REASONS as readonly string[]).includes(data.reason);
    const { data: report, error } = await supabase
      .from("user_reports")
      .insert({
        reporter_id: userId,
        reported_user_id: data.reportedUserId,
        gig_id: data.gigId ?? null,
        message_id: data.messageId ?? null,
        context_child_id: data.onBehalfOfChildId ?? null,
        reason: data.reason,
        details: data.details || null,
      })
      .select("id")
      .single();
    if (error || !report) throw rpcError(error);

    // Die Meldung ist gespeichert. Protokoll und automatische Schutzmaßnahmen laufen danach; scheitern
    // sie (z. B. Server-Konfiguration), bekommt die meldende Person trotzdem eine Bestätigung - der
    // Fehler wird protokolliert und die Meldung bleibt für das Team sichtbar (Status "open", schwer).
    let escalated = false;
    try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("user_report_events")
      .insert({ report_id: report.id, actor_id: userId, action: "created", note: severe ? "schwere Meldung" : null });

    // Schwere Meldung: Team alarmieren. Automatisch pausiert wird nur, wenn beide Seiten wirklich miteinander zu tun
    // hatten (das stellt die Datenbank fest: automatic_hold). Sonst könnte jeder per Knopfdruck Konten lahmlegen.
    const { data: classified } = await supabaseAdmin
      .from("user_reports")
      .select("automatic_hold")
      .eq("id", report.id)
      .maybeSingle();
    const hold = severe && classified?.automatic_hold === true;
    if (severe) {
      const { pauseChildrenAndNotifyGuardians } = await import("@/lib/server/guardian.server");
      // Pausiert werden: die gemeldete Person (falls minderjährig), die/der minderjährige Helfer/in des
      // gemeldeten Auftrags und das Kind, für das Eltern melden. Ein Kind, das selbst meldet, wird nicht
      // pauschal pausiert (sonst würde Melden bestraft) - stattdessen wird die gemeldete Person automatisch
      // für dieses Kind blockiert.
      const candidates = new Set<string>();
      if (data.onBehalfOfChildId) candidates.add(data.onBehalfOfChildId);
      if (hold) candidates.add(data.reportedUserId);
      if (hold && data.gigId) {
        const { data: gig } = await supabaseAdmin
          .from("gigs")
          .select("customer_id, assigned_helper_id")
          .eq("id", data.gigId)
          .maybeSingle();
        const reporterSide = [userId, data.onBehalfOfChildId];
        const involved = !!gig && (reporterSide.includes(gig.customer_id) || reporterSide.includes(gig.assigned_helper_id ?? undefined));
        if (involved && gig.assigned_helper_id) candidates.add(gig.assigned_helper_id);
      }
      // Andere Jugendliche mit laufenden Aufträgen bei der gemeldeten Person: Ab jetzt wissen wir von der möglichen Gefahr.
      const { data: otherGigs } = hold
        ? await supabaseAdmin
            .from("gigs")
            .select("assigned_helper_id")
            .eq("customer_id", data.reportedUserId)
            .in("status", ["pending_helper", "assigned", "in_progress"])
            .not("assigned_helper_id", "is", null)
        : { data: [] };
      for (const g of otherGigs ?? []) if (g.assigned_helper_id) candidates.add(g.assigned_helper_id);
      const { data: youthRoles } = await supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .eq("role", "helper_youth")
        .in("user_id", [...candidates]);
      const youthIds = (youthRoles ?? []).map((r) => r.user_id);

      const { data: reporterRoles } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", data.onBehalfOfChildId ?? userId);
      if ((reporterRoles ?? []).some((r) => r.role === "helper_youth")) {
        const { error: blockError } = await supabaseAdmin
          .from("user_blocks")
          .upsert(
            { blocker_id: data.onBehalfOfChildId ?? userId, blocked_id: data.reportedUserId, locked: true },
            { onConflict: "blocker_id,blocked_id" },
          );
        if (blockError) console.error("[Meldung] Auto-Blockierung fehlgeschlagen:", blockError);
      }

      const label = REPORT_REASONS.find((r) => r.value === data.reason)?.label ?? data.reason;
      const paused = await pauseChildrenAndNotifyGuardians(youthIds, label);

      const { sendSecurityAlert } = await import("@/lib/server/alert.server");
      await sendSecurityAlert("Schwere Meldung eingegangen", {
        report_id: report.id,
        grund: data.reason,
        pausierte_minderjaehrige: paused.length,
      });

      await supabaseAdmin.from("user_reports").update({ status: "escalated" }).eq("id", report.id);
      await supabaseAdmin.from("user_report_events").insert({
        report_id: report.id,
        actor_id: null,
        action: "escalated",
        note:
          paused.length > 0
            ? `Automatisch eskaliert; ${paused.length} Minderjährigenprofil(e) pausiert, Eltern informiert.`
            : "Automatisch eskaliert.",
      });
    }
      escalated = severe;
    } catch (e) {
      console.error("[Meldung] Nachbearbeitung fehlgeschlagen (Meldung selbst ist gespeichert):", e);
    }

    return { ok: true as const, escalated };
  });

// ---- Blockieren ------------------------------------------------------------

export const blockUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        block: z.boolean(),
        onBehalfOfChildId: z.string().uuid().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "block_user", 30, 3600);
    const { supabase, userId } = context;
    const blockerId = data.onBehalfOfChildId ?? userId;
    if (data.userId === blockerId) throw new Error("Du kannst dich nicht selbst blockieren.");

    if (data.onBehalfOfChildId) {
      // Eltern blockieren für ihr Kind: Service-Role, weil die Zeile dem Kind gehört.
      const { assertIsGuardianOf } = await import("@/lib/server/guardian.server");
      await assertIsGuardianOf(userId, data.onBehalfOfChildId);
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      if (data.block) {
        const { error } = await supabaseAdmin
          .from("user_blocks")
          // locked: Eine Blockierung der Eltern kann das Kind nicht selbst wieder aufheben
          .upsert({ blocker_id: blockerId, blocked_id: data.userId, locked: true }, { onConflict: "blocker_id,blocked_id" });
        if (error) throw error;
        // „Immer erlauben“ und „blockiert“ passen nicht zusammen. Sonst gälte die alte Erlaubnis nach dem Entblocken still weiter.
        const { error: standingError } = await supabaseAdmin
          .from("guardian_standing_approvals")
          .update({ revoked_at: new Date().toISOString() })
          .eq("child_id", blockerId)
          .eq("customer_id", data.userId)
          .is("revoked_at", null);
        if (standingError) throw standingError;
      } else {
        const { error } = await supabaseAdmin
          .from("user_blocks")
          .delete()
          .eq("blocker_id", blockerId)
          .eq("blocked_id", data.userId);
        if (error) throw error;
      }
      return { ok: true as const };
    }

    if (data.block) {
      // Bewusst INSERT statt UPSERT: ein UPSERT braucht das UPDATE-Recht, das Nutzer auf
      // user_blocks nicht haben ("permission denied"). Ein Duplikat (23505) ist kein Fehler.
      const { error } = await supabase.from("user_blocks").insert({ blocker_id: userId, blocked_id: data.userId });
      if (error && error.code !== "23505") throw error;
    } else {
      const { data: removed, error } = await supabase
        .from("user_blocks")
        .delete()
        .eq("blocker_id", userId)
        .eq("blocked_id", data.userId)
        .select("blocked_id");
      if (error) throw error;
      if (!removed?.length) {
        const { data: still } = await supabase
          .from("user_blocks")
          .select("blocked_id")
          .eq("blocker_id", userId)
          .eq("blocked_id", data.userId)
          .maybeSingle();
        if (still) throw new Error("Diese Blockierung dient deinem Schutz. Nur deine Eltern oder das GreenMatch-Team können sie aufheben.");
      }
    }
    return { ok: true as const };
  });

export const getMyBlockedUserIds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_blocks")
      .select("blocked_id")
      .eq("blocker_id", context.userId);
    if (error) throw error;
    return { blockedUserIds: (data ?? []).map((b) => b.blocked_id) };
  });

// ---- Team: Meldungen bearbeiten, Konten sperren ----------------------------

export interface AdminReportItem {
  id: string;
  createdAt: string;
  status: "open" | "escalated" | "resolved" | "dismissed";
  severity: "normal" | "severe";
  hasMessage: boolean;
  activeRestrictions: { id: string; kind: string; reason: string | null; source: string }[];
  events: { action: string; note: string | null; at: string }[];
  reason: string;
  details: string | null;
  reporterName: string;
  reportedUserId: string;
  reportedName: string;
  reportedSuspended: boolean;
  childName: string | null;
  gigTitle: string | null;
  resolutionNote: string | null;
}

export const listReports = createServerFn({ method: "GET" })
  .middleware([requireAdminAuth])
  .handler(async (): Promise<{ items: AdminReportItem[] }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { allRows, inChunks, rowsOf } = await import("@/lib/chunks");
    // Unerledigte Meldungen immer vollständig, egal wie alt. Von den erledigten reichen die neuesten.
    const [pending, closed] = await Promise.all([
      allRows((from, to) =>
        supabaseAdmin
          .from("user_reports")
          .select("*")
          .in("status", ["open", "escalated"])
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      ),
      rowsOf(
        supabaseAdmin
          .from("user_reports")
          .select("*")
          .in("status", ["resolved", "dismissed"])
          .order("created_at", { ascending: false })
          .limit(100),
      ),
    ]);
    const reports = [...pending, ...closed];

    const ids = new Set<string>();
    const gigIds = new Set<string>();
    for (const r of reports) {
      if (r.reporter_id) ids.add(r.reporter_id);
      ids.add(r.reported_user_id);
      if (r.context_child_id) ids.add(r.context_child_id);
      if (r.gig_id) gigIds.add(r.gig_id);
    }
    const [profiles, gigs, restrictions, events] = await Promise.all([
      inChunks([...ids], (part) =>
        rowsOf(supabaseAdmin.from("profiles").select("id, display_name, suspended_at").in("id", part)),
      ),
      inChunks([...gigIds], (part) => rowsOf(supabaseAdmin.from("gigs").select("id, title").in("id", part))),
      inChunks(
        reports.map((r) => r.reported_user_id),
        (part) =>
          rowsOf(
            supabaseAdmin
              .from("account_restrictions")
              .select("id, user_id, kind, reason, source")
              .in("user_id", part)
              .is("lifted_at", null),
          ),
      ),
      inChunks(
        reports.map((r) => r.id),
        (part) =>
          rowsOf(
            supabaseAdmin
              .from("user_report_events")
              .select("report_id, action, note, created_at")
              .in("report_id", part)
              .order("created_at", { ascending: true }),
          ),
      ),
    ]);
    const byId = new Map(profiles.map((p) => [p.id, p]));
    const gigById = new Map(gigs.map((g) => [g.id, g.title]));

    const sorted = [...reports].sort((a, b) => {
      const rank = (r: typeof a) => (r.status === "escalated" ? 0 : r.status === "open" ? 1 : 2);
      return rank(a) - rank(b);
    });
    return {
      items: sorted.map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        status: r.status as AdminReportItem["status"],
        severity: (r.severity as AdminReportItem["severity"]) ?? "normal",
        hasMessage: Boolean(r.message_id),
        activeRestrictions: restrictions
          .filter((x) => x.user_id === r.reported_user_id)
          .map((x) => ({ id: x.id, kind: x.kind, reason: x.reason, source: x.source })),
        events: events
          .filter((e) => e.report_id === r.id)
          .map((e) => ({ action: e.action, note: e.note, at: e.created_at })),
        reason: r.reason,
        details: r.details,
        reporterName: r.reporter_id ? (byId.get(r.reporter_id)?.display_name ?? "—") : "Konto gelöscht",
        reportedUserId: r.reported_user_id,
        reportedName: byId.get(r.reported_user_id)?.display_name ?? "—",
        reportedSuspended: Boolean(byId.get(r.reported_user_id)?.suspended_at),
        childName: r.context_child_id ? (byId.get(r.context_child_id)?.display_name ?? "—") : null,
        gigTitle: r.gig_id ? (gigById.get(r.gig_id) ?? null) : null,
        resolutionNote: r.resolution_note,
      })),
    };
  });

export const resolveReport = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) =>
    z
      .object({
        reportId: z.string().uuid(),
        status: z.enum(["resolved", "dismissed", "escalated"]),
        note: z.string().trim().max(500).optional(),
        /** optional: gleichzeitig eine Sperre verhängen */
        restriction: z.enum(restrictionValues).optional(),
        /** Begründung, die die gesperrte Person erhält (Pflicht bei Sperre) */
        publicReason: z.string().trim().max(400).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: report } = await supabaseAdmin
      .from("user_reports")
      .select("id, reported_user_id")
      .eq("id", data.reportId)
      .maybeSingle();
    if (!report) throw new Error("not_found");

    if (data.restriction) {
      if (!data.publicReason) throw new Error("public_reason_required");
      const { applyRestriction } = await import("@/lib/server/safety.server");
      await applyRestriction({
        userId: report.reported_user_id,
        kind: data.restriction,
        reason: data.note,
        publicReason: data.publicReason,
        fromReport: true,
        actorId: context.userId,
      });
    }

    const closed = data.status !== "escalated";
    const { error } = await supabaseAdmin
      .from("user_reports")
      .update({
        status: data.status,
        resolution_note: data.note || null,
        resolved_by: closed ? context.userId : null,
        resolved_at: closed ? new Date().toISOString() : null,
      })
      .eq("id", data.reportId);
    if (error) throw error;

    await supabaseAdmin.from("user_report_events").insert({
      report_id: data.reportId,
      actor_id: context.userId,
      action: data.status,
      note: [data.restriction ? `Sperre: ${data.restriction}` : null, data.note].filter(Boolean).join(" · ") || null,
    });
    {
      const { error: auditError } = await context.supabase.rpc("log_admin_action", {
        _action: "report." + data.status,
        _target_type: "report",
        _target_id: data.reportId,
        _metadata: { restriction: data.restriction ?? null, reported_user_id: report.reported_user_id },
      });
      if (auditError) throw new Error(`audit_log_failed: ${auditError.message}`);
    }
    return { ok: true as const };
  });

/** Sperre verhängen (Team). */
export const setRestriction = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) =>
    z
      .object({
        userId: z.string().uuid(),
        kind: z.enum(restrictionValues),
        reason: z.string().trim().max(500).optional(),
        /** Begründung, die die gesperrte Person erhält (Art. 17 DSA) */
        publicReason: z.string().trim().min(10).max(400),
        fromReport: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    if (data.userId === context.userId) throw new Error("Du kannst dein eigenes Konto nicht sperren.");
    const { applyRestriction } = await import("@/lib/server/safety.server");
    await applyRestriction({
      userId: data.userId,
      kind: data.kind,
      reason: data.reason,
      publicReason: data.publicReason,
      fromReport: data.fromReport,
      actorId: context.userId,
    });
    {
      const { error: auditError } = await context.supabase.rpc("log_admin_action", {
        _action: "user.restrict",
        _target_type: "user",
        _target_id: data.userId,
        _metadata: { kind: data.kind },
      });
      if (auditError) throw new Error(`audit_log_failed: ${auditError.message}`);
    }
    return { ok: true as const };
  });

/** Sperre aufheben (Team). */
export const liftRestriction = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) => z.object({ restrictionId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("account_restrictions")
      .update({ lifted_at: new Date().toISOString(), lifted_by: context.userId })
      .eq("id", data.restrictionId)
      .is("lifted_at", null);
    if (error) throw error;
    {
      const { error: auditError } = await context.supabase.rpc("log_admin_action", {
        _action: "user.restriction_lifted",
        _target_type: "restriction",
        _target_id: data.restrictionId,
        _metadata: null,
      });
      if (auditError) throw new Error(`audit_log_failed: ${auditError.message}`);
    }
    return { ok: true as const };
  });

/** Erneute Prüfung verlangen oder aufheben (z. B. bei Zweifeln an Alters- oder Identitätsangaben). */
export const setReverificationRequired = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) =>
    z.object({ userId: z.string().uuid(), required: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Aufheben heißt: zurück zum Stand vorher. Wer nie geprüft wurde, darf dadurch nicht als geprüft gelten.
    const { data: profile, error: readError } = await supabaseAdmin
      .from("profiles")
      .select("verified_at")
      .eq("id", data.userId)
      .maybeSingle();
    if (readError) throw readError;
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ reverification_required_at: data.required ? new Date().toISOString() : null })
      .eq("id", data.userId);
    if (error) throw error;
    const results = supabaseAdmin.from("verification_results");
    const { error: resultError } = data.required
      ? await results.update({ status: "reverification_required" }).eq("user_id", data.userId).eq("status", "verified")
      : profile?.verified_at
        ? await results.update({ status: "verified" }).eq("user_id", data.userId).eq("status", "reverification_required")
        : { error: null };
    if (resultError) throw resultError;
    {
      const { error: auditError } = await context.supabase.rpc("log_admin_action", {
        _action: data.required ? "user.reverification_required" : "user.reverification_cleared",
        _target_type: "user",
        _target_id: data.userId,
        _metadata: null,
      });
      if (auditError) throw new Error(`audit_log_failed: ${auditError.message}`);
    }
    return { ok: true as const };
  });

// ---- Sicherheits-Abbruch (Notfall- und Abbruchfunktion) --------------------

/**
 * Auftrag sofort abbrechen, wenn man sich unsicher fühlt oder Gefahr besteht.
 * Ohne negative Folgen: kein Grund nötig, keine Bewertung. Beteiligte werden informiert,
 * bei Jugendlichen automatisch auch die Eltern.
 */
export const abortGigForSafety = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ gigId: z.string().uuid(), note: z.string().trim().max(500).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: gig } = await supabase
      .from("gigs")
      .select("id, title, status, customer_id, assigned_helper_id")
      .eq("id", data.gigId)
      .maybeSingle();
    if (!gig) throw new Error("Auftrag nicht gefunden.");
    if (gig.customer_id !== userId && gig.assigned_helper_id !== userId) {
      throw new Error("Nicht berechtigt.");
    }
    if (!["pending_helper", "assigned", "in_progress"].includes(gig.status)) {
      throw new Error("Dieser Auftrag kann nicht mehr abgebrochen werden.");
    }

    const { error } = await supabase.rpc("cancel_gig", {
      p_gig_id: data.gigId,
      // Ohne die Notiz: Diesen Grund kann auch die andere Seite lesen.
      p_reason: "Sicherheitsabbruch",
    });
    if (error) throw rpcError(error);

    // Die Notiz geht nur ans Team, als gewöhnliche Meldung. Bewusst nicht "severe": Der Abbruch allein soll niemanden sperren.
    const otherId = userId === gig.customer_id ? gig.assigned_helper_id : gig.customer_id;
    let noteSaved = true;
    if (data.note && otherId) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error: noteError } = await supabaseAdmin.from("user_reports").insert({
        reporter_id: userId,
        reported_user_id: otherId,
        gig_id: gig.id,
        reason: "other_safety_risk",
        severity: "normal",
        details: `Notiz zum Sicherheitsabbruch: ${data.note}`,
      });
      // Der Abbruch gilt trotzdem.
      if (noteError) console.error("[Sicherheitsabbruch] Notiz nicht gespeichert:", { gig_id: gig.id }, noteError);
      noteSaved = !noteError;
    }

    const { notifySafetyAbort } = await import("@/lib/server/safety.server");
    await notifySafetyAbort({ gig, actorId: userId });
    return { ok: true as const, noteSaved };
  });

export const setUserSuspended = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) =>
    z.object({ userId: z.string().uuid(), suspended: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    // Ein gesperrtes Admin-Konto verliert seine Rechte und könnte die Sperre selbst nicht mehr aufheben.
    if (data.userId === context.userId) throw new Error("Du kannst dein eigenes Konto nicht sperren.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ suspended_at: data.suspended ? new Date().toISOString() : null })
      .eq("id", data.userId);
    if (error) throw error;
    {
      const { error: auditError } = await context.supabase.rpc("log_admin_action", {
        _action: data.suspended ? "user.suspend" : "user.unsuspend",
        _target_type: "user",
        _target_id: data.userId,
        _metadata: null,
      });
      if (auditError) throw new Error(`audit_log_failed: ${auditError.message}`);
    }
    return { ok: true as const };
  });
