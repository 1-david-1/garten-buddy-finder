// Server-only: Prüfcodes, Fingerabdrücke geprüfter Identitäten und Zugriff auf Ausweiskopien.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  ID_CODE_VALID_HOURS,
  newIdCheckCode,
  normalizeIdName,
  type IdFacts,
} from "@/lib/id-check";

// Die neuen Tabellen stehen noch nicht in types.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabaseAdmin as any;

/** Aktueller Prüfcode des Kontos; ist er abgelaufen oder fehlt er, wird ein neuer vergeben. */
export async function currentIdCode(
  userId: string,
): Promise<{ code: string; expiresAt: string }> {
  const { data, error } = await db
    .from("id_check_codes")
    .select("code, expires_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (data && new Date(data.expires_at).getTime() > Date.now())
    return { code: data.code, expiresAt: data.expires_at };
  const next = {
    code: newIdCheckCode(),
    expires_at: new Date(
      Date.now() + ID_CODE_VALID_HOURS * 3_600_000,
    ).toISOString(),
  };
  const { error: saveError } = await db
    .from("id_check_codes")
    .upsert({ user_id: userId, ...next }, { onConflict: "user_id" });
  if (saveError) throw saveError;
  return { code: next.code, expiresAt: next.expires_at };
}

/** Löst den Code bei der Einreichung ein (einmalig). Wirft "id_code_expired", wenn keiner mehr gültig ist. */
export async function redeemIdCode(userId: string): Promise<string> {
  const { data, error } = await db
    .from("id_check_codes")
    .delete()
    .eq("user_id", userId)
    .gt("expires_at", new Date().toISOString())
    .select("code")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("id_code_expired");
  return data.code as string;
}

const MAX_DECLINED = 5;

/** Nach mehreren Ablehnungen kein weiterer Upload: Wer immer wieder scheitert, muss sich persönlich melden. */
export async function assertAttemptsLeft(
  userId: string,
  kind: "identity" | "youth_documents",
) {
  const { count, error } = await supabaseAdmin
    .from("verification_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", kind)
    .eq("status", "declined")
    .gte("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString());
  if (error) throw error;
  if ((count ?? 0) >= MAX_DECLINED) throw new Error("too_many_attempts");
}

export function fingerprintConfigured(): boolean {
  return (process.env.ID_FINGERPRINT_SECRET ?? "").length >= 32;
}

async function fingerprint(
  facts: Pick<IdFacts, "name" | "birthdate">,
): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(process.env.ID_FINGERPRINT_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    enc.encode(`${normalizeIdName(facts.name)}|${facts.birthdate}`),
  );
  return Array.from(new Uint8Array(mac), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * Gibt es diese Person schon? Gesperrte Personen werden nie freigegeben. Ein zweites Konto derselben Person braucht die
 * ausdrückliche Bestätigung des Prüfers (z. B. Namensvetter mit gleichem Geburtsdatum).
 */
export async function assertUniqueIdentity(
  userId: string,
  facts: IdFacts,
  allowDuplicate: boolean,
): Promise<string | null> {
  if (!fingerprintConfigured()) return null;
  const fp = await fingerprint(facts);
  const { data, error } = await db
    .from("identity_fingerprints")
    .select("user_id, blocked")
    .eq("fingerprint", fp)
    .neq("user_id", userId);
  if (error) throw error;
  const others = (data ?? []) as { user_id: string; blocked: boolean }[];
  if (others.some((o) => o.blocked)) throw new Error("identity_blocked");
  if (others.length > 0 && !allowDuplicate)
    throw new Error("identity_duplicate");
  return fp;
}

export async function saveFingerprint(userId: string, fp: string | null) {
  if (!fp) return;
  const { error } = await db
    .from("identity_fingerprints")
    .upsert({ user_id: userId, fingerprint: fp }, { onConflict: "user_id" });
  if (error) throw error;
}

/**
 * Die Anfrage für diese Entscheidung reservieren: Prüfen zwei Admins gleichzeitig, zählt nur die erste Entscheidung. `undo` macht sie
 * wieder offen, wenn danach etwas schiefgeht.
 */
export async function claimRequest(requestId: string, status: "approved" | "declined", decidedAt: string) {
  const { data, error } = await db
    .from("verification_requests")
    .update({ status, decided_at: decidedAt })
    .eq("id", requestId)
    .eq("status", "pending")
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("already_decided");
  return async function undo() {
    await db.from("verification_requests").update({ status: "pending", decided_at: null }).eq("id", requestId).eq("status", status);
  };
}

export async function hasLiveCheck(userId: string): Promise<boolean> {
  const { data, error } = await db
    .from("verification_results")
    .select("live_checked_at")
    .eq("user_id", userId)
    .eq("status", "verified")
    .maybeSingle();
  if (error) throw error;
  return Boolean(data?.live_checked_at);
}

/** Vermerkt, dass das Team die Person selbst gesehen und mit dem Ausweis verglichen hat. Nur für geprüfte Konten. */
export async function saveLiveCheck(userId: string) {
  const { data, error } = await db
    .from("verification_results")
    .update({ live_checked_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("status", "verified")
    .select("user_id");
  if (error) throw error;
  if (!data?.length) throw new Error("not_verified");
}
