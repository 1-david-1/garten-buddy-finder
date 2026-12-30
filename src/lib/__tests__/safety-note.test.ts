/* eslint-disable @typescript-eslint/no-explicit-any */
// Notiz beim Sicherheitsabbruch, am echten Server-Code und einer echten Test-Datenbank.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { P, S, gig, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/server/rate-limit.server", () => ({ enforceUserRateLimit: async () => {}, checkRateLimit: async () => true }));
vi.mock("@/lib/server/notifications.server", async () => {
  const m = await import("./helpers/server-world");
  return { notifyUserByEmail: async (x: any) => void m.S.mails.push({ to: x.userId, subject: x.subject, html: x.html, body: x.inApp?.body }) };
});
vi.mock("@/lib/server/email.server", async (orig) => {
  const m = await import("./helpers/server-world");
  return { ...((await orig()) as any), sendEmail: async (x: any) => (m.S.mails.push(x), { ok: true }) };
});

const { V, Y } = P;
let t: TestDb, day: string;
beforeEach(() => { S.mails.length = 0; S.fail = null; S.before = null; });
const fresh = () => beforeAll(async () => { t = await createTestDb(); day = await seed(t); }, 120_000);
const state = async (g: string) => (await t.sys("select status, assigned_helper_id, cancellation_reason from gigs where id=$1", [g]))[0];
const approval = async (g: string) => (await t.sys("select id, status from verification_requests where gig_id=$1 and kind='job_approval'", [g]))[0];
/** Zugesagter Auftrag des Jugendlichen mit erteilter Freigabe; bid: über ein Gebot statt über eine Direktbuchung */
async function assigned(bid = false) {
  const g = await gig(V, day, { allowed_age_groups: ["helper_youth"] });
  if (bid) await t.sys("insert into negotiations(gig_id,helper_id,bid_cents,status) values($1,$2,4000,'accepted')", [g, Y]);
  await t.sys("insert into verification_requests(user_id,gig_id,kind,status) values($1,$2,'job_approval','approved')", [Y, g]);
  await t.sys("update gigs set assigned_helper_id=$2, status='assigned' where id=$1", [g, Y]);
  expect((await approval(g)).status).toBe("approved");
  return g;
}

describe("Sicherheitsabbruch", () => {
  fresh();
  const abort = async (g: string, note?: string) => (await import("../safety.functions")).abortGigForSafety({ data: { gigId: g, note } } as any);
  const seenByCustomer = async (g: string) => JSON.stringify([
    await t.as(V, "select cancellation_reason from gigs where id=$1", [g]),
    await t.as(V, "select details from user_reports"),
  ]);
  it("die Notiz liest das Team, nicht die andere Seite, und sie sperrt niemanden", async () => {
    const g = await assigned();
    login(Y);
    expect(await abort(g, "Er hat mich angeschrien")).toEqual({ ok: true, noteSaved: true });
    expect((await state(g)).cancellation_reason).toBe("Sicherheitsabbruch");
    expect(await seenByCustomer(g)).not.toMatch(/angeschrien/);
    expect(JSON.stringify(S.mails)).not.toMatch(/angeschrien/);
    expect(await t.sys("select reporter_id, reported_user_id, severity, automatic_hold, details from user_reports where gig_id=$1", [g])).toEqual([
      { reporter_id: Y, reported_user_id: V, severity: "normal", automatic_hold: false, details: "Notiz zum Sicherheitsabbruch: Er hat mich angeschrien" },
    ]);
  });
  it("ohne Notiz entsteht keine Meldung; scheitert die Notiz, gilt der Abbruch trotzdem", async () => {
    login(Y);
    const a = await assigned();
    expect(await abort(a)).toEqual({ ok: true, noteSaved: true });
    expect(await t.sys("select 1 from user_reports where gig_id=$1", [a])).toHaveLength(0);
    const b = await assigned();
    S.fail = (q) => q.table === "user_reports" && q.op === "insert";
    expect(await abort(b, "Hilfe")).toEqual({ ok: true, noteSaved: false });
    expect((await state(b)).status).toBe("cancelled");
  });
  it("alte Notizen: gesichert fürs Team, aus dem Auftrag entfernt, mehrfach ausführbar", async () => {
    const { readFileSync } = await import("node:fs");
    const sql = readFileSync("supabase/migrations/20261231100000_safety_note_private.sql", "utf-8");
    const g = await assigned();
    await t.as(Y, "select cancel_gig($1,'Sicherheitsabbruch: Alte Notiz')", [g]);
    expect(await seenByCustomer(g)).toMatch(/Alte Notiz/);
    await t.db.exec(sql);
    await t.db.exec(sql);
    expect((await state(g)).cancellation_reason).toBe("Sicherheitsabbruch");
    expect(await seenByCustomer(g)).not.toMatch(/Alte Notiz/);
    expect(await t.sys("select details, severity from user_reports where gig_id=$1", [g])).toEqual([{ details: "Notiz zum Sicherheitsabbruch: Alte Notiz", severity: "normal" }]);
  });
});
