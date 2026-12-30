/* eslint-disable @typescript-eslint/no-explicit-any */
// Widerruf der Eltern bei Datenbankfehlern, am echten Server-Code und einer echten Test-Datenbank.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { P, S, gig, seed } from "./helpers/server-world";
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

describe("Widerruf der Eltern", () => {
  fresh();
  const revoke = async (id: string) => (await import("../server/verification.server")).decideJobApprovalAsGuardian(G, id, "revoke");
  it("ein Datenbankfehler lässt sich durch erneutes Widerrufen beheben", async () => {
    const g = await assigned(true);
    const { id } = await approval(g);
    S.fail = (q) => q.table === "gigs" && q.op === "update";
    await expect(revoke(id)).rejects.toThrow();
    expect((await approval(g)).status).toBe("approved");
    S.fail = null;
    await expect(revoke(id)).resolves.toEqual({ state: "declined" });
    expect(await state(g)).toMatchObject({ status: "open", assigned_helper_id: null });
    expect((await approval(g)).status).toBe("declined");
    expect(S.mails.filter((m) => m.to === V)).toHaveLength(1);
  });
  it("scheitert das Speichern des Neins, bekommen die Eltern einen Fehler", async () => {
    const g = await assigned();
    const { id } = await approval(g);
    S.fail = (q) => q.table === "verification_requests" && q.op === "update";
    await expect(revoke(id)).rejects.toThrow();
    S.fail = null;
    await expect(revoke(id)).resolves.toEqual({ state: "declined" });
    expect((await state(g)).status).toBe("cancelled");
  });
});
