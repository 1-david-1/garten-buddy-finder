/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  afterAnswer,
  afterShown,
  EMPTY_FEEDBACK_STATE,
  mayAsk,
  readFeedbackState,
  SETTLE_MS,
  writeFeedbackState,
} from "../feedback";
import { P, S, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () =>
  (await import("./helpers/server-world")).startMock(),
);
vi.mock("@/integrations/supabase/client.server", async () => ({
  supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin,
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: {},
}));
const limit = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock("@/lib/server/rate-limit.server", () => ({
  enforceUserRateLimit: async (...args: unknown[]) =>
    void limit.calls.push(args),
}));

const day = (n: number) => new Date(Date.UTC(2027, 0, 1 + n));

describe("Wann gefragt wird", () => {
  it("nicht gleich nach dem Öffnen", () => {
    expect(mayAsk(EMPTY_FEEDBACK_STATE, day(0), 0)).toBe(false);
    expect(mayAsk(EMPTY_FEEDBACK_STATE, day(0), SETTLE_MS - 1)).toBe(false);
    expect(mayAsk(EMPTY_FEEDBACK_STATE, day(0), SETTLE_MS)).toBe(true);
  });
  it("wer die Karte übergeht, wird nach 90 Tagen noch einmal gefragt und danach nie wieder", () => {
    const once = afterShown(EMPTY_FEEDBACK_STATE, day(0));
    expect(mayAsk(once, day(89), SETTLE_MS)).toBe(false);
    expect(mayAsk(once, day(90), SETTLE_MS)).toBe(true);
    const twice = afterShown(once, day(90));
    expect(mayAsk(twice, day(5000), SETTLE_MS)).toBe(false);
  });
  it("nach einer Antwort ist ein Jahr Ruhe", () => {
    const answered = afterAnswer(day(0));
    expect(mayAsk(answered, day(364), SETTLE_MS)).toBe(false);
    expect(mayAsk(answered, day(365), SETTLE_MS)).toBe(true);
  });
});

describe("Gedächtnis im Browser", () => {
  const store = new Map<string, string>();
  const stub = (localStorage: unknown) =>
    vi.stubGlobal("window", { localStorage });
  beforeEach(() => store.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("merkt sich den Stand je Konto und verträgt kaputte Werte", () => {
    stub({
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
    expect(readFeedbackState("a")).toEqual(EMPTY_FEEDBACK_STATE);
    expect(
      writeFeedbackState("a", { asks: 1, notBefore: day(3).toISOString() }),
    ).toBe(true);
    expect(readFeedbackState("a")).toEqual({
      asks: 1,
      notBefore: day(3).toISOString(),
    });
    expect(readFeedbackState("b")).toEqual(EMPTY_FEEDBACK_STATE);
    for (const broken of ["{", "null", '{"asks":"x"}']) {
      store.set("gm-feedback:v1:b", broken);
      expect(readFeedbackState("b") ?? EMPTY_FEEDBACK_STATE).toEqual(
        EMPTY_FEEDBACK_STATE,
      );
    }
  });
  it("ohne Speicher wird nicht gefragt, sonst käme die Frage bei jedem Besuch", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    stub({ getItem: blocked, setItem: blocked });
    expect(readFeedbackState("a")).toBeNull();
    expect(writeFeedbackState("a", EMPTY_FEEDBACK_STATE)).toBe(false);
  });
});

describe("Server", () => {
  const { C, H, A } = P;
  let t: TestDb;
  const fns = () => import("../feedback.functions");
  const done = (n: number) =>
    t.sys(
      `insert into gigs(customer_id,assigned_helper_id,status,title,service_type,budget_cents)
       select $1,$2,'completed','Laub','sonstiges',3000 from generate_series(1,${n})`,
      [C, H],
    );
  beforeAll(async () => {
    t = await createTestDb();
    await seed(t);
    await t.db.exec("set session_replication_role=replica");
  }, 120_000);
  beforeEach(async () => {
    S.fail = null;
    limit.calls.length = 0;
    await t.sys("delete from gigs");
    await t.sys("delete from app_feedback");
  });

  it("fragt erst nach zwei erledigten Aufträgen, beide Seiten", async () => {
    const { getFeedbackReadiness } = await fns();
    await done(1);
    login(C);
    expect(await getFeedbackReadiness()).toEqual({ ready: false });
    await done(1);
    expect(await getFeedbackReadiness()).toEqual({ ready: true });
    login(H);
    expect(await getFeedbackReadiness()).toEqual({ ready: true });
  });
  it("fragt nicht, solange die Tabelle fehlt", async () => {
    await done(3);
    login(C);
    S.fail = (q) => q.table === "app_feedback";
    expect(await (await fns()).getFeedbackReadiness()).toEqual({
      ready: false,
    });
  });
  it("speichert nur Stimmung, Text, Seite und Tag, aber keine Person", async () => {
    login(H);
    await (
      await fns()
    ).sendAppFeedback({
      data: { mood: "ok", comment: "  Der Kalender ist klein.  " },
    });
    const [row] = await t.sys("select * from app_feedback");
    expect(Object.keys(row).sort()).toEqual([
      "comment",
      "created_on",
      "id",
      "mood",
      "side",
    ]);
    expect(row).toMatchObject({
      mood: "ok",
      comment: "Der Kalender ist klein.",
      side: "helper",
    });
    expect(JSON.stringify(row)).not.toContain(H);
    expect(limit.calls).toEqual([[H, "app_feedback", 3, 86_400]]);
    login(C);
    await (
      await fns()
    ).sendAppFeedback({ data: { mood: "good", comment: "" } });
    expect(
      (
        await t.sys("select side, comment from app_feedback where mood='good'")
      )[0],
    ).toEqual({ side: "customer", comment: null });
  });
  it("nimmt keine Kontaktdaten und keine unbekannten Antworten an", async () => {
    login(C);
    const { sendAppFeedback } = await fns();
    await expect(
      sendAppFeedback({
        data: { mood: "bad", comment: "Ruf mich an: 0761 1234567" },
      }),
    ).rejects.toThrow(/keine Telefonnummern/);
    await expect(
      sendAppFeedback({ data: { mood: "super" } } as any),
    ).rejects.toThrow();
    expect(await t.sys("select 1 from app_feedback")).toHaveLength(0);
  });
  it("direkt an der Datenbank: lesen nur das Team, schreiben niemand", async () => {
    await t.db.exec("set session_replication_role=origin");
    await t.sys("insert into app_feedback(mood,side) values('good','helper')");
    expect(await t.as(C, "select * from app_feedback")).toHaveLength(0);
    expect(await t.as(A, "select * from app_feedback")).toHaveLength(1);
    await expect(t.as(null, "select * from app_feedback")).rejects.toThrow(
      /permission denied/,
    );
    for (const who of [C, A])
      await expect(
        t.as(
          who,
          "insert into app_feedback(mood,side) values('good','customer')",
        ),
      ).rejects.toThrow(/permission denied/);
  });
});
