import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Security-Header (Audit M5/N1)
// ---------------------------------------------------------------------------

/** Ursprung der Supabase-Instanz für die Content-Security-Policy (connect-src). */
function supabaseOrigins(): string[] {
  const raw =
    (typeof process !== "undefined"
      ? process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
      : undefined) ?? "";
  try {
    const url = new URL(raw);
    const ws = url.protocol === "https:" ? "wss:" : "ws:";
    return [url.origin, `${ws}//${url.host}`];
  } catch {
    // Fallback: gehostetes Supabase (*.supabase.co)
    return ["https://*.supabase.co", "wss://*.supabase.co"];
  }
}

function buildCsp(nonce: string): string {
  const connect = ["'self'", ...supabaseOrigins()].join(" ");
  return [
    "default-src 'self'",
    // Inline-Skripte nur mit der Einmal-Kennung dieser Antwort (TanStack Start und das Theme-Skript in __root.tsx).
    // Die Entwicklungsumgebung setzt eigene Inline-Skripte ohne Kennung ein.
    import.meta.env.PROD ? `script-src 'self' 'nonce-${nonce}'` : "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    // Bilder: nur eigene und Uploads aus dem Supabase-Speicher. Fremde Adressen könnten mitlesen, wer ein Angebot ansieht.
    `img-src 'self' data: blob: ${supabaseOrigins()[0]}`,
    `connect-src ${connect}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Nur in Produktion: lokal (http://localhost) würde das die Entwicklung stören.
    ...(import.meta.env.PROD ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/**
 * Setzt die Standard-Sicherheitsheader. Setzt CSP_MODE=report-only in der Umgebung, wird die CSP
 * nur gemeldet statt erzwungen (zum vorsichtigen Einführen, falls etwas blockiert wird).
 */
function withSecurityHeaders(response: Response, nonce: string): Response {
  if (response.status === 101) return response; // WebSocket-Upgrade nicht anfassen
  const headers = new Headers(response.headers);
  const reportOnly = typeof process !== "undefined" && process.env.CSP_MODE === "report-only";
  headers.set(reportOnly ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy", buildCsp(nonce));
  headers.set("Strict-Transport-Security", "max-age=31536000");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  if (!headers.has("Referrer-Policy")) headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  // Seiten und Antworten enthalten persönliche Daten: nirgends zwischenspeichern.
  if (!headers.has("Cache-Control")) headers.set("Cache-Control", "private, no-store");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// ---------------------------------------------------------------------------
// Löschfristen (Ausweiskopien, Nachweise): läuft nach der Antwort im Hintergrund. Jede Serverinstanz fragt höchstens
// alle 30 Minuten nach, die Datenbank lässt insgesamt nur einen Lauf alle 6 Stunden zu.
// ---------------------------------------------------------------------------
let lastRetentionCheck = 0;

function scheduleRetention(ctx: unknown): void {
  const waitUntil = (ctx as { waitUntil?: (p: Promise<unknown>) => void } | undefined)?.waitUntil;
  if (!waitUntil || Date.now() - lastRetentionCheck < 30 * 60_000) return;
  lastRetentionCheck = Date.now();
  waitUntil.call(
    ctx,
    import("@/lib/server/retention.server")
      .then((m) => m.runRetentionIfDue())
      .catch((e) => console.error("[retention]", e)),
  );
}

/**
 * Reicht die Einmal-Kennung an die Seite weiter und überschreibt dabei einen vom Browser mitgeschickten Wert. Nur Seitenaufrufe
 * brauchen sie. Bewusst aus Adresse und Kopfzeilen neu gebaut: Ein Node-Server lässt sich nicht mit new Request(request) kopieren.
 */
function withNonce(request: Request, nonce: string): Request {
  if (request.method !== "GET" && request.method !== "HEAD") return request;
  const headers = new Headers(request.headers);
  headers.set("x-csp-nonce", nonce);
  return new Request(request.url, { method: request.method, headers, signal: request.signal });
}

/** Bilder gehen direkt in den Speicher, Server-Aufrufe enthalten nur Text. */
const MAX_BODY_BYTES = 1_000_000;

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const nonce = crypto.randomUUID().replace(/-/g, "");
    try {
      if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
        return withSecurityHeaders(new Response("Anfrage zu groß.", { status: 413 }), nonce);
      }
      const handler = await getServerEntry();
      scheduleRetention(ctx);
      const response = await handler.fetch(withNonce(request, nonce), env, ctx);
      return withSecurityHeaders(await normalizeCatastrophicSsrResponse(response), nonce);
    } catch (error) {
      // Nur serverseitig loggen: Details (Pfade, Stacktrace) gehören nicht zum Client.
      console.error(error);
      return withSecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
        nonce,
      );
    }
  },
};
