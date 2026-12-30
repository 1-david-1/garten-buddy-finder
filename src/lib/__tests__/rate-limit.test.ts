/* eslint-disable @typescript-eslint/no-explicit-any */
// Die Anfragebremse darf nur zählen, was wirklich veröffentlicht wurde, und muss sagen, wie lange sie gilt.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CUSTOMER_RULES_VERSION } from "../consent-texts";
import { GIG_LIMITS } from "../gig-quality";
import { P, S, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () =>
  (await import("./helpers/server-world")).startMock(),
);
vi.mock("@tanstack/react-start/server", () => ({ getRequest: () => null }));
vi.mock("@/integrations/supabase/client.server", async () => ({
  supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin,
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: {},
}));
vi.mock("@/lib/server/alert.server", () => ({
  sendSecurityAlert: async () => {},
}));

const { C, V, H, Y } = P;
let t: TestDb;
let day: string;
beforeAll(async () => {
  t = await createTestDb();
  day = await seed(t);
  await t.sys(
    "insert into user_consents(user_id,kind,text_version) values($1,'customer_child_protection_rules',$2)",
    [C, CUSTOMER_RULES_VERSION],
  );
}, 120_000);

const jobs = [
  ["Hecke im Vorgarten schneiden", "Kaiser-Joseph-Straße 10"],
  ["Rasen hinter dem Haus mähen", "Kaiser-Joseph-Straße 12"],
  ["Laub vor der Garage harken", "Kaiser-Joseph-Straße 14"],
  ["Beete am Zaun jäten", "Kaiser-Joseph-Straße 16"],
];
const post = async (i: number, extra: any = {}) =>
  (await import("../gigs.functions")).createGig({
    data: {
      title: jobs[i][0],
      description:
        "Bitte die Arbeit ordentlich erledigen und den Abfall in die grüne Tonne geben.",
      serviceType: "sonstiges",
      budgetCents: 4000,
      address: jobs[i][1],
      postalCode: "79098",
      district: "Altstadt",
      scheduledAt: new Date(day).toISOString(),
      durationMinutes: 60,
      allowedAgeGroups: ["helper_adult"],
      safetyConfirmed: true,
      ...extra,
    },
  } as any);
const message = (p: Promise<unknown>) =>
  p.then(
    () => "veröffentlicht",
    (e: Error) => e.message,
  );
const verified = (yes: boolean) =>
  t.sys(
    `update profiles set verified_at=${yes ? "now()" : "null"} where id=$1`,
    [C],
  );

beforeEach(async () => {
  S.fail = null;
  await t.db.exec(
    "set session_replication_role=replica; delete from gig_safety_confirmations; delete from gigs; set session_replication_role=origin; delete from rate_limit_hits",
  );
  await verified(true);
  login(C);
});

describe("Auftrag veröffentlichen", () => {
  it("abgelehnte Versuche verbrauchen das Kontingent nicht", async () => {
    await verified(false);
    for (let i = 0; i < GIG_LIMITS.perDay + 2; i++)
      expect(await message(post(0))).toMatch(/Verifizierung/);
    await verified(true);
    expect(await message(post(0))).toBe("veröffentlicht");
  });

  it("auch Tippfehler im Formular zählen nicht", async () => {
    for (let i = 0; i < GIG_LIMITS.perHour + 1; i++)
      expect(await message(post(0, { title: "kurz" }))).toMatch(/zu kurz/);
    expect(await message(post(0))).toBe("veröffentlicht");
  });

  it("scheitert erst die Bestätigung, zählt der Auftrag auch nicht", async () => {
    S.fail = (q) => q.table === "gig_safety_confirmations";
    for (let i = 0; i < GIG_LIMITS.perHour + 1; i++)
      expect(await message(post(0))).toBe("connection terminated");
    S.fail = null;
    expect(await message(post(0))).toBe("veröffentlicht");
  });

  it("veröffentlichte Aufträge zählen weiter, und die Meldung nennt Grund und Dauer", async () => {
    for (let i = 0; i < GIG_LIMITS.perHour; i++)
      expect(await message(post(i))).toBe("veröffentlicht");
    expect(await message(post(GIG_LIMITS.perHour))).toBe(
      `Du kannst höchstens ${GIG_LIMITS.perHour} Aufträge pro Stunde veröffentlichen. Bitte versuche es in einer Stunde noch einmal.`,
    );
  });

  it("Dauerversuche werden trotzdem gebremst", async () => {
    await verified(false);
    let last = "";
    for (let i = 0; i < 31; i++) last = await message(post(0));
    expect(last).toBe(
      "Zu viele Anfragen. Bitte versuche es in einer Stunde noch einmal.",
    );
  });
});

describe("Allgemeine Meldung", () => {
  it("nennt die Wartezeit passend zum Zeitraum", async () => {
    const { enforceUserRateLimit } =
      await import("../server/rate-limit.server");
    const blocked = async (seconds: number) => {
      const action = `test_${seconds}`;
      await enforceUserRateLimit(C, action, 1, seconds);
      return message(enforceUserRateLimit(C, action, 1, seconds));
    };
    expect(await blocked(600)).toMatch(/in ein paar Minuten/);
    expect(await blocked(3600)).toMatch(/in einer Stunde/);
    expect(await blocked(86_400)).toMatch(/morgen/);
  });
});

describe("Chat öffnen", () => {
  const open = async (otherUserId: string) =>
    (await import("../messaging.functions")).startConversation({
      data: { otherUserId },
    } as any);
  it("ein vorhandener Chat lässt sich beliebig oft öffnen", async () => {
    const first = await message(open(H));
    expect(first).toBe("veröffentlicht");
    for (let i = 0; i < 25; i++) expect(await message(open(H))).toBe(first);
    const hits = await t.sys(
      "select 1 from rate_limit_hits where bucket like 'start_conversation:%'",
    );
    expect(hits).toHaveLength(1);
  });
  it("ein abgelehnter neuer Chat zählt nicht, viele neue Kontakte werden gebremst", async () => {
    await verified(false);
    expect(await message(open(V))).not.toBe("veröffentlicht");
    await verified(true);
    expect(await t.sys("select 1 from rate_limit_hits")).toHaveLength(0);
    for (let i = 0; i < 20; i++)
      await t.sys("insert into rate_limit_hits(bucket) values($1)", [
        `start_conversation:${C}`,
      ]);
    expect(await message(open(V))).toMatch(/Zu viele Anfragen/);
  });
});

describe("Eltern einladen", () => {
  it("zählt nur, wenn wirklich eine Einladung rausging", async () => {
    await t.sys(
      "update guardian_links set status='invited', invited_email='eltern@test.de', last_sent_at=now() where child_id=$1",
      [Y],
    );
    login(Y);
    const { inviteGuardian } = await import("../guardian.functions");
    for (let i = 0; i < 7; i++)
      expect(
        await message(
          inviteGuardian({
            data: { withoutEmail: false, email: "eltern@test.de" },
          } as any),
        ),
      ).toBe("recently_sent");
    expect(await t.sys("select 1 from rate_limit_hits")).toHaveLength(0);
  });
});
