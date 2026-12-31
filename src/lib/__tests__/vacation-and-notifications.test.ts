/* eslint-disable @typescript-eslint/no-explicit-any */
// Urlaub und Benachrichtigungen: die echten Serverfunktionen gegen die Test-Datenbank.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { onVacation } from "../vacation";
import { P, S, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/server/email.server", async (orig) => {
  const m = await import("./helpers/server-world");
  return { ...((await orig()) as any), sendEmail: async (x: any) => (m.S.mails.push(x), { sent: true }) };
});

const { H } = P;
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  await seed(t);
}, 120_000);
beforeEach(() => {
  S.mails.length = 0;
  login(H);
});
const profile = async () =>
  (await t.sys("select vacation_mode, vacation_return_date::text d, available_today, notification_prefs p from profiles where id=$1", [H]))[0] as any;

describe("Urlaub", () => {
  const at = (iso: string) => new Date(iso);
  const away = { vacation_mode: true, vacation_return_date: "2027-07-10" };
  it("gilt bis zum Tag vor der Rückkehr, nach deutscher Uhrzeit", () => {
    expect(onVacation(away, at("2027-07-09T21:59:00Z"))).toBe(true);
    expect(onVacation(away, at("2027-07-09T22:01:00Z"))).toBe(false);
  });
  it("gilt ohne Rückkehrdatum weiter und ohne Schalter nie", () => {
    expect(onVacation({ vacation_mode: true, vacation_return_date: null })).toBe(true);
    expect(onVacation({ ...away, vacation_mode: false }, at("2027-07-01T10:00:00Z"))).toBe(false);
  });
  it("Einschalten beendet „heute verfügbar“, Ausschalten löscht das Datum", async () => {
    const { setAvailability, setVacationMode } = await import("../helper-dashboard.functions");
    await setAvailability({ data: { availableToday: true } });
    await setVacationMode({ data: { vacationMode: true, returnDate: "2099-08-01" } });
    expect(await profile()).toMatchObject({ vacation_mode: true, d: "2099-08-01", available_today: false });
    await setVacationMode({ data: { vacationMode: false, returnDate: "2099-08-01" } });
    expect(await profile()).toMatchObject({ vacation_mode: false, d: null });
  });
});

describe("Benachrichtigungen", () => {
  const set = async (data: any) => (await import("../profile.functions")).updateNotificationPrefs({ data });
  const notify = async (category: "new_bid" | "gig_updates") =>
    (await import("../server/notifications.server")).notifyUserByEmail({ userId: H, category, subject: "Test", html: "<p>Test</p>", inApp: { title: "Test" } });
  const bell = async () => (await t.sys("select 1 from notifications where user_id=$1", [H])).length;

  it("eine Änderung lässt die anderen Einstellungen stehen", async () => {
    await set({ bidUpdates: false });
    await set({ newBid: false });
    expect((await profile()).p).toMatchObject({ enabled: true, new_bid: false, bid_updates: false, gig_updates: true });
  });
  it("eine abbestellte Art kommt nicht per E-Mail, aber in die Glocke", async () => {
    const before = await bell();
    await notify("new_bid");
    expect(S.mails).toHaveLength(0);
    expect(await bell()).toBe(before + 1);
    await notify("gig_updates");
    expect(S.mails).toHaveLength(1);
  });
  it("ganz ausgeschaltet kommt keine E-Mail", async () => {
    await set({ enabled: false });
    await notify("gig_updates");
    expect(S.mails).toHaveLength(0);
  });
});
