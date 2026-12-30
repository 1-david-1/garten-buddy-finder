/* eslint-disable @typescript-eslint/no-explicit-any */
// Wer in einem Chat mit einem Jugendlichen immer wieder Kontaktdaten schickt, wird gesperrt und gemeldet - auch über die App, nicht nur per SQL.
import { beforeAll, expect, it, vi } from "vitest";
import { P, S, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/server/rate-limit.server", () => ({ enforceUserRateLimit: async () => {}, checkRateLimit: async () => true }));
vi.mock("@/lib/server/notifications.server", () => ({ notifyUserByEmail: async () => {} }));

const { V, Y } = P;
let t: TestDb, conversationId: string;
beforeAll(async () => {
  t = await createTestDb();
  const day = await seed(t);
  const [g] = await t.sys(
    "insert into gigs(customer_id,assigned_helper_id,title,service_type,budget_cents,address,postal_code,status,scheduled_at,duration_minutes) values($1,$2,'Laub harken','sonstiges',4000,'Teststr. 1','79102','assigned',$3,60) returning id",
    [V, Y, day],
  );
  const [a, b] = [V, Y].sort();
  conversationId = (await t.sys("insert into conversations(participant_a,participant_b,gig_id) values($1,$2,$3) returning id", [a, b, g.id]))[0].id;
}, 120_000);

const send = async (body: string) => (await import("../messaging.functions")).sendMessage({ data: { conversationId, body } } as any);

it("drei Versuche: nicht zugestellt, gezählt, gesperrt und gemeldet", async () => {
  login(V);
  // .single() macht aus „keine Zeile“ einen Fehler, und PostgREST rollt dann alles zurück. Der Test-Ersatz tut das nicht, deshalb hier geprüft.
  const modes: string[] = [];
  S.before = async (q) => void (q.table === "messages" && q.op === "insert" && modes.push(q.mode));
  expect(await send("Hallo, passt Samstag?")).toMatchObject({ message: { id: expect.any(String) } });
  for (let i = 0; i < 3; i++) await expect(send("Ruf an: 0176 12345678")).rejects.toThrow(/Private Kontaktdaten/);
  S.before = null;
  expect(modes).toEqual(["many", "many", "many", "many"]);
  expect(await t.sys("select 1 from messages where conversation_id=$1", [conversationId])).toHaveLength(1);
  expect(await t.sys("select 1 from contact_attempts where user_id=$1", [V])).toHaveLength(3);
  expect(await t.sys("select kind from account_restrictions where user_id=$1", [V])).toEqual([{ kind: "communication_ban" }]);
  expect(await t.sys("select severity from user_reports where reported_user_id=$1", [V])).toEqual([{ severity: "severe" }]);
  await expect(send("Hallo?")).rejects.toThrow(/eingeschränkt/);
});
