/* eslint-disable @typescript-eslint/no-explicit-any */
// Admin-Bereich: die echten Serverfunktionen gegen die Test-Datenbank.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { P, S, gig, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));

const { C, V, H, Y, A } = P;
let t: TestDb, day: string;
beforeAll(async () => {
  t = await createTestDb();
  day = await seed(t);
}, 120_000);
beforeEach(() => {
  S.fail = null;
  login(A);
});
const admin = () => import("../admin.functions");
const verifiedAt = async (u: string) => (await t.sys("select verified_at from profiles where id=$1", [u]))[0].verified_at;

describe("Übersicht", () => {
  it("zählt Anfragen, die auf den Helfer warten, als aktiv und führt sie einzeln auf", async () => {
    const before = await (await admin()).getAdminOverview();
    await gig(C, day, { status: "pending_helper", assigned_helper_id: H });
    const after = await (await admin()).getAdminOverview();
    expect(after.kpis.activeGigs).toBe(before.kpis.activeGigs + 1);
    expect(after.gigStatusBreakdown.find((s) => s.status === "pending_helper")?.count).toBe(1);
    expect(after.kpis.totalUsers).toBe(8);
    expect(after.kpis.totalHelpers).toBe(2);
  });
  it("ordnet Anmeldungen dem deutschen Kalendertag zu", async () => {
    const { growthChart } = await (await admin()).getAdminOverview();
    expect(growthChart).toHaveLength(14);
    expect(growthChart.at(-1)?.signups).toBe(8);
    expect(growthChart.at(-1)?.label).toBe(new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "Europe/Berlin" }));
  });
});

describe("Listen", () => {
  it("Nutzer kommen vollständig, Jugendliche mit den Daten der Eltern", async () => {
    const { users } = await (await admin()).getAdminUsers();
    expect(users).toHaveLength(8);
    expect(users.find((u) => u.id === Y)?.youthDetails?.guardianAccountEmail).toBe("g@test.de");
  });
  it("Aufträge lassen sich nach „Wartet auf Helfer“ filtern", async () => {
    await gig(C, day);
    const { gigs, truncated } = await (await admin()).getAdminGigs({ data: { status: "pending_helper" } });
    expect(gigs.map((g) => g.status)).toEqual(["pending_helper"]);
    expect(truncated).toBe(false);
  });
  it("alte offene Meldungen verschwinden nicht hinter neuen erledigten", async () => {
    await t.sys("insert into user_reports(reporter_id,reported_user_id,reason,created_at) values($1,$2,'other',now()-interval '1 year')", [C, H]);
    await t.db.exec(`insert into user_reports(reporter_id,reported_user_id,reason,status) select '${V}','${H}','other','dismissed' from generate_series(1,105)`);
    const { items } = await (await import("../safety.functions")).listReports();
    expect(items[0].status).toBe("open");
    expect(items).toHaveLength(101);
  });
});

describe("Vertrauenswert", () => {
  it("bleibt zwischen 0 und 100 und steht im Protokoll", async () => {
    const { adjustTrustScore } = await admin();
    expect((await adjustTrustScore({ data: { userId: H, delta: 100 } })).trustScore).toBe(100);
    expect((await adjustTrustScore({ data: { userId: H, delta: -100 } })).trustScore).toBe(0);
    expect((await adjustTrustScore({ data: { userId: H, delta: 40 } })).trustScore).toBe(40);
    expect(await t.sys("select 1 from admin_audit_log where action='user.adjust_trust_score' and target_id=$1", [H])).toHaveLength(3);
  });
});

describe("Verifizierung", () => {
  it("nicht ohne geprüften Ausweis", async () => {
    const { setUserVerified } = await admin();
    await setUserVerified({ data: { userId: C, verified: false } });
    expect(await verifiedAt(C)).toBeNull();
    await expect(setUserVerified({ data: { userId: C, verified: true } })).rejects.toThrow(/Ausweis/);
    expect(await verifiedAt(C)).toBeNull();
  });
  it("eine zurückgenommene Prüfung kommt nicht mit einem Klick wieder", async () => {
    const { setUserVerified } = await admin();
    await setUserVerified({ data: { userId: V, verified: false } });
    await expect(setUserVerified({ data: { userId: V, verified: true } })).rejects.toThrow(/Ausweis/);
  });
  it("nicht, solange ein neuer Ausweis auf die Prüfung wartet", async () => {
    await t.sys("update verification_results set status='verified' where user_id=$1", [V]);
    await t.sys("insert into verification_requests(user_id,kind,status) values($1,'identity','pending')", [V]);
    await expect((await admin()).setUserVerified({ data: { userId: V, verified: true } })).rejects.toThrow(/neuer Ausweis/);
  });
});

describe("Einstellungen", () => {
  it("nimmt nur passende Werte an", async () => {
    const { updateAdminSetting } = await admin();
    await expect(updateAdminSetting({ data: { key: "max_gig_budget_cents", value: 5 } })).rejects.toThrow(/Betrag/);
    await expect(updateAdminSetting({ data: { key: "maintenance_mode", value: "ja" } })).rejects.toThrow(/nicht möglich/);
    expect(await updateAdminSetting({ data: { key: "max_gig_budget_cents", value: 90_000 } })).toEqual({ ok: true });
  });
});
