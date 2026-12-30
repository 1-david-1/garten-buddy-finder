// Das Prüfskript für den SQL-Editor muss zu den Migrationen passen. Sonst rät es dazu, alte, unsichere Regeln wieder einzuspielen.
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./helpers/test-db";

const script = readFileSync("supabase/diagnostics/check_database.sql", "utf-8");
let t: TestDb;
beforeAll(async () => { t = await createTestDb(); }, 120_000);
const notOk = async () => ((await t.db.exec(script)).at(-1)!.rows as { migration: string; status: string; fehlt: string }[]).filter((r) => r.status !== "OK");

describe("supabase/diagnostics/check_database.sql", () => {
  it("meldet bei vollständig eingespielter Datenbank überall OK", async () => {
    expect(await notOk()).toEqual([]);
  });
  it("nennt nur Migrationen, die es gibt", () => {
    const files = new Set(readdirSync("supabase/migrations").map((f) => f.replace(/\.sql$/, "")));
    const named = [...script.matchAll(/^ {4}\('(\d{14}_[^']+)', '/gm)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(200);
    expect(named.filter((n) => !files.has(n))).toEqual([]);
  });
  it("schlägt Alarm, wenn eine entfernte Zugriffsregel wieder da ist", async () => {
    await t.db.exec(readFileSync("supabase/migrations/20260725090000_user_roles_public_select.sql", "utf-8"));
    expect(await notOk()).toEqual([expect.objectContaining({ status: "GEFAHR", fehlt: "Any authenticated user can view all roles" })]);
  });
});
