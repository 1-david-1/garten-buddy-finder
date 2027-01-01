import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { displayNameSchema } from "@/lib/sanitize";

/**
 * Eltern-Zusatzkonto (Pflicht für Jugendliche 13-17).
 * Die eigentliche Logik liegt in server/guardian.server.ts (Service-Role).
 */

const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);

// ---- Jugendliche/r ---------------------------------------------------------

/**
 * Lädt die Eltern ein. Mit E-Mail: Mail an die Eltern. Ohne E-Mail ("withoutEmail"): es wird
 * nichts verschickt, stattdessen kommt ein Link zurück, den das Kind den Eltern selbst gibt.
 */
export const inviteGuardian = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .discriminatedUnion("withoutEmail", [
        z.object({ withoutEmail: z.literal(false), email: z.string().trim().email().max(200) }),
        z.object({ withoutEmail: z.literal(true) }),
      ])
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { enforceUserRateLimit, releaseUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "invite_guardian", 5, 3600, "Du hast zu viele Einladungen verschickt. Bitte versuche es später erneut.");
    const { createGuardianInvite } = await import("@/lib/server/guardian.server");
    try {
      return await createGuardianInvite(context.userId, data.withoutEmail ? null : data.email);
    } catch (e) {
      // Hier ging keine Mail raus. Alles andere zählt weiter, sonst ließe sich die Grenze für Mails umgehen.
      if (["recently_sent", "already_linked"].includes((e as Error).message))
        await releaseUserRateLimit(context.userId, "invite_guardian");
      throw e;
    }
  });

export const changeGuardianEmailFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ email: z.string().trim().email().max(200) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "guardian_email_change", 5, 3600);
    const { changeGuardianEmail } = await import("@/lib/server/guardian.server");
    const { emailSent } = await changeGuardianEmail(context.userId, data.email);
    return { ok: true as const, emailSent };
  });

// ---- Einladung (öffentlich lesen, Annehmen nur angemeldet) -----------------

export const getGuardianInvite = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ token: tokenSchema }).parse(input))
  .handler(async ({ data }) => {
    const { enforceIpRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceIpRateLimit("token_lookup", 60, 600);
    const { lookupGuardianInvite } = await import("@/lib/server/guardian.server");
    return lookupGuardianInvite(data.token);
  });

export const acceptGuardianInviteFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ token: tokenSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { acceptGuardianInvite } = await import("@/lib/server/guardian.server");
    return acceptGuardianInvite(context.userId, data.token);
  });

// ---- Eltern-Registrierung per E-Mail-Link ----------------------------------

/** Daten für die Registrierungsseite (öffentlich, nur mit dem geheimen Token aus der Eltern-Mail). */
export const getGuardianRegistration = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ token: tokenSchema }).parse(input))
  .handler(async ({ data }) => {
    const { enforceIpRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceIpRateLimit("token_lookup", 60, 600);
    const { lookupGuardianRegistration } = await import("@/lib/server/guardian.server");
    return lookupGuardianRegistration(data.token);
  });

/** Legt das Eltern-Konto an (E-Mail aus der Einladung, Name + Passwort von den Eltern) und verknüpft es. */
export const registerGuardianFn = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        token: tokenSchema,
        fullName: displayNameSchema,
        password: z.string().min(8).max(72),
        confirmedParent: z.literal(true),
        /** Ergebnis der Sicherheitsprüfung */
        check: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { enforceIpRateLimit, enforceRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceIpRateLimit("guardian_register", 10, 3600);
    const { requireSecurityCheck } = await import("@/lib/server/turnstile.server");
    await requireSecurityCheck(data.check, "guardian-signup");
    await enforceRateLimit({ action: "guardian_register_token", key: data.token.slice(0, 16), max: 10, windowSeconds: 3600 });
    const { registerGuardianFromEmailLink } = await import("@/lib/server/guardian.server");
    return registerGuardianFromEmailLink({
      token: data.token,
      fullName: data.fullName,
      password: data.password,
    });
  });

/** Eltern mit bestehendem Konto: nach der Anmeldung auf der Registrierungsseite verknüpfen. */
export const acceptGuardianByRegistrationFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ token: tokenSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { acceptGuardianByRegistrationToken } = await import("@/lib/server/guardian.server");
    return acceptGuardianByRegistrationToken(context.userId, data.token);
  });

// ---- Eltern-Konto ----------------------------------------------------------

export const getMyGuardianOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { getGuardianOverview } = await import("@/lib/server/guardian.server");
    return getGuardianOverview(context.userId);
  });

export const decideJobAsGuardian = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        requestId: z.string().uuid(),
        decision: z.enum(["approve", "decline", "revoke"]),
        activityChecked: z.boolean().optional(),
        /** Dauerfreigabe: "none" = nur dieses Mal, "gig" = für diesen Auftrag nicht mehr fragen, "customer" = für diesen Auftraggeber immer erlauben */
        remember: z.enum(["none", "gig", "customer"]).optional(),
        /** nur bei "customer": bei Terminen in der möglichen Schulzeit trotzdem nachfragen */
        askSchoolTime: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { decideJobApprovalAsGuardian } = await import("@/lib/server/verification.server");
    return decideJobApprovalAsGuardian(
      context.userId,
      data.requestId,
      data.decision,
      data.activityChecked === true,
      data.remember ?? "none",
      data.askSchoolTime,
    );
  });

/** Eltern entscheiden über ein Angebot oder Gebot ihres Kindes im Marktplatz. */
export const decideOfferAsGuardianFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        approvalId: z.string().uuid(),
        decision: z.enum(["approve", "decline", "revoke"]),
        activityChecked: z.boolean().optional(),
        remember: z.enum(["none", "gig", "customer"]).optional(),
        /** nur bei "customer": bei Terminen in der möglichen Schulzeit trotzdem nachfragen */
        askSchoolTime: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { decideOfferAsGuardian } = await import("@/lib/server/youth-offers.server");
    return decideOfferAsGuardian(
      context.userId,
      data.approvalId,
      data.decision,
      data.activityChecked === true,
      data.remember ?? "none",
      data.askSchoolTime,
    );
  });

/** Dauerfreigabe für einen Auftraggeber setzen (Eltern-Konto): "für diesen Auftraggeber immer erlauben". */
export const setStandingApprovalFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        childId: z.string().uuid(),
        customerId: z.string().uuid(),
        /** auch Tätigkeiten mit erhöhtem Risiko (Heckenschnitt u. a.) unter den bekannten Bedingungen */
        acknowledgesRisky: z.boolean(),
        askSchoolTime: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { setCustomerStanding } = await import("@/lib/server/standing-approvals.server");
    await setCustomerStanding({ guardianUserId: context.userId, ...data });
    return { ok: true as const };
  });

/** Dauerfreigabe widerrufen: Die Eltern werden danach wieder wie gewohnt gefragt. */
export const revokeStandingApprovalFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { revokeStandingApproval } = await import("@/lib/server/standing-approvals.server");
    await revokeStandingApproval(context.userId, data.id);
    return { ok: true as const };
  });

export const setChildPausedFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ childId: z.string().uuid(), paused: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { setChildPaused } = await import("@/lib/server/guardian.server");
    await setChildPaused(context.userId, data.childId, data.paused);
    return { ok: true as const };
  });

/** Eltern geben die ausdrückliche Einwilligung zur Nutzung durch das Kind (nur mit verifiziertem Eltern-Konto). */
export const confirmGuardianConsentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ childId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { confirmGuardianConsent } = await import("@/lib/server/guardian.server");
    await confirmGuardianConsent(context.userId, data.childId);
    return { ok: true as const };
  });

/** Eltern beenden die Verknüpfung; das Kind ist danach für neue Aufträge gesperrt. */
export const endGuardianLinkFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ childId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { endGuardianLink } = await import("@/lib/server/guardian.server");
    await endGuardianLink(context.userId, data.childId);
    return { ok: true as const };
  });
