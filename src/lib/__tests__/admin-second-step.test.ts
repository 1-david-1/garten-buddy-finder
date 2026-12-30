/* eslint-disable @typescript-eslint/no-explicit-any */
// Zweiter Anmeldeschritt für Admins: Ohne Code aus der Authenticator-App (aal2) hat ein Admin nirgends Admin-Rechte.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { hasSecondFactor, secondStepDone } from "../second-step";
import { P, S, gig, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";

vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));

const { C, V, H, Y, A, A2 } = P;
const MIGRATION = readFileSync(resolve("supabase/migrations/20261230220000_admin_second_step.sql"), "utf-8");
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  const day = await seed(t);
  await gig(C, day);
  await t.sys("insert into admin_audit_log(admin_id,action) values($1,'test')", [A2]);
  await t.sys("insert into app_feedback(mood,side) values('good','customer')");
}, 120_000);

const isAdmin = async (user: string, aal?: "aal1" | "aal2" | null) => (await t.as(user, "select has_role($1,'admin') v", [user], aal))[0].v;
/** Was sieht diese Person in jeder Tabelle? */
async function visible(user: string, aal: "aal1" | "aal2" | null) {
  const tables = await t.sys("select tablename n from pg_tables where schemaname='public' order by 1");
  const out: Record<string, number | string> = {};
  for (const { n } of tables) {
    // Die eigene Admin-Rolle darf jeder Admin sehen, sonst wüsste die App nicht, dass sie nach dem Code fragen muss.
    const where = n === "user_roles" ? ` where not (user_id='${user}' and role='admin')` : "";
    out[n] = await t.as(user, `select count(*)::int c from public."${n}"${where}`, [], aal).then((r) => r[0].c, () => "gesperrt");
  }
  return out;
}

describe("Datenbank", () => {
  it("nur mit zweitem Schritt gilt ein Admin als Admin", async () => {
    expect(await isAdmin(A, "aal2")).toBe(true);
    // false, nicht NULL: „IF NOT has_role(...)“ ließe NULL durch
    expect(await isAdmin(A, "aal1")).toBe(false);
    expect(await isAdmin(A, null)).toBe(false);
  });
  it("ohne zweiten Schritt sieht ein Admin in keiner Tabelle mehr als dasselbe Konto ohne Admin-Rolle", async () => {
    const [full, first, missing] = [await visible(A, "aal2"), await visible(A, "aal1"), await visible(A, null)];
    await t.sys("delete from user_roles where user_id=$1", [A]);
    const plain = await visible(A, "aal1");
    await t.sys("insert into user_roles(user_id,role) values($1,'admin')", [A]);
    expect(first).toEqual(plain);
    expect(missing).toEqual(plain);
    // Gegenprobe: Mit zweitem Schritt ist mehr zu sehen, der Vergleich misst also etwas.
    for (const table of ["admin_audit_log", "admin_settings", "gigs", "profile_private", "user_roles"]) {
      expect(full[table], table).toBeGreaterThan(Number(plain[table]) || 0);
    }
  });
  it("ohne zweiten Schritt ändert ein Admin nichts und vergibt keine Rollen", async () => {
    const attempts: [string, unknown[]][] = [
      ["update admin_settings set value='true' where key='maintenance_mode' returning key", []],
      ["update profiles set trust_score=1 where id=$1 returning id", [C]],
      ["insert into user_roles(user_id,role) values($1,'admin') returning user_id", [C]],
      ["delete from user_roles where user_id=$1 returning user_id", [A2]],
      ["select log_admin_action('x')", []],
    ];
    for (const [sql, params] of attempts) {
      for (const aal of ["aal1", null] as const) {
        expect(await t.as(A, sql, params, aal).catch(() => []), `${sql} ${aal}`).toEqual([]);
      }
    }
    await t.as(A, "select log_admin_action('mit Code')", [], "aal2");
  });
  it("andere Rollen merken nichts", async () => {
    for (const [user, role] of [[C, "customer"], [H, "helper_adult"], [Y, "helper_youth"]]) {
      expect((await t.as(user, "select has_role($1,$2::app_role) v", [user, role], "aal1"))[0].v).toBe(true);
      expect(await visible(user, "aal1")).toEqual(await visible(user, "aal2"));
      expect(await isAdmin(user, "aal2")).toBe(false);
    }
  });
  it("wer auch Kunde ist, nutzt diesen Teil ohne Code", async () => {
    await t.sys("insert into user_roles(user_id,role) values($1,'admin')", [V]);
    expect((await t.as(V, "select has_role($1,'customer') v", [V], "aal1"))[0].v).toBe(true);
    expect(await isAdmin(V, "aal1")).toBe(false);
    await t.sys("delete from user_roles where user_id=$1 and role='admin'", [V]);
  });
  it("der Server erkennt Admins weiter (Wartungsmodus)", async () => {
    expect((await t.sys("select has_role($1,'admin') v", [A]))[0].v).toBe(true);
  });
});

describe("Umstieg", () => {
  it("die Migration bricht ab, solange ein Admin fehlt, und nennt ihn", async () => {
    await expect(t.db.exec(MIGRATION)).rejects.toThrow(/a@test\.de/);
    await t.sys("insert into auth.mfa_factors(user_id,status) values($1,'verified'),($2,'unverified')", [A, A2]);
    const message = await t.db.exec(MIGRATION).then(() => "", (e: Error) => e.message);
    expect(message).toContain("a2@test.de");
    expect(message).not.toContain(" a@test.de");
    await t.sys("update auth.mfa_factors set status='verified'");
    await t.db.exec(MIGRATION);
    expect(await isAdmin(A, "aal1")).toBe(false);
  });
});

describe("Server", () => {
  const enter = async () => ((await import("../admin-middleware")) as any).requireAdminAuth.run({ context: S.ctx, next: () => "drin" });
  it("ohne zweiten Schritt kommt kein Admin durch, auch bevor die Datenbank die Sperre kennt", async () => {
    login(A, "aal1");
    await expect(enter()).rejects.toThrow(/Forbidden/);
    S.ctx.supabase = { rpc: async () => ({ data: true, error: null }) };
    await expect(enter()).rejects.toThrow(/Forbidden/);
    S.ctx.claims = { sub: A };
    await expect(enter()).rejects.toThrow(/Forbidden/);
  });
  it("mit zweitem Schritt schon, und andere nie", async () => {
    login(A, "aal2");
    expect(await enter()).toBe("drin");
    login(C, "aal2");
    await expect(enter()).rejects.toThrow(/Forbidden/);
  });
  it("alle Funktionen der Verwaltung laufen über diese Prüfung", () => {
    const files = readdirSync(resolve("src/lib")).filter((f) => f.endsWith(".functions.ts"));
    // Für alle Angemeldeten gedacht, obwohl die Datei auch Admin-Funktionen enthält
    const open = ["reportUser", "blockUser", "getMyBlockedUserIds", "abortGigForSafety", "submitYouthVerification"];
    const unprotected = files.flatMap((f) => {
      const source = readFileSync(resolve("src/lib", f), "utf-8");
      if (!source.includes("requireAdminAuth")) return [];
      return source.split(/export const (?=\w+ = createServerFn)/).slice(1)
        .filter((part) => !part.includes(".middleware([requireAdminAuth])"))
        .map((part) => part.match(/^\w+/)![0]);
    });
    expect(unprotected.sort()).toEqual(open.sort());
  });
});

describe("Oberfläche", () => {
  const token = (claims: object) => `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`;
  it("liest die Stufe aus der Anmeldung", () => {
    expect(secondStepDone(token({ aal: "aal2", name: "Jürgen 🌱??>>" }))).toBe(true);
    for (const bad of [token({ aal: "aal1" }), token({}), "", "kaputt", "a.b.c", undefined, null]) expect(secondStepDone(bad)).toBe(false);
  });
  it("nur ein bestätigtes Gerät zählt", () => {
    expect(hasSecondFactor({ factors: [{ status: "verified" }] } as any)).toBe(true);
    expect(hasSecondFactor({ factors: [{ status: "unverified" }] } as any)).toBe(false);
    expect(hasSecondFactor({} as any)).toBe(false);
    expect(hasSecondFactor(null)).toBe(false);
  });
});
