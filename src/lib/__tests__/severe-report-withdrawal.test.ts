/* eslint-disable @typescript-eslint/no-explicit-any */
// Schwere Meldung: Zusagen des Kindes werden wirklich zurückgezogen, am echten Server-Code und einer echten Test-Datenbank.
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

const { V, Y, G } = P;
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

describe("Schwere Meldung", () => {
  const report = async () => {
    login(G);
    await (await import("../safety.functions")).reportUser({ data: { reportedUserId: V, reason: "sexualized_contact", onBehalfOfChildId: Y } } as any);
  };
  describe("Direktbuchung", () => {
    fresh();
    it("die Zusage ist weg, die Eltern wissen es, der Kunde erfährt den Grund nicht", async () => {
      const g = await assigned();
      await report();
      expect(await state(g)).toEqual({ status: "cancelled", assigned_helper_id: Y, cancellation_reason: "Der Helfer steht zurzeit nicht zur Verfügung." });
      expect((await approval(g)).status).toBe("cancelled");
      expect(S.mails.find((m) => /vorsorglich pausiert/.test(m.subject)).html).toMatch(/sind zurückgezogen/);
      const toCustomer = S.mails.filter((m) => m.to === V);
      expect(toCustomer).toHaveLength(1);
      expect(JSON.stringify(toCustomer)).not.toMatch(/Meldung|gemeldet|Eltern|Sicherheit/);
    });
  });
  describe("Gebot", () => {
    fresh();
    it("der Auftrag ist wieder offen, ohne das Kind", async () => {
      const g = await assigned(true);
      await report();
      expect(await state(g)).toMatchObject({ status: "open", assigned_helper_id: null });
    });
  });
  describe("Störung", () => {
    fresh();
    it("scheitert die Rücknahme, werden die Eltern gewarnt und die Freigabe bleibt widerrufbar", async () => {
      const g = await assigned();
      S.fail = (q) => q.table === "gigs" && q.op === "update";
      await report();
      expect((await approval(g)).status).toBe("approved");
      const mail = S.mails.find((m) => /vorsorglich pausiert/.test(m.subject));
      expect(mail.html).toMatch(/Nicht alle Zusagen konnten zurückgezogen werden/);
      expect(mail.html).not.toMatch(/sind zurückgezogen/);
    });
  });
  describe("anderer Auftraggeber", () => {
    fresh();
    it("Trennen der Eltern setzt den Auftrag wie bisher auf „wartet auf Helfer“", async () => {
      const g = await assigned();
      await (await import("../server/guardian.server")).endGuardianLink(G, Y);
      expect(await state(g)).toMatchObject({ status: "pending_helper", assigned_helper_id: Y });
      expect((await approval(g)).status).toBe("cancelled");
    });
  });
});
