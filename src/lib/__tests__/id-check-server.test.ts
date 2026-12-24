import { beforeEach, describe, expect, it, vi } from "vitest";

// Kleine Nachbildung der Datenbank: jede Abfrage liefert die Zeilen, die der Test für die Tabelle hinterlegt.
const rows: Record<string, unknown[]> = {};
const saved: Record<string, unknown[]> = {};
vi.mock("@/integrations/supabase/client.server", () => {
  const query = (table: string) => {
    const result = () => ({
      data: rows[table] ?? [],
      count: (rows[table] ?? []).length,
      error: null,
    });
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "neq", "gt", "gte", "delete", "update"])
      q[m] = () => q;
    q.upsert = (row: unknown) => {
      (saved[table] ??= []).push(row);
      return Promise.resolve({ error: null });
    };
    q.maybeSingle = () =>
      Promise.resolve({ data: (rows[table] ?? [])[0] ?? null, error: null });
    q.then = (ok: (v: unknown) => unknown) =>
      Promise.resolve(result()).then(ok);
    return q;
  };
  return { supabaseAdmin: { from: query } };
});

import {
  assertAttemptsLeft,
  assertUniqueIdentity,
  currentIdCode,
  hasLiveCheck,
  redeemIdCode,
  saveFingerprint,
  saveLiveCheck,
} from "../server/id-check.server";

const facts = {
  name: "Jörg Müller",
  birthdate: "1980-05-01",
  expires: "2030-01-01",
};

describe("Ausweisprüfung auf dem Server", () => {
  beforeEach(() => {
    for (const k of Object.keys(rows)) delete rows[k];
    for (const k of Object.keys(saved)) delete saved[k];
    process.env.ID_FINGERPRINT_SECRET = "x".repeat(40);
  });

  it("vergibt einen neuen Code, wenn der alte abgelaufen ist", async () => {
    rows.id_check_codes = [
      { code: "GM-AAA-AAA", expires_at: "2020-01-01T00:00:00Z" },
    ];
    expect((await currentIdCode("u")).code).not.toBe("GM-AAA-AAA");
    expect(saved.id_check_codes).toHaveLength(1);
    rows.id_check_codes = [
      { code: "GM-AAA-AAA", expires_at: "2999-01-01T00:00:00Z" },
    ];
    expect((await currentIdCode("u")).code).toBe("GM-AAA-AAA");
  });

  it("ohne gültigen Code keine Einreichung", async () => {
    await expect(redeemIdCode("u")).rejects.toThrow("id_code_expired");
  });

  it("nach fünf Ablehnungen ist Schluss", async () => {
    rows.verification_requests = [1, 2, 3, 4];
    await expect(assertAttemptsLeft("u", "identity")).resolves.toBeUndefined();
    rows.verification_requests = [1, 2, 3, 4, 5];
    await expect(assertAttemptsLeft("u", "identity")).rejects.toThrow(
      "too_many_attempts",
    );
  });

  it("gesperrte Personen kommen auch mit Bestätigung nicht durch, Doppelkonten nur damit", async () => {
    rows.identity_fingerprints = [{ user_id: "alt", blocked: false }];
    await expect(assertUniqueIdentity("u", facts, false)).rejects.toThrow(
      "identity_duplicate",
    );
    await expect(assertUniqueIdentity("u", facts, true)).resolves.toMatch(
      /^[0-9a-f]{64}$/,
    );
    rows.identity_fingerprints = [{ user_id: "alt", blocked: true }];
    await expect(assertUniqueIdentity("u", facts, true)).rejects.toThrow(
      "identity_blocked",
    );
  });

  it("der Fingerabdruck hängt nicht von der Schreibweise ab und enthält keine Klardaten", async () => {
    const a = await assertUniqueIdentity("u", facts, false);
    const b = await assertUniqueIdentity(
      "u",
      { ...facts, name: "JOERG  MUELLER" },
      false,
    );
    expect(a).toBe(b);
    await saveFingerprint("u", a);
    expect(JSON.stringify(saved.identity_fingerprints)).not.toMatch(
      /mueller|1980/i,
    );
  });

  it("ohne Schlüssel wird kein Fingerabdruck gespeichert", async () => {
    process.env.ID_FINGERPRINT_SECRET = "";
    expect(await assertUniqueIdentity("u", facts, false)).toBeNull();
  });

  it("persönlicher Abgleich geht nur bei geprüften Konten", async () => {
    expect(await hasLiveCheck("u")).toBe(false);
    await expect(saveLiveCheck("u")).rejects.toThrow("not_verified");
  });
});
