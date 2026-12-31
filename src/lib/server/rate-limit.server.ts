// Server-only: Rate-Limiting über die Datenbankfunktion public.check_rate_limit (Service-Role).
// Nur aus Server-Function-Handlern importieren (per dynamischem `await import(...)`).
//
// Verhalten bei Ausfall: "fail open" - fehlt die Funktion (Migration noch nicht eingespielt) oder
// ist die Datenbank kurz nicht erreichbar, wird NICHT blockiert, sondern nur geloggt. Ein
// Rate-Limit darf die App nie komplett lahmlegen.
import { getRequest } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendSecurityAlert } from "@/lib/server/alert.server";

// Ausfälle des Rate-Limits sollen nicht still bleiben. Gemeldet wird höchstens alle 10 Minuten pro
// Meldungsart (und Serverinstanz), damit ein dauerhafter Ausfall den Webhook nicht flutet.
const ALERT_COOLDOWN_MS = 10 * 60 * 1000;
const lastAlertAt = new Map<string, number>();

async function alertRateLimitProblem(kind: string, title: string, reason?: string): Promise<void> {
  const now = Date.now();
  if (now - (lastAlertAt.get(kind) ?? 0) < ALERT_COOLDOWN_MS) return;
  lastAlertAt.set(kind, now);
  await sendSecurityAlert(title, { grund: reason?.slice(0, 200) });
}

/** Die Meldung nennt die Wartezeit, die wirklich gilt: „ein paar Minuten“ bei einer Stundengrenze führt nur zu weiteren Fehlversuchen. */
function waitMessage(windowSeconds: number): string {
  if (windowSeconds <= 900) return "Zu viele Anfragen. Bitte versuche es in ein paar Minuten erneut.";
  if (windowSeconds <= 3600) return "Zu viele Anfragen. Bitte versuche es in einer Stunde noch einmal.";
  return "Zu viele Anfragen für heute. Bitte versuche es morgen noch einmal.";
}

export class RateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RateLimitError";
  }
}

/** IP des Aufrufers. Auf Cloudflare Workers setzt Cloudflare cf-connecting-ip selbst (nicht fälschbar). */
export function getClientIp(): string | null {
  try {
    const request = getRequest();
    const ip = request?.headers.get("cf-connecting-ip")?.trim();
    return ip || null;
  } catch {
    return null;
  }
}

/**
 * Wer zählt bei Grenzen je IP als derselbe Anschluss? Bei IPv6 gehört ein ganzes /64-Netz zu einem Anschluss. Würde jede einzelne
 * Adresse zählen, hätte jemand mit IPv6 praktisch unbegrenzt viele Versuche.
 */
export function ipSubject(ip: string): string {
  if (!ip.includes(":")) return ip;
  // IPv4 in IPv6-Schreibweise (::ffff:1.2.3.4) meint einen einzelnen Anschluss
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];
  const [head, tail] = ip.toLowerCase().split("%")[0].split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/** Damit Adressen nicht im Klartext in der Datenbank landen. */
export async function shortHash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest).slice(0, 8))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

interface RateLimitInput {
  /** Name der Aktion, z. B. "send_message" */
  action: string;
  /** Schlüssel, z. B. die Nutzer-ID oder ein Hash der IP */
  key: string;
  max: number;
  windowSeconds: number;
  message?: string;
}

/** Wirft RateLimitError, wenn das Limit überschritten ist. */
export async function enforceRateLimit(input: RateLimitInput): Promise<void> {
  const allowed = await checkRateLimit(input);
  if (!allowed) throw new RateLimitError(input.message ?? waitMessage(input.windowSeconds));
}

/** Wie enforceRateLimit, liefert aber true/false statt zu werfen (z. B. für "E-Mail nur alle 5 Minuten"). */
export async function checkRateLimit({ action, key, max, windowSeconds }: RateLimitInput): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin.rpc("check_rate_limit", {
      _bucket: `${action}:${key}`,
      _max: max,
      _window_seconds: windowSeconds,
    });
    if (error) throw error;
    return data !== false;
  } catch (err) {
    const reason = (err as Error)?.message;
    console.error("[rate-limit] Prüfung nicht möglich, Anfrage wird durchgelassen:", reason);
    await alertRateLimitProblem(
      "check_failed",
      "Rate-Limit nicht verfügbar - Anfragen werden ohne Begrenzung durchgelassen",
      reason,
    );
    return true;
  }
}

/**
 * Nimmt den letzten gezählten Treffer zurück, wenn die Aktion danach doch gescheitert ist. Wirft nie: Schlimmstenfalls bleibt
 * ein Treffer zu viel stehen, die eigentliche Fehlermeldung darf das nicht verdecken.
 */
export async function releaseUserRateLimit(userId: string, action: string): Promise<void> {
  try {
    const { data, error } = await supabaseAdmin
      .from("rate_limit_hits")
      .select("id")
      .eq("bucket", `${action}:${userId}`)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (!data) return;
    const { error: deleteError } = await supabaseAdmin.from("rate_limit_hits").delete().eq("id", data.id);
    if (deleteError) throw deleteError;
  } catch (err) {
    console.error("[rate-limit] Treffer nicht zurückgenommen:", (err as Error)?.message);
  }
}

/** Limit pro angemeldetem Nutzer. */
export function enforceUserRateLimit(userId: string, action: string, max: number, windowSeconds: number, message?: string) {
  return enforceRateLimit({ action, key: userId, max, windowSeconds, message });
}

/** Limit pro IP für öffentliche Endpunkte (ohne Anmeldung). Ohne erkennbare IP (lokale Entwicklung) kein Limit. */
export async function enforceIpRateLimit(action: string, max: number, windowSeconds: number) {
  const ip = getClientIp();
  if (!ip) {
    // Lokal normal. Im Betrieb heißt das: Die IP ist nicht erkennbar (z. B. nicht hinter Cloudflare),
    // und alle öffentlichen Endpunkte (Token-Abfragen, Eltern-Registrierung) sind ungebremst.
    if (import.meta.env.PROD) {
      await alertRateLimitProblem(
        "no_ip",
        "Rate-Limit pro IP wirkungslos - keine Client-IP erkennbar",
        `Aktion: ${action}`,
      );
    }
    return;
  }
  await enforceRateLimit({ action, key: await shortHash(ipSubject(ip)), max, windowSeconds });
}
