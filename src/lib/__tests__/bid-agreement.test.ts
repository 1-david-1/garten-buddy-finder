/* eslint-disable @typescript-eslint/no-explicit-any */
// Gebot annehmen: alles oder nichts, und nur, wenn der Helfer zu diesem Termin auch zusagen kann.
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { P, S, gig, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/server/rate-limit.server", () => ({ enforceUserRateLimit: async () => {}, checkRateLimit: async () => true }));
vi.mock("@/lib/server/notifications.server", async () => {
  const m = await import("./helpers/server-world");
  return { notifyUserByEmail: async (x: any) => void m.S.mails.push({ to: x.userId, subject: x.subject }) };
});
vi.mock("@/lib/server/email.server", async (orig) => ({ ...((await orig()) as any), sendEmail: async () => ({ ok: true }) }));

const { C, V, H, Y } = P;
const H2 = "a0000000-0000-4000-8000-000000000002";
let t: TestDb, day: string;
beforeAll(async () => {
  t = await createTestDb();
  day = await seed(t);
  await t.sys("insert into auth.users(id,email,email_confirmed_at) values($1,'h2@test.de',now())", [H2]);
  await t.sys("insert into user_roles(user_id,role) values($1,'helper_adult')", [H2]);
  await t.sys("update profiles set verified_at=now(), verification_method='admin_review' where id=$1", [H2]);
}, 120_000);
beforeEach(async () => {
  S.fail = null; S.before = null; S.mails.length = 0;
  await t.sys("delete from gigs");
});

const bid = async (g: string, helper: string, cents = 3000, counter: number | null = null) =>
  (await t.sys("insert into negotiations(gig_id,helper_id,bid_cents,counter_bid_cents,status) values($1,$2,$3,$4,$5) returning id", [g, helper, cents, counter, counter ? "countered" : "pending"]))[0].id as string;
const accept = async (id: string) => (await import("../negotiations.functions")).acceptBid({ data: { negotiationId: id } } as any);
const acceptCounter = async (id: string) => (await import("../negotiations.functions")).acceptCounter({ data: { negotiationId: id } } as any);
const state = async (g: string) => (await t.sys("select status, assigned_helper_id, budget_cents from gigs where id=$1", [g]))[0];
const bids = async (g: string) => Object.fromEntries((await t.sys("select helper_id, status from negotiations where gig_id=$1", [g])).map((r) => [r.helper_id, r.status]));
/** fester Termin des Helfers bei jemand anderem, 30 Minuten nach day */
const busy = (helper: string) => t.sys(
  "insert into gigs(customer_id,assigned_helper_id,title,service_type,budget_cents,status,scheduled_at,duration_minutes) values($1,$2,'Anderer Auftrag','sonstiges',2000,'assigned',$3::timestamptz+interval '30 minutes',60)", [V, helper, day]);
const unchanged = async (g: string) => {
  expect(await state(g)).toEqual({ status: "negotiating", assigned_helper_id: null, budget_cents: 4000 });
  expect(await bids(g)).toEqual({ [H]: "pending", [H2]: "pending" });
  expect(await t.sys("select 1 from escrow_transactions where gig_id=$1", [g])).toHaveLength(0);
  expect(S.mails).toEqual([]);
};

it("Annahme: Helfer zugewiesen, Preis übernommen, andere Gebote beendet und benachrichtigt", async () => {
  const g = await gig(C, day);
  const [a] = [await bid(g, H), await bid(g, H2, 3500)];
  login(C);
  expect(await accept(a)).toMatchObject({ success: true });
  expect(await state(g)).toEqual({ status: "pending_helper", assigned_helper_id: H, budget_cents: 3000 });
  expect(await bids(g)).toEqual({ [H]: "accepted", [H2]: "declined" });
  expect(await t.sys("select helper_id, bid_cents, state from escrow_transactions where gig_id=$1", [g])).toEqual([{ helper_id: H, bid_cents: 3000, state: "pending" }]);
  expect(S.mails.map((m) => [m.to, m.subject])).toEqual([[H2, "Der Auftrag wurde anderweitig vergeben"], [H, "Dein Gebot wurde angenommen"]]);
  await expect(accept(a)).rejects.toThrow(/inzwischen geändert/);
});

it("hat der Helfer zu der Zeit schon einen festen Termin, bleibt alles, wie es war", async () => {
  const g = await gig(C, day);
  const [a] = [await bid(g, H), await bid(g, H2)];
  await busy(H);
  login(C);
  await expect(accept(a)).rejects.toThrow(/schon einen anderen Termin/);
  await unchanged(g);
});

it("ein vergangener Termin lässt sich nicht mehr vergeben", async () => {
  const g = await gig(C, day);
  const [a] = [await bid(g, H), await bid(g, H2)];
  await t.sys("update gigs set scheduled_at=now()-interval '1 hour' where id=$1", [g]);
  login(C);
  await expect(accept(a)).rejects.toThrow(/in der Zukunft/);
  await unchanged(g);
});

it("bricht es mittendrin ab, ist nichts davon gespeichert", async () => {
  const g = await gig(C, day);
  const [a] = [await bid(g, H), await bid(g, H2)];
  // Störung beim letzten Schritt: das Beenden der übrigen Gebote
  await t.db.exec("create function pg_temp.boom() returns trigger language plpgsql as $$ begin raise exception 'Störung'; end $$; create trigger zz_boom before update on negotiations for each row when (new.status='declined') execute function pg_temp.boom()");
  login(C);
  await expect(accept(a)).rejects.toThrow();
  await t.db.exec("drop trigger zz_boom on negotiations");
  await unchanged(g);
});

it("Gegenangebot: Nur der Helfer nimmt es an, zum Preis des Gegenangebots", async () => {
  const g = await gig(C, day);
  const a = await bid(g, H, 3000, 2500);
  login(C);
  await expect(accept(a)).rejects.toThrow(/Gegenangebot/);
  login(H);
  expect(await acceptCounter(a)).toEqual({ success: true });
  expect(await state(g)).toEqual({ status: "pending_helper", assigned_helper_id: H, budget_cents: 2500 });
});

it("Jugendliche: Die Zeitgrenzen gelten schon bei der Annahme", async () => {
  const g = await gig(V, day, { allowed_age_groups: ["helper_youth"] });
  const a = await bid(g, Y);
  await t.db.exec(`set session_replication_role=replica; update gigs set duration_minutes=180 where id='${g}'; set session_replication_role=origin`);
  login(V);
  await expect(accept(a)).rejects.toThrow(/höchstens 2 Stunden/);
  expect(await bids(g)).toEqual({ [Y]: "pending" });
});

it("direkt an der Datenbank: Fremde, der Helfer selbst und ein anderer Preis kommen nicht durch", async () => {
  const g = await gig(C, day);
  const [a, c] = [await bid(g, H), await bid(g, H2, 3000, 2500)];
  const call = (who: string, id: string, cents: number) => t.as(who, "select accept_negotiation($1,$2)", [id, cents]);
  await expect(call(V, a, 3000)).rejects.toThrow(/not_authorized/);
  await expect(call(H, a, 3000)).rejects.toThrow(/not_authorized/);
  await expect(call(C, c, 2500)).rejects.toThrow(/not_authorized/);
  await expect(call(C, a, 1000)).rejects.toThrow(/negotiation_changed/);
  await t.sys("insert into user_blocks(blocker_id,blocked_id) values($1,$2)", [H, C]);
  await expect(call(C, a, 3000)).rejects.toThrow(/user_blocked/);
  await t.sys("delete from user_blocks");
  expect(await bids(g)).toEqual({ [H]: "pending", [H2]: "countered" });
});

it("sagt der Helfer ab, steht der Auftrag wieder mit dem ursprünglichen Budget online, auch beim zweiten Mal", async () => {
  const g = await gig(C, day);
  const [a, b] = [await bid(g, H, 3000), await bid(g, H2, 3500)];
  const again = { status: "open", assigned_helper_id: null, budget_cents: 4000 };
  login(C);
  await accept(a);
  await t.as(H, "select respond_to_booking($1,true)", [g]);
  expect(await state(g)).toEqual({ status: "assigned", assigned_helper_id: H, budget_cents: 3000 });
  await t.as(H, "select respond_to_booking($1,false)", [g]);
  expect(await state(g)).toEqual(again);
  await t.sys("update negotiations set status='pending' where id=$1", [b]);
  await accept(b);
  expect((await state(g)).budget_cents).toBe(3500);
  await t.as(H2, "select respond_to_booking($1,false)", [g]);
  expect(await state(g)).toEqual(again);
});

it("auch wenn der Server den Helfer löst (Eltern sagen Nein, Konto gelöscht), gilt wieder das ursprüngliche Budget", async () => {
  const g = await gig(C, day);
  const a = await bid(g, H, 5500);
  login(C);
  await accept(a);
  expect(await (await import("../server/refusal.server")).releaseGigAfterRefusal(g, H)).toBe("reopened");
  expect(await state(g)).toEqual({ status: "open", assigned_helper_id: null, budget_cents: 4000 });
});

it("erledigte und stornierte Aufträge behalten den vereinbarten Preis", async () => {
  for (const status of ["completed", "cancelled"]) {
    const g = await gig(C, day);
    login(C);
    await accept(await bid(g, H, 3000));
    await t.db.exec(`set session_replication_role=replica; update gigs set status='in_progress', scheduled_at=now()-interval '3 hours' where id='${g}'; set session_replication_role=origin`);
    await t.sys("update gigs set status=$2::gig_status where id=$1", [g, status]);
    expect((await state(g)).budget_cents).toBe(3000);
    await t.sys("delete from gigs");
  }
});
