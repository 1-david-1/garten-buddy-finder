import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * Ohne Anmeldung aufrufbar: schickt den Link für ein neues Passwort. `sent: false` heißt, dass unser Versand gerade nicht geht.
 * Gibt es kein Konto, lautet die Antwort trotzdem `sent: true`, sonst ließe sich abfragen, wer angemeldet ist.
 */
export const sendPasswordResetMail = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({ email: z.string().trim().toLowerCase().email().max(200) })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ sent: boolean }> => {
    const { enforceIpRateLimit, enforceRateLimit, shortHash } =
      await import("@/lib/server/rate-limit.server");
    await enforceIpRateLimit("password_reset", 30, 3600);
    await enforceRateLimit({
      action: "password_reset_mail",
      key: await shortHash(data.email),
      max: 10,
      windowSeconds: 3600,
    });
    const { mailPasswordLink } =
      await import("@/lib/server/password-reset.server");
    return { sent: await mailPasswordLink(data.email) };
  });
