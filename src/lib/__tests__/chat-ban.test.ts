/* eslint-disable @typescript-eslint/no-explicit-any */
// Zu oft Kontaktdaten im Chat zwischen Erwachsenen: gesperrt sind dieser Chat und alle Chats mit Jugendlichen, sonst nichts.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { P, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/server/rate-limit.server", () => ({ enforceUserRateLimit: async () => {}, checkRateLimit: async () => true }));
vi.mock("@/lib/server/notifications.server", () => ({ notifyUserByEmail: async () => {} }));

const { C, V, H, Y } = P;
const NUMBER = "Ruf an: 0176 12345678";
let t: TestDb;
let withHelper: string, withHelperGig: string, withCustomer: string, withYouth: string;

beforeAll(async () => {
  t = await createTestDb();
  const day = await seed(t);
  const gig = async (helper: string) =>
    (await t.sys(
      "insert into gigs(customer_id,assigned_helper_id,title,service_type,budget_cents,address,postal_code,status,scheduled_at,duration_minutes) values($1,$2,'Laub harken','sonstiges',4000,'Teststr. 1','79102','assigned',$3,60) returning id",
      [V, helper, day],
    ))[0].id;
  const chat = async (other: string, gigId: string | null) => {
    const [a, b] = [V, other].sort();
    return (await t.sys("insert into conversations(participant_a,participant_b,gig_id) values($1,$2,$3) returning id", [a, b, gigId]))[0].id;
  };
  withHelper = await chat(H, null);
  withHelperGig = await chat(H, await gig(H));
  withCustomer = await chat(C, null);
  withYouth = await chat(Y, await gig(Y));
}, 120_000);

beforeEach(async () => {
  for (const table of ["messages", "contact_attempts", "account_restrictions", "user_reports", "notifications"]) await t.sys(`delete from ${table}`);
  login(V);
});

const send = async (conversationId: string, body = NUMBER) =>
  (await import("../messaging.functions")).sendMessage({ data: { conversationId, body } } as any);
const state = async (conversationId: string) =>
  (await import("../messaging.functions")).getChatContactState({ data: { conversationId } } as any);
const times = async (n: number, conversationId: string) => {
  for (let i = 0; i < n; i++) await send(conversationId);
};
const bans = () => t.sys("select kind, conversation_id from account_restrictions where user_id=$1 and lifted_at is null", [V]);

describe("Sperre für einen Chat", () => {
  it("neun Nachrichten mit Kontaktdaten kommen an und sperren nicht", async () => {
    await times(9, withHelper);
    expect(await t.sys("select 1 from messages")).toHaveLength(9);
    expect(await bans()).toEqual([]);
  });

  it("die zehnte kommt noch an, danach ist dieser Chat zu", async () => {
    await times(10, withHelper);
    expect(await t.sys("select 1 from messages")).toHaveLength(10);
    expect(await bans()).toEqual([{ kind: "chat_ban", conversation_id: withHelper }]);
    await expect(send(withHelper, "Hallo?")).rejects.toThrow(/in diesem Chat nicht mehr schreiben/);
  });

  it("auch Chats mit Jugendlichen sind zu, andere Chats mit Erwachsenen nicht", async () => {
    await times(10, withHelper);
    await expect(send(withYouth, "Hallo?")).rejects.toThrow(/Jugendlichen derzeit nicht schreiben/);
    await expect(send(withCustomer, "Hallo?")).resolves.toMatchObject({ message: { body: "Hallo?" } });
  });

  it("neue Kontakte zu Erwachsenen bleiben möglich, zu Jugendlichen nicht", async () => {
    await times(10, withHelper);
    const open = (other: string) => {
      const [a, b] = [V, other].sort();
      return t.as(V, "insert into conversations(participant_a,participant_b) values($1,$2)", [a, b]);
    };
    await expect(open(Y)).rejects.toThrow(/Jugendlichen derzeit nicht schreiben/);
    await t.sys("delete from conversations where id=$1", [withCustomer]);
    await expect(open(C)).resolves.toBeDefined();
    withCustomer = (await t.sys("select id from conversations where gig_id is null and $1 in (participant_a,participant_b)", [C]))[0].id;
  });

  it("ein zweiter Chat mit derselben Person hilft nicht", async () => {
    await times(5, withHelper);
    await times(5, withHelperGig);
    await expect(send(withHelper, "Hallo?")).rejects.toThrow(/in diesem Chat/);
    await expect(send(withHelperGig, "Hallo?")).rejects.toThrow(/in diesem Chat/);
  });

  it("verschiedene Personen werden nicht zusammengezählt, normale Nachrichten nicht mitgezählt", async () => {
    await times(9, withHelper);
    await times(1, withCustomer);
    await send(withHelper, "Passt Samstag um 10 Uhr?");
    expect(await bans()).toEqual([]);
  });

  it("die andere Seite darf weiter schreiben", async () => {
    await times(10, withHelper);
    login(H);
    await expect(send(withHelper, "Schade")).resolves.toBeDefined();
  });

  it("meldet den Fall ans Team und sagt der Person Bescheid", async () => {
    await times(10, withHelper);
    expect(await t.sys("select reason, severity, automatic_hold from user_reports where reported_user_id=$1", [V])).toEqual([
      { reason: "off_platform_contact", severity: "normal", automatic_hold: false },
    ]);
    const notes = await t.sys("select title, body from notifications where user_id=$1 and category='system'", [V]);
    expect(notes).toHaveLength(1);
    expect(notes[0].body).toMatch(/widersprechen/);
    expect(notes[0].body).not.toMatch(/minderjährigen Person mehrfach/);
  });

  it("nach dem Aufheben geht alles wieder, und es wird neu gezählt", async () => {
    await times(10, withHelper);
    await t.sys("update account_restrictions set lifted_at=clock_timestamp()");
    await times(9, withHelper);
    expect(await bans()).toEqual([]);
    await expect(send(withYouth, "Hallo?")).resolves.toBeDefined();
  });
});

describe("Chats mit Jugendlichen bleiben streng", () => {
  it("Kontaktdaten unter Erwachsenen zählen dort nicht mit", async () => {
    await times(5, withHelper);
    await expect(send(withYouth)).rejects.toThrow(/Private Kontaktdaten/);
    expect(await bans()).toEqual([]);
  });
  it("drei Versuche sperren weiter für alle Chats", async () => {
    for (let i = 0; i < 3; i++) await expect(send(withYouth)).rejects.toThrow(/Private Kontaktdaten/);
    expect(await bans()).toEqual([{ kind: "communication_ban", conversation_id: null }]);
    await expect(send(withCustomer, "Hallo?")).rejects.toThrow(/eingeschränkt/);
  });
});

describe("Stand für die Anzeige im Chat", () => {
  it("warnt erst bei den letzten drei", async () => {
    await times(6, withHelper);
    expect(await state(withHelper)).toEqual({ locked: null, left: null });
    await times(1, withHelper);
    expect(await state(withHelper)).toEqual({ locked: null, left: 3 });
    expect(await state(withCustomer)).toEqual({ locked: null, left: null });
  });
  it("nennt den Grund der Sperre", async () => {
    await times(10, withHelper);
    expect(await state(withHelperGig)).toEqual({ locked: "chat", left: null });
    expect(await state(withYouth)).toEqual({ locked: "youth", left: null });
    expect(await state(withCustomer)).toEqual({ locked: null, left: null });
  });
  it("Fremde erfahren nichts", async () => {
    login(C);
    await expect(state(withHelper)).resolves.toEqual({ locked: null, left: null });
  });
});

it("beim Löschen des Kontos wandern nur Versuche bei Jugendlichen ins Archiv", async () => {
  await t.sys("delete from legal_evidence_archive");
  await times(2, withHelper);
  await expect(send(withYouth)).rejects.toThrow();
  await t.sys("delete from contact_attempts");
  expect(await t.sys("select 1 from legal_evidence_archive where kind='contact_attempt'")).toHaveLength(1);
});

it("das Team sieht die Sperre mit Namen und kann sie nicht versehentlich von Hand verhängen", async () => {
  const { RESTRICTION_KINDS, RESTRICTION_LABELS } = await import("../safety.functions");
  expect(RESTRICTION_LABELS.chat_ban).toMatch(/Jugendlichen/);
  expect(RESTRICTION_KINDS.map((k) => k.value)).not.toContain("chat_ban");
});
