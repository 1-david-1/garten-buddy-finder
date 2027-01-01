// Server-only: fragt Cloudflare, ob das Ergebnis der Sicherheitsprüfung echt ist. Nur aus Server-Function-Handlern importieren.
import { getSiteUrl } from "@/lib/server/email.server";
import { getClientIp } from "@/lib/server/rate-limit.server";
import { CHECK_TEXT, type CheckAction } from "@/lib/turnstile";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

interface Verdict {
  success?: unknown;
  hostname?: string;
  action?: string;
  "error-codes"?: string[];
  metadata?: { result_with_testing_key?: boolean };
}

export const turnstileConfigured = () => Boolean(process.env.TURNSTILE_SECRET?.trim());

/** Seiten, auf denen die Prüfung gelaufen sein darf. Ohne Eintrag die Adresse der App. */
function allowedHosts(): string[] {
  const listed = (process.env.TURNSTILE_HOSTNAMES ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  return listed.length ? listed : [new URL(getSiteUrl()).hostname];
}

/** Wirft, wenn es kein klares Ja von Cloudflare gibt. Auch bei Ausfall oder fehlendem Schlüssel geht es nicht weiter. */
export async function requireSecurityCheck(token: string | undefined, action: CheckAction): Promise<void> {
  const secret = process.env.TURNSTILE_SECRET?.trim();
  if (!secret) {
    console.error("[turnstile] TURNSTILE_SECRET fehlt. Anfragen werden abgelehnt.");
    throw new Error(CHECK_TEXT.unavailable);
  }
  if (!token || token.length > 2048) throw new Error(CHECK_TEXT.rejected);

  let verdict: Verdict;
  try {
    const ip = getClientIp();
    const response = await fetch(SITEVERIFY, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(10_000),
    });
    verdict = (await response.json()) as Verdict;
  } catch (e) {
    console.error("[turnstile] Cloudflare nicht erreichbar:", (e as Error)?.message);
    throw new Error(CHECK_TEXT.unavailable);
  }

  const codes = verdict.success === true ? [] : (verdict["error-codes"] ?? []);
  if (codes.some((c) => /secret|internal-error/.test(c))) {
    console.error("[turnstile] Prüfung nicht möglich:", codes.join(", "));
    throw new Error(CHECK_TEXT.unavailable);
  }
  // Cloudflares Testschlüssel melden immer example.com und kein Formular.
  if (import.meta.env.DEV && verdict.success === true && verdict.metadata?.result_with_testing_key) return;
  const hostOk = allowedHosts().includes((verdict.hostname ?? "").toLowerCase());
  if (verdict.success !== true || verdict.action !== action || !hostOk) {
    console.warn("[turnstile] Abgelehnt:", codes.join(", ") || `${verdict.action} auf ${verdict.hostname}`);
    throw new Error(CHECK_TEXT.rejected);
  }
}
