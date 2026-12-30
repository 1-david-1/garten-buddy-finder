// Server-only: Anmeldung per E-Mail-Link und Code. Ablauf und Regeln: supabase/migrations/20261230210000_email_login.sql
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { addressEmail, addressMessage, addressOf } from "@/lib/address";
import { emailTemplate, getEmailConfig, getSiteUrl, sendEmail } from "@/lib/server/email.server";

/** __Host-: nur über HTTPS und nur von dieser Adresse gesetzt. Lokal ohne HTTPS geht das nicht. */
const COOKIE = import.meta.env.DEV ? "gm-anmeldung" : "__Host-gm-anmeldung";
const COOKIE_OPTIONS = { httpOnly: true, secure: !import.meta.env.DEV, sameSite: "strict", path: "/" } as const;

const randomToken = () =>
  [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Prüfsumme mit Server-Schlüssel: Sechs Ziffern ließen sich sonst aus der Datenbank zurückrechnen. */
async function seal(kind: "link" | "device" | "code", value: string): Promise<string> {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("SUPABASE_SERVICE_ROLE_KEY fehlt.");
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sum = await crypto.subtle.sign("HMAC", key, enc.encode(`email-login:${kind}:${value}`));
  return [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Sechs Ziffern, jede Zahl gleich wahrscheinlich */
function randomCode(): string {
  const limit = 4_294_000_000;
  let n = limit;
  while (n >= limit) n = crypto.getRandomValues(new Uint32Array(1))[0];
  return String(n % 1_000_000).padStart(6, "0");
}

const readDevice = () => {
  const value = getCookie(COOKIE);
  return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
};

export async function emailLoginAvailable(): Promise<boolean> {
  if (!getEmailConfig().resendConfigured) return false;
  const { error } = await supabaseAdmin.from("email_logins").select("id").limit(1);
  return !error;
}

/** Verschickt den Link, wenn es ein passendes Konto gibt. Was passiert ist, erfährt der Aufrufer bewusst nicht. */
export async function startEmailLogin(email: string, next: string | undefined): Promise<void> {
  // Derselbe Schlüssel für alle Anforderungen dieses Browsers: So gilt auch der Link aus der ersten von zwei Mails.
  const device = readDevice() ?? randomToken();
  setCookie(COOKIE, device, { ...COOKIE_OPTIONS, maxAge: 15 * 60 });
  const link = randomToken();
  const { data: userId, error } = await supabaseAdmin.rpc("start_email_login", {
    _email: email,
    _link_hash: await seal("link", link),
    _device_hash: await seal("device", device),
  });
  if (error) throw error;
  if (!userId) return;
  const { data, error: userError } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (userError || !data.user?.email) return console.error("[email-login] Konto nicht geladen", userError?.message);

  const address = addressOf(data.user.user_metadata);
  // Hinter dem # landet der Schlüssel in keinem Server-Protokoll.
  const hash = new URLSearchParams({ link, ...(next ? { next } : {}) });
  const html = emailTemplate({
    heading: "Bei GreenMatch anmelden",
    bodyLines: [
      "Tippe auf den Knopf, um dich anzumelden. Der Link gilt 10 Minuten und nur einmal.",
      "Auf einem anderen Gerät zeigt die Seite einen Code. Gib ihn nur dort ein, wo du die Anmeldung selbst begonnen hast, und verrate ihn niemandem.",
    ],
    ctaLabel: "Anmelden",
    ctaUrl: `${getSiteUrl()}/anmelden-link#${hash}`,
    footer: "Du wolltest dich nicht anmelden? Dann musst du nichts tun. Ohne diesen Link kommt niemand auf diesem Weg in dein Konto.",
  });
  await sendEmail({
    to: data.user.email,
    subject: addressMessage("Anmelden bei GreenMatch", address),
    html: addressEmail(html, address),
  });
}

/** Einmal-Schlüssel, den der Browser bei Supabase gegen die Anmeldung tauscht. */
async function sessionKey(userId: string): Promise<string> {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error || !data.user?.email) throw error ?? new Error("Konto ohne E-Mail-Adresse");
  const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: data.user.email });
  if (link.error) throw link.error;
  deleteCookie(COOKIE, COOKIE_OPTIONS);
  return link.data.properties.hashed_token;
}

export type OpenedLink = { result: "login"; tokenHash: string } | { result: "code"; code: string } | { result: "invalid" };

export async function openEmailLogin(link: string): Promise<OpenedLink> {
  const code = randomCode();
  const { data, error } = await supabaseAdmin.rpc("open_email_login", {
    _link_hash: await seal("link", link),
    // Ohne Cookie ein Wert, der zu keinem Browser gehört
    _device_hash: await seal("device", readDevice() ?? randomToken()),
    _code_hash: await seal("code", code),
  });
  if (error) throw error;
  const opened = data as { result?: string; user_id?: string } | null;
  if (opened?.result === "login" && opened.user_id) return { result: "login", tokenHash: await sessionKey(opened.user_id) };
  if (opened?.result === "code") return { result: "code", code };
  return { result: "invalid" };
}

/** null: Code falsch, abgelaufen oder zu oft versucht. Welches davon, bleibt offen. */
export async function redeemEmailLoginCode(code: string): Promise<string | null> {
  const device = readDevice();
  if (!device) return null;
  const { data: userId, error } = await supabaseAdmin.rpc("redeem_email_login_code", {
    _device_hash: await seal("device", device),
    _code_hash: await seal("code", code),
  });
  if (error) throw error;
  return userId ? sessionKey(userId) : null;
}
