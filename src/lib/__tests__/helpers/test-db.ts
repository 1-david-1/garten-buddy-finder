// Echte Postgres-Datenbank (PGlite, läuft im Test-Prozess) mit allen Migrationen aus supabase/migrations.
// Nichts davon berührt die echte Supabase-Datenbank.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

export type TestDb = Awaited<ReturnType<typeof createTestDb>>;
export type Row = Record<string, any>;

export async function createTestDb() {
  const db = new PGlite({ extensions: { pgcrypto } });
  const root = resolve(process.cwd(), "supabase");
  await db.exec(readFileSync(resolve(root, "tests/stubs.sql"), "utf-8"));
  // Wie in einem echten Supabase-Projekt: neue Tabellen und Funktionen sind zunächst für ALLE Rollen freigegeben.
  await db.exec(`
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
  `);
  const dir = resolve(root, "migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    try {
      await db.exec(`BEGIN;${readFileSync(resolve(dir, file), "utf-8")};COMMIT;`);
    } catch (e) {
      throw new Error(`Migration ${file}: ${(e as Error).message}`);
    }
  }

  /**
   * Führt SQL als angemeldeter Nutzer aus - genau die Rechte, die jeder mit dem öffentlichen Schlüssel hat.
   * aal: Ohne Angabe sind Admins mit zweitem Schritt angemeldet (aal2), alle anderen nur mit dem ersten. null: Claim fehlt.
   */
  async function as(userId: string | null, sql: string, params: unknown[] = [], aal?: "aal1" | "aal2" | null): Promise<Row[]> {
    await db.exec("BEGIN");
    try {
      const admin = await db.query("SELECT 1 FROM public.user_roles WHERE user_id = $1 AND role = 'admin'", [userId]);
      const level = aal === undefined ? (admin.rows.length ? "aal2" : "aal1") : aal;
      await db.query("SELECT set_config('request.jwt.claim.aal', $1, true)", [level ?? ""]);
      await db.exec(`SET LOCAL ROLE ${userId ? "authenticated" : "anon"}`);
      await db.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
      const res = await db.query<Row>(sql, params as any[]);
      await db.exec("COMMIT");
      return res.rows.length > 0 ? res.rows : Array.from({ length: res.affectedRows ?? 0 }, () => ({}));
    } catch (e) {
      await db.exec("ROLLBACK");
      throw e;
    }
  }
  /** Server / SQL-Editor: ohne Einschränkungen. */
  async function sys(sql: string, params: unknown[] = []): Promise<Row[]> {
    return (await db.query<Row>(sql, params as any[])).rows;
  }
  return { db, as, sys };
}
