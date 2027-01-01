/* eslint-disable @typescript-eslint/no-explicit-any */
// Konto löschen: Kein Auftrag bleibt „zugesagt“ ohne Helfer, und die andere Seite erfährt es.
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

const { V, H, Y, G, A } = P;
let t: TestDb, day: string;
beforeAll(async () => { t = await createTestDb(); day = await seed(t); }, 120_000);
beforeEach(async () => { S.fail = null; S.before = null; S.mails.length = 0; await t.sys("delete from gigs"); });

/** Neues Konto, damit jeder Test eines löschen kann */
async function person(role: string) {
  const id = crypto.randomUUID();
  await t.sys("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [id, `${id}@test.de`]);
  await t.sys("insert into user_roles(user_id,role) values($1,$2::app_role)", [id, role]);
  await t.sys("update profiles set verified_at=now(), verification_method='admin_review' where id=$1", [id]);
  return id;
}
/** Auftrag mit Helfer; als Server angelegt, der Termin darf auch vorbei sein */
async function job(customer: string, helper: string, status: string, { bid = false, past = false } = {}) {
  const g = await gig(V, day);
  await t.db.exec(`set session_replication_role=replica; update gigs set customer_id='${customer}', assigned_helper_id='${helper}', status='${status}'${past ? ", scheduled_at=now()-interval '2 hours'" : ""} where id='${g}'; set session_replication_role=origin`);
  if (bid) await t.sys("insert into negotiations(gig_id,helper_id,bid_cents,status) values($1,$2,4000,'accepted')", [g, helper]);
  return g;
}
const state = async (g: string) => (await t.sys("select status, assigned_helper_id from gigs where id=$1", [g]))[0];
const remove = async (id: string) => {
  login(id);
  return (await import("../profile.functions")).deleteMyAccount({ data: { reason: "" } } as any);
};
const exists = async (id: string) => (await t.sys("select 1 from auth.users where id=$1", [id])).length === 1;

it("Helfer löscht sein Konto: Gebote wieder offen, Buchungen und laufende Aufträge abgebrochen, Erledigtes bleibt", async () => {
  const helper = await person("helper_adult");
  const [byBid, booked, asked, running, late, done] = [
    await job(V, helper, "assigned", { bid: true }), await job(V, helper, "assigned"), await job(V, helper, "pending_helper"),
    await job(V, helper, "in_progress", { bid: true }), await job(V, helper, "assigned", { bid: true, past: true }), await job(V, helper, "completed"),
  ];
  await remove(helper);
  expect(await exists(helper)).toBe(false);
  expect(await state(byBid)).toEqual({ status: "open", assigned_helper_id: null });
  for (const g of [booked, asked, running, late]) expect(await state(g)).toEqual({ status: "cancelled", assigned_helper_id: null });
  expect(await state(done)).toEqual({ status: "completed", assigned_helper_id: null });
  expect(S.mails.filter((m) => m.to === V)).toHaveLength(5);
});

it("Kunde löscht sein Konto: Der Helfer erfährt es, bei Jugendlichen auch die Eltern", async () => {
  const customer = await person("customer");
  await job(customer, H, "assigned");
  await job(customer, Y, "pending_helper");
  await job(customer, H, "completed");
  await remove(customer);
  expect(await exists(customer)).toBe(false);
  expect(S.mails.map((m) => m.to).sort()).toEqual([H, Y, G].sort());
});

it("lässt sich ein Auftrag nicht lösen, bleibt das Konto bestehen und niemand bekommt eine falsche Nachricht", async () => {
  const helper = await person("helper_adult");
  const g = await job(V, helper, "assigned");
  S.fail = (q) => q.table === "gigs" && q.op === "update";
  await expect(remove(helper)).rejects.toThrow();
  expect(await exists(helper)).toBe(true);
  expect((await state(g)).status).toBe("assigned");
  expect(S.mails).toEqual([]);
});

it("dasselbe gilt, wenn ein Admin das Konto löscht", async () => {
  const helper = await person("helper_adult");
  const g = await job(V, helper, "assigned", { bid: true });
  login(A);
  await (await import("../admin.functions")).deleteAdminUser({ data: { userId: helper, reason: "Test" } } as any);
  expect(await state(g)).toEqual({ status: "open", assigned_helper_id: null });
  expect(S.mails.map((m) => m.to)).toEqual([V]);
});

it("auch am Server vorbei gelöscht: Die Datenbank lässt keinen zugesagten Auftrag ohne Helfer stehen", async () => {
  const helper = await person("helper_adult");
  const g = await job(V, helper, "assigned");
  await t.sys("delete from auth.users where id=$1", [helper]);
  expect(await state(g)).toEqual({ status: "cancelled", assigned_helper_id: null });
});

it("der Kunde erfährt in seiner Liste, dass ein Helfer abgesprungen ist, auch wenn es dessen Konto nicht mehr gibt", async () => {
  const helper = await person("helper_adult");
  const g = await job(V, helper, "assigned", { bid: true });
  const mine = async () => {
    login(V);
    const { gigs } = await (await import("../gigs.functions")).getMyGigs();
    return gigs.find((x) => x.id === g)!;
  };
  expect((await mine()).helper_left_at).toBeNull();
  await remove(helper);
  const after = await mine();
  expect(after).toMatchObject({ status: "open", assigned_helper_id: null });
  expect(Date.now() - new Date(after.helper_left_at!).getTime()).toBeLessThan(60_000);
});

it("fehlt die neue Tabelle noch auf dem Server, lädt die Liste trotzdem", async () => {
  await job(V, H, "assigned");
  const g = await gig(V, day);
  S.fail = (q) => q.table === "gig_reopenings";
  login(V);
  const { gigs } = await (await import("../gigs.functions")).getMyGigs();
  expect(gigs).toHaveLength(2);
  expect(gigs.find((x) => x.id === g)!.helper_left_at).toBeNull();
});

it("wann ein Helfer abgesprungen ist, liest nur der Server", async () => {
  for (const who of [V, H]) await expect(t.as(who, "select * from gig_reopenings")).rejects.toThrow(/permission denied/);
});
