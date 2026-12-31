// Passt der App-Code zu den Rechten aus 20261225000000_security_lockdown.sql? Statisch geprüft, damit ein
// verbotener Zugriff auffällt, bevor er bei einem Nutzer als Fehler ankommt.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const src = resolve(process.cwd(), "src");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === "__tests__" || f === "integrations" ? [] : files(p);
    return /\.tsx?$/.test(f) ? [p] : [];
  });
}
/** Alle Abfragen über den Zugang des Nutzers (nicht supabaseAdmin): [Tabelle, Aufrufkette bis zum Semikolon, Datei] */
const userQueries = files(src).flatMap((path) => {
  const text = readFileSync(path, "utf-8");
  return [...text.matchAll(/(?<![A-Za-z])supabase\s*\.from\("(\w+)"(?: as never)?\)([\s\S]*?)(?=;|\bsupabase(?:Admin)?\s*\.(?:from|rpc)|\bfunction\b)/g)].map((m) => ({
    table: m[1],
    chain: m[2],
    where: `${path.slice(src.length + 1)}: ${m[2].replace(/\s+/g, " ").slice(0, 120)}`,
  }));
});

describe("Zugriffe mit dem Zugang des Nutzers", () => {
  it("findet überhaupt Abfragen (Selbsttest)", () => {
    expect(userQueries.length).toBeGreaterThan(40);
  });
  it("liest aus profiles nur freigegebene Spalten", () => {
    const hidden = /select\(\s*\)|select\(\s*"\*"|postal_code|ust_id|notification_prefs|suspended_at|verification_method|reverification_required_at/;
    const bad = userQueries.filter((q) => {
      if (q.table !== "profiles") return false;
      const select = q.chain.match(/\.select\([\s\S]*?\)/)?.[0] ?? "";
      return hidden.test(select);
    });
    expect(bad.map((b) => b.where)).toEqual([]);
  });
  it("schreibt nicht direkt in Tabellen, die nur der Server oder die Datenbank ändert", () => {
    const allowed: Record<string, RegExp> = {
      gigs: /\.insert\(/, negotiations: /\.insert\(/, user_reports: /\.insert\(/, profiles: /\.update\(/,
      conversations: /\.insert\(/, messages: /\.insert\(/, reviews: /\.(insert|update)\(/, service_listings: /\.(insert|update|delete)\(/,
      favorites: /\.(insert|delete)\(/, user_blocks: /\.(insert|delete)\(/, helper_recurring_blocks: /\.(insert|update|delete)\(/,
      conversation_reads: /\.(insert|update|upsert)\(/, profile_private: /\.(insert|update|upsert)\(/, notifications: /\.update\(/,
      gig_safety_confirmations: /\.insert\(/, user_consents: /\.(insert|upsert)\(/, admin_settings: /\.update\(/,
    };
    const bad = userQueries.filter((q) => {
      const write = q.chain.match(/\.(insert|update|upsert|delete)\(/)?.[0];
      return write && !allowed[q.table]?.test(write);
    });
    expect(bad.map((b) => `${b.table} ${b.where}`)).toEqual([]);
  });
  it("ruft nur freigegebene Datenbank-Funktionen auf", () => {
    const migration = (name: string) => readFileSync(resolve(process.cwd(), "supabase/migrations", name), "utf-8");
    const sql = migration("20261225000000_security_lockdown.sql");
    const later = migration("20261225173604_reschedule_proposals.sql");
    const agreement = migration("20261231110000_agreement_and_deletion.sql");
    const rest = migration("20261231130000_remaining_fixes.sql");
    const chatBan = migration("20261231150000_chat_ban.sql");
    const granted = new Set([
      ...[...chatBan.matchAll(/GRANT EXECUTE ON FUNCTION public\.(\w+)\(/g)].map((m) => m[1]),
      ...[...rest.matchAll(/GRANT EXECUTE ON FUNCTION public\.(\w+)\(/g)].map((m) => m[1]),
      ...[...sql.slice(sql.indexOf("GRANT EXECUTE ON FUNCTION public.get_public_settings")).matchAll(/public\.(\w+)\(/g)].map((m) => m[1]),
      ...[...agreement.matchAll(/GRANT EXECUTE ON FUNCTION public\.(\w+)\(/g)].map((m) => m[1]),
      ...[...later.matchAll(/GRANT EXECUTE ON FUNCTION public\.(\w+)\(/g)].map((m) => m[1]),
    ]);
    const called = files(src).flatMap((path) =>
      [...readFileSync(path, "utf-8").matchAll(/(?<![A-Za-z])supabase\.rpc\(\s*"(\w+)"/g)].map((m) => m[1]),
    );
    expect(called.length).toBeGreaterThan(10);
    expect([...new Set(called)].filter((f) => !granted.has(f))).toEqual([]);
  });
});
