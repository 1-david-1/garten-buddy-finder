/* eslint-disable @typescript-eslint/no-explicit-any */
// Schulzeit mit echter Test-Datenbank: Sperre am Vormittag, Nachfrage bei den Eltern trotz Dauerfreigabe.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { berlinParts, berlinWallTimeToDate } from "@/lib/berlin-time";
import { isSchoolDay } from "@/lib/school-hours";
import { P, S, gig, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/lib/server/notifications.server", () => ({ notifyUserByEmail: async () => {} }));
vi.mock("@/lib/server/email.server", async (orig) => {
  const m = await import("./helpers/server-world");
  return { ...((await orig()) as any), sendEmail: async (x: any) => (m.S.mails.push(x), { ok: true }) };
});

const { V, Y, G } = P;
let t: TestDb;
beforeAll(async () => { t = await createTestDb(); await seed(t); }, 120_000);
beforeEach(async () => {
  S.mails.length = 0;
  S.fail = null;
  S.before = null;
  await t.sys("delete from guardian_standing_approvals");
  await t.sys("delete from gigs");
});

/** Nächster passender Tag in frühestens zwei Wochen, als ISO-Zeitpunkt in deutscher Ortszeit. */
function next(hour: number, ok: (key: string, iso: number) => boolean, minute = 0): string {
  const p = berlinParts(new Date(Date.now() + 14 * 864e5));
  for (let i = 0; i < 400; i++) {
    const c = new Date(Date.UTC(p.year, p.month - 1, p.day + i));
    if (ok(c.toISOString().slice(0, 10), c.getUTCDay() || 7)) return berlinWallTimeToDate(c.getUTCFullYear(), c.getUTCMonth() + 1, c.getUTCDate(), hour, minute).toISOString();
  }
  throw new Error("kein passender Tag");
}
const schoolMoToTh = (h: number, m = 0) => next(h, (k, d) => d < 5 && isSchoolDay(k), m);
const schoolFriday = (h: number) => next(h, (k, d) => d === 5 && isSchoolDay(k));
const offers = () => import("../server/youth-offers.server");
const standing = async () => (await import("../server/standing-approvals.server")).setCustomerStanding;
const youthGig = (at: string, extra: any = {}) => gig(V, at, { allowed_age_groups: ["helper_youth"], ...extra });
const autoBid = async (g: string) => (await offers()).tryAutoApproveBid(Y, { gigId: g, bidCents: 4000, message: null });
const book = (at: string) => youthGig(at, { status: "pending_helper", assigned_helper_id: Y });
const requests = (g: string) => t.sys("select status from verification_requests where gig_id=$1 and kind='job_approval' and status<>'cancelled'", [g]);
const requestJob = async (g: string) => (await import("../server/verification.server")).requestJobApprovalIfNeeded(g);

describe("Datenbank", () => {
  it("kennt dieselben Ferientage wie die App", async () => {
    const rows = await t.sys(
      "select d::date::text d, (extract(isodow from d)<6 and not is_public_holiday_bw(d::date) and not is_school_holiday_bw(d::date)) s from generate_series('2026-09-14'::date,'2030-12-31'::date,'1 day') d");
    expect(rows.filter((r: any) => r.s !== isSchoolDay(r.d)).map((r: any) => r.d)).toEqual([]);
  });
  it("sperrt Vormittage an Schultagen bei Buchung und Verschiebung, nicht ab 13:00 Uhr und nicht samstags", async () => {
    await expect(book(schoolMoToTh(12, 59))).rejects.toThrow(/erst ab 13:00/);
    await expect(book(schoolFriday(9))).rejects.toThrow(/erst ab 13:00/);
    await expect(book(next(9, (_k, d) => d === 6))).resolves.toBeTruthy();
    const g = await book(schoolMoToTh(13));
    await expect(t.sys("update gigs set scheduled_at=$2 where id=$1", [g, schoolMoToTh(10)])).rejects.toThrow(/erst ab 13:00/);
  });
});

describe("Gebote mit Dauerfreigabe", () => {
  it("in der möglichen Schulzeit fragt der Server die Eltern, mit der Frage nach dem Schulschluss", async () => {
    await (await standing())({ guardianUserId: G, childId: Y, customerId: V, acknowledgesRisky: false });
    const g = await youthGig(schoolMoToTh(14));
    expect(await autoBid(g)).toBeNull();
    await expect((await offers()).requestBidApproval(Y, { gigId: g, bidCents: 4000, message: null })).rejects.toThrow(/Freigabe gebeten/);
    expect(S.mails[0].html).toContain("vor 14:00 Uhr Schulschluss");
    const item = (await (await offers()).listOffersForChild(Y)).find((o) => o.status === "pending");
    expect(item?.schoolQuestion).toContain("vor 14:00 Uhr");
  });
  it("nach 16:00 Uhr (unter 16) und am Freitagnachmittag geht es ohne Nachfrage", async () => {
    await (await standing())({ guardianUserId: G, childId: Y, customerId: V, acknowledgesRisky: false });
    expect(await autoBid(await youthGig(schoolMoToTh(16)))).toBe("standing_customer");
    expect(await autoBid(await youthGig(schoolFriday(14)))).toBe("standing_customer");
  });
  it("haben die Eltern die Nachfrage abgestellt, geht es auch in der möglichen Schulzeit", async () => {
    await (await standing())({ guardianUserId: G, childId: Y, customerId: V, acknowledgesRisky: false, askSchoolTime: false });
    expect(await autoBid(await youthGig(schoolMoToTh(14)))).toBe("standing_customer");
  });
  it("auf einen Vormittagstermin kann das Kind auch dann nicht bieten", async () => {
    await (await standing())({ guardianUserId: G, childId: Y, customerId: V, acknowledgesRisky: false, askSchoolTime: false });
    const g = await youthGig(schoolMoToTh(10));
    expect(await autoBid(g)).toBeNull();
    await expect((await offers()).requestBidApproval(Y, { gigId: g, bidCents: 4000, message: null })).rejects.toThrow(/erst ab 13:00/);
  });
});

describe("Buchungen mit Dauerfreigabe", () => {
  it("fragt nach, und nach dem Abstellen nicht mehr", async () => {
    const set = await standing();
    await set({ guardianUserId: G, childId: Y, customerId: V, acknowledgesRisky: false });
    const a = await book(schoolMoToTh(14));
    await requestJob(a);
    expect((await requests(a)).map((r: any) => r.status)).toEqual(["pending"]);
    expect(S.mails[0].html).toContain("Schulschluss");
    await t.sys("delete from gigs");

    await set({ guardianUserId: G, childId: Y, customerId: V, acknowledgesRisky: false, askSchoolTime: false });
    const b = await book(schoolMoToTh(14));
    await requestJob(b);
    expect((await requests(b)).map((r: any) => r.status)).toEqual(["approved"]);
  });
  it("eine andere Änderung an der Dauerfreigabe lässt die Wahl zur Schulzeit stehen", async () => {
    const set = await standing();
    await set({ guardianUserId: G, childId: Y, customerId: V, acknowledgesRisky: false, askSchoolTime: false });
    await set({ guardianUserId: G, childId: Y, customerId: V, acknowledgesRisky: true });
    expect(await t.sys("select acknowledges_risky r, ask_school_time s from guardian_standing_approvals")).toEqual([{ r: true, s: false }]);
  });
});
