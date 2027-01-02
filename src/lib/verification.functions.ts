import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { CUSTOMER_RULES_VERSION, FACE_CONSENT_VERSION, HELPER_SAFETY_VERSION, ID_CONSENT_VERSION } from "@/lib/consent-texts";
import { FACE_DOC_KEY } from "@/lib/id-check";
import { deriveVerificationStatus, type VerificationStatus } from "@/lib/verification-status";

/**
 * Verifizierung in GreenMatch - ein Button, je nach Alter ein anderer Weg:
 *
 *  - Jugendliche (13-17): Eltern-Zusatzkonto (Pflicht) + Einverständniserklärung und
 *    Ausweise von Eltern und Kind, geprüft durch das Team ("youth_documents").
 *  - Erwachsene / Profis / Kunden: Prüfung durch das GreenMatch-Team ("identity").
 *    Bei Profis z.B. anhand von Gewerbeanmeldung und USt-IdNr.
 *
 * Ergebnis ist in beiden Fällen profiles.verified_at (+ verification_method).
 */

export type VerificationKind = "youth" | "adult" | "pro" | "customer";
export type RequestState = "none" | "pending" | "approved" | "declined" | "expired";

export interface MyVerification {
  kind: VerificationKind | null;
  verifiedAt: string | null;
  method: "guardian_consent" | "admin_review" | null;
  emailConfirmed: boolean | null;
  /** Einheitlicher Status: Nicht begonnen / In Prüfung / Verifiziert / Abgelehnt / Erneute Prüfung erforderlich / Gesperrt */
  status: VerificationStatus;
  /** Bestätigungen: Helfer-Sicherheitsinfos, Auftraggeber-Kinderschutzregeln */
  consents: { helperSafetyAccepted: boolean; customerRulesAccepted: boolean };
  guardian: {
    state: RequestState;
    /** Nur für das eigene Jugendkonto: wird zum erneuten Versenden der Einladung vorausgefüllt. */
    email: string | null;
    emailMasked: string | null;
    sentAt: string | null;
    expiresAt: string | null;
    reason: string | null;
  } | null;
  identity: { state: RequestState; sentAt: string | null } | null;
  /** Geprüfter Auftraggeber, der sich für Aufträge mit Jugendlichen noch persönlich ausweisen muss */
  youthNeedsLiveCheck: boolean;
  /** Eltern-Zusatzkonto (nur Jugendliche): Pflichtschritt */
  guardianAccount: {
    state: "none" | "invited" | "active";
    paused: boolean;
    inviteEmailMasked: string | null;
    /** true, wenn das Kind "ohne E-Mail" gewählt hat (Link wird selbst weitergegeben) */
    inviteWithoutEmail: boolean;
    sentAt: string | null;
    /** Eltern-Konto ist verknüpft, aber Einwilligung/Verifizierung der Eltern fehlt noch */
    consentGiven: boolean;
    guardianVerified: boolean;
    /** "Elternbestätigung ausstehend" bis Konto, Verifizierung und Einwilligung vollständig sind */
    parentConfirmation: "pending" | "complete";
    /**
     * Ausweis des Elternteils im Eltern-Konto: "pending" = eingereicht (in Prüfung), "verified" = geprüft.
     * Dann muss das Kind den Ausweis der Eltern NICHT nochmal hochladen.
     */
    guardianIdentity: "none" | "pending" | "verified";
  } | null;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${"*".repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

function effectiveState(
  status: string | undefined,
  expiresAt: string | null | undefined,
): RequestState {
  if (!status) return "none";
  if (status === "pending" && expiresAt && new Date(expiresAt) < new Date()) return "expired";
  if (status === "pending" || status === "approved" || status === "declined" || status === "expired") {
    return status;
  }
  return "none"; // cancelled
}

export const getMyVerification = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyVerification> => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const [rolesRes, profileRes, privRes, reqRes, linkRes] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabaseAdmin
        .from("profiles")
        .select("verified_at, verification_method, reverification_required_at, suspended_at")
        .eq("id", userId)
        .maybeSingle(),
      supabase.from("profile_private").select("guardian_email").eq("id", userId).maybeSingle(),
      supabase
        .from("verification_requests")
        .select("kind, status, created_at, expires_at, guardian_email, note")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("guardian_links")
        .select("status, paused_at, invited_email, last_sent_at, created_at, consent_given_at, guardian_user_id")
        .eq("child_id", userId)
        .in("status", ["invited", "active"])
        .maybeSingle(),
    ]);
    if (rolesRes.error) throw rolesRes.error;

    const roles = (rolesRes.data ?? []).map((r) => r.role as string);
    const kind: VerificationKind | null = roles.includes("helper_youth")
      ? "youth"
      : roles.includes("helper_pro")
        ? "pro"
        : roles.includes("helper_adult")
          ? "adult"
          : roles.includes("customer")
            ? "customer"
            : null;

    let emailConfirmed: boolean | null = null;
    try {
      const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
      emailConfirmed = Boolean(data?.user?.email_confirmed_at);
    } catch {
      emailConfirmed = null;
    }

    const { data: consentRows } = await supabase
      .from("user_consents")
      .select("kind, text_version")
      .eq("user_id", userId);
    const hasConsent = (kind: string, version: string) =>
      (consentRows ?? []).some((c) => c.kind === kind && c.text_version === version);

    let guardianVerified = false;
    if (linkRes.data?.guardian_user_id) {
      const { data: gp } = await supabaseAdmin
        .from("profiles")
        .select("verified_at, reverification_required_at, suspended_at")
        .eq("id", linkRes.data.guardian_user_id)
        .maybeSingle();
      guardianVerified = Boolean(gp?.verified_at && !gp.reverification_required_at && !gp.suspended_at);
    }

    // Hat das Elternteil seinen Ausweis im Eltern-Konto schon eingereicht (oder ist es schon geprüft)?
    let guardianIdentity: "none" | "pending" | "verified" = guardianVerified ? "verified" : "none";
    if (!guardianVerified && linkRes.data?.status === "active" && linkRes.data.guardian_user_id) {
      try {
          const { data: gReq } = await supabaseAdmin
          .from("verification_requests")
          .select("id")
          .eq("user_id", linkRes.data.guardian_user_id)
          .eq("kind", "identity")
          .eq("status", "pending")
          .limit(1)
          .maybeSingle();
        if (gReq) guardianIdentity = "pending";
      } catch {
        /* ohne Service-Schlüssel: Kind lädt den Ausweis wie bisher selbst hoch */
      }
    }

    let youthNeedsLiveCheck = false;
    if (kind === "customer" && profileRes.data?.verified_at) {
      try {
        const { hasLiveCheck } = await import("@/lib/server/id-check.server");
        const { data: required, error } = await supabaseAdmin.rpc("youth_requires_live_check");
        if (error) throw error;
        youthNeedsLiveCheck = required === true && !(await hasLiveCheck(userId));
      } catch (e) {
        // Nur ein Hinweis vorab: Ohne ihn entscheidet wie immer die Datenbank beim Abschicken.
        console.warn("[Persönlicher Abgleich]", e);
      }
    }

    const requests = (reqRes.data ?? []).filter((r) => r.status !== "cancelled");
    const latestGuardian = requests.find((r) => r.kind === "youth_documents");
    const latestIdentity = requests.find((r) => r.kind === "identity");
    const guardianEmail = privRes.data?.guardian_email ?? null;

    return {
      kind,
      verifiedAt: profileRes.data?.verified_at ?? null,
      method:
        (profileRes.data?.verification_method as MyVerification["method"] | undefined) ?? null,
      emailConfirmed,
      status: deriveVerificationStatus({
        verifiedAt: profileRes.data?.verified_at ?? null,
        reverificationRequiredAt: profileRes.data?.reverification_required_at ?? null,
        suspendedAt: profileRes.data?.suspended_at ?? null,
        hasPendingRequest: (kind === "youth" ? latestGuardian : latestIdentity)?.status === "pending",
        lastRequestDeclined: (kind === "youth" ? latestGuardian : latestIdentity)?.status === "declined",
      }),
      consents: {
        helperSafetyAccepted: hasConsent("helper_safety_info", HELPER_SAFETY_VERSION),
        customerRulesAccepted: hasConsent("customer_child_protection_rules", CUSTOMER_RULES_VERSION),
      },
      guardian:
        kind === "youth"
          ? {
              state: effectiveState(latestGuardian?.status, latestGuardian?.expires_at),
              email: guardianEmail,
              emailMasked: guardianEmail ? maskEmail(guardianEmail) : null,
              sentAt: latestGuardian?.created_at ?? null,
              expiresAt: null,
              reason: latestGuardian?.status === "declined" ? (latestGuardian.note ?? null) : null,
            }
          : null,
      guardianAccount:
        kind === "youth"
          ? {
              state: linkRes.data ? (linkRes.data.status as "invited" | "active") : "none",
              paused: Boolean(linkRes.data?.paused_at),
              inviteEmailMasked: linkRes.data?.invited_email ? maskEmail(linkRes.data.invited_email) : null,
              inviteWithoutEmail: Boolean(linkRes.data) && !linkRes.data?.invited_email,
              sentAt: linkRes.data?.last_sent_at ?? linkRes.data?.created_at ?? null,
              consentGiven: Boolean(linkRes.data?.consent_given_at),
              guardianVerified,
              parentConfirmation:
                linkRes.data?.status === "active" && linkRes.data.consent_given_at && guardianVerified
                  ? "complete"
                  : "pending",
              guardianIdentity,
            }
          : null,
      identity:
        kind && kind !== "youth"
          ? {
              state: effectiveState(latestIdentity?.status, null),
              sentAt: latestIdentity?.created_at ?? null,
            }
          : null,
      youthNeedsLiveCheck,
    };
  });

/** Prüfcode für das Ausweisfoto (gilt kurz, wird beim Einreichen verbraucht). */
export const getMyIdCheckCode = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { currentIdCode } = await import("@/lib/server/id-check.server");
    return currentIdCode(context.userId);
  });

/** Bucket und Dateiname für die Ausweisprüfung (Erwachsene, Profis, Auftraggeber). */
export const IDENTITY_DOC_BUCKET = "verification-docs";
export const IDENTITY_DOC_KEY = "identity_id";

/**
 * Erwachsene/Profis/Auftraggeber: Ausweisprüfung durch das Team beantragen.
 * Der Ausweis (geschwärzte Kopie) wird vorher direkt in den privaten Bucket hochgeladen,
 * Ordner = <userId>/<submissionId>/identity_id.<ext>. Nach der Prüfung wird die Kopie gelöscht;
 * gespeichert bleiben nur Ergebnis, Datum und Verfahren. Auftraggeber und Eltern können im selben Ordner ein Gesichtsbild
 * (identity_face) mitschicken, das den persönlichen Abgleich per Video ersetzt.
 */
export const requestIdentityVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        submissionId: z.string().uuid(),
        note: z.string().trim().max(500).optional(),
        // Version des angezeigten Einwilligungstextes (siehe consent-texts.ts)
        consentVersion: z.literal(ID_CONSENT_VERSION),
        // Nur gesetzt, wenn freiwillig ein Gesichtsbild mitgeschickt wird (eigene Einwilligung)
        faceConsentVersion: z.literal(FACE_CONSENT_VERSION).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { enforceUserRateLimit, releaseUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "identity_request", 10, 86400);
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { assertServiceRole } = await import("@/lib/server/service-role.server");
    await assertServiceRole();

    const [{ data: roles, error: rolesError }, { data: profile, error: profileError }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabaseAdmin.from("profiles").select("verified_at, reverification_required_at").eq("id", userId).maybeSingle(),
    ]);
    // Lässt sich die Rolle nicht lesen, könnte es ein Jugend-Konto sein: dann lieber abbrechen.
    if (rolesError) throw rolesError;
    if (profileError) throw profileError;
    if ((roles ?? []).some((r) => r.role === "helper_youth")) {
      throw new Error("not_available_for_youth");
    }
    // Gesichtsbilder nur von denen annehmen, die einen persönlichen Abgleich brauchen (Datensparsamkeit).
    if (data.faceConsentVersion && !(roles ?? []).some((r) => r.role === "customer")) {
      const { data: links, error: linkError } = await supabaseAdmin
        .from("guardian_links")
        .select("id")
        .eq("guardian_user_id", userId)
        .limit(1);
      if (linkError) throw linkError;
      if (!links?.length) throw new Error("face_not_needed");
    }
    if (profile?.verified_at && !profile.reverification_required_at) throw new Error("already_verified");
    const { assertAttemptsLeft, redeemIdCode } = await import("@/lib/server/id-check.server");
    await assertAttemptsLeft(userId, "identity");

    const { data: pending } = await supabaseAdmin
      .from("verification_requests")
      .select("id")
      .eq("user_id", userId)
      .eq("kind", "identity")
      .eq("status", "pending")
      .maybeSingle();
    if (pending) return { ok: true as const, alreadyPending: true };

    const folder = `${userId}/${data.submissionId}`;
    const { data: listed, error: listError } = await supabaseAdmin.storage
      .from(IDENTITY_DOC_BUCKET)
      .list(folder);
    if (listError) throw listError;
    // Nur Bild-Dateien akzeptieren (Defense-in-Depth zusätzlich zur MIME-Beschränkung des Buckets).
    const find = (key: string) => (listed ?? []).find((f) => new RegExp(`^${key}\\.(jpg|jpeg|png|webp)$`).test(f.name));
    const match = find(IDENTITY_DOC_KEY);
    if (!match) throw new Error("missing_documents:identity_id");
    // Ohne eigene Einwilligung wird ein Gesichtsbild nie übernommen; der Aufräumlauf löscht die Datei dann als verwaist.
    const face = data.faceConsentVersion ? find(FACE_DOC_KEY) : undefined;
    if (data.faceConsentVersion && !face) throw new Error("missing_documents:identity_face");

    const code = await redeemIdCode(userId);
    const { error } = await supabaseAdmin.from("verification_requests").insert({
      user_id: userId,
      kind: "identity",
      status: "pending",
      note: data.note || null,
      documents: {
        submissionId: data.submissionId,
        files: {
          [IDENTITY_DOC_KEY]: `${folder}/${match.name}`,
          ...(face ? { [FACE_DOC_KEY]: `${folder}/${face.name}` } : {}),
        },
        consent: {
          version: data.consentVersion,
          ...(data.faceConsentVersion ? { faceVersion: data.faceConsentVersion } : {}),
          acceptedAt: new Date().toISOString(),
        },
        code,
      },
    });
    if (error) {
      // Technischer Fehler auf unserer Seite: Er soll niemanden bis morgen aussperren.
      await releaseUserRateLimit(userId, "identity_request");
      throw error;
    }
    return { ok: true as const, alreadyPending: false };
  });

// ------------------------------------------------------------------
// Öffentlich (ohne Konto): Der alte Link aus der Eltern-Mail zeigt nur noch die
// Auftragsdaten. Entschieden wird im Eltern-Konto (angemeldet).
// ------------------------------------------------------------------

const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);

export const getGuardianConsentRequest = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ token: tokenSchema }).parse(input))
  .handler(async ({ data }) => {
    const { enforceIpRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceIpRateLimit("token_lookup", 60, 600);
    const { lookupGuardianConsent } = await import("@/lib/server/verification.server");
    return lookupGuardianConsent(data.token);
  });

export const decideGuardianConsentFn = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({ token: tokenSchema, decision: z.enum(["approve", "decline", "revoke"]) })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { enforceIpRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceIpRateLimit("token_decide", 30, 600);
    const { decideGuardianConsent } = await import("@/lib/server/verification.server");
    return decideGuardianConsent(data.token, data.decision);
  });

// Freigabe pro Auftrag: Details über Token lesbar; Entscheidung nur im Eltern-Konto (decideJobAsGuardian)
export const getJobApprovalRequest = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ token: tokenSchema }).parse(input))
  .handler(async ({ data }) => {
    const { enforceIpRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceIpRateLimit("token_lookup", 60, 600);
    const { lookupJobApproval } = await import("@/lib/server/verification.server");
    return lookupJobApproval(data.token);
  });

export const decideJobApprovalFn = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({ token: tokenSchema, decision: z.enum(["approve", "decline", "revoke"]) })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { enforceIpRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceIpRateLimit("token_decide", 30, 600);
    const { decideJobApproval } = await import("@/lib/server/verification.server");
    return decideJobApproval(data.token, data.decision);
  });
