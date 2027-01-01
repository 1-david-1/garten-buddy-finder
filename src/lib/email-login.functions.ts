import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { loginNextPath } from "@/lib/login-next";

/** So lange dauert die Antwort mindestens. Sonst verriete die Zeit für den Mailversand, ob es das Konto gibt. */
const SAME_TIME_MS = 1500;

/** Steht die Anmeldung per E-Mail bereit (Migration eingespielt, Mailversand eingerichtet)? */
export const getLoginOptions = createServerFn({ method: "GET" }).handler(async (): Promise<{ emailLogin: boolean }> => {
  const { emailLoginAvailable } = await import("@/lib/server/email-login.server");
  return { emailLogin: await emailLoginAvailable() };
});

/** Ohne Anmeldung aufrufbar. Die Antwort ist immer gleich, egal ob eine Mail rausging. */
export const requestEmailLogin = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        email: z.string().trim().toLowerCase().email().max(200),
        next: z.string().max(300).optional(),
        /** Ergebnis der Sicherheitsprüfung */
        check: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { enforceIpRateLimit, enforceRateLimit, shortHash } = await import("@/lib/server/rate-limit.server");
    await enforceIpRateLimit("email_login", 20, 3600);
    // Vor der Grenze je Adresse: Sonst könnten Bots sie für andere aufbrauchen.
    const { requireSecurityCheck } = await import("@/lib/server/turnstile.server");
    await requireSecurityCheck(data.check, "login-link");
    await enforceRateLimit({ action: "email_login_mail", key: await shortHash(data.email), max: 6, windowSeconds: 3600 });
    const { startEmailLogin } = await import("@/lib/server/email-login.server");
    await Promise.all([
      startEmailLogin(data.email, loginNextPath(data.next)).catch((e: Error) =>
        console.error("[email-login] Link nicht verschickt:", e.message),
      ),
      new Promise((resolve) => setTimeout(resolve, SAME_TIME_MS)),
    ]);
    return { ok: true as const };
  });

/** Knopf auf der Seite, die der Link öffnet. */
export const openEmailLoginLink = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ link: z.string().regex(/^[a-f0-9]{64}$/) }).parse(input))
  .handler(async ({ data }) => {
    const { enforceIpRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceIpRateLimit("email_login_open", 60, 3600);
    const { openEmailLogin } = await import("@/lib/server/email-login.server");
    return openEmailLogin(data.link);
  });

export const submitEmailLoginCode = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ code: z.string().regex(/^\d{6}$/) }).parse(input))
  .handler(async ({ data }): Promise<{ tokenHash: string | null }> => {
    const { enforceIpRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceIpRateLimit("email_login_code", 30, 3600);
    const { redeemEmailLoginCode } = await import("@/lib/server/email-login.server");
    return { tokenHash: await redeemEmailLoginCode(data.code) };
  });
