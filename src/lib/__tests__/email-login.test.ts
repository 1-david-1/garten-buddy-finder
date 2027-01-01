/* eslint-disable @typescript-eslint/no-explicit-any */
// Anmeldung per E-Mail-Link und Code, gegen eine echte Test-Datenbank. Jeder Browser ist ein eigener Cookie-Speicher.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loginNextPath } from "../login-next";
import { P, S, seed, supabaseAdmin } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";

const w = vi.hoisted(() => ({ jar: new Map<string, string>(), options: null as any, limits: [] as any[], mails: [] as any[], mailOk: true }));
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => null,
  getCookie: (n: string) => w.jar.get(n),
  setCookie: (n: string, v: string, o: any) => { w.jar.set(n, v); w.options = o; },
  deleteCookie: (n: string) => void w.jar.delete(n),
}));
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
// Die Sicherheitsprüfung hat eigene Tests (turnstile-server.test.ts).
vi.mock("@/lib/server/turnstile.server", () => ({ requireSecurityCheck: async () => {} }));
vi.mock("@/lib/server/rate-limit.server", () => ({
  enforceIpRateLimit: async (...a: unknown[]) => void w.limits.push(a[0]),
  enforceRateLimit: async (a: any) => void w.limits.push(a.action),
  shortHash: async (v: string) => v,
}));

const { C, V, A } = P;
let t: TestDb;
const fns = () => import("../email-login.functions");
const browser = () => new Map<string, string>();
const inBrowser = async <T,>(jar: Map<string, string>, f: () => Promise<T>) => { w.jar = jar; return f(); };
const request = async (jar: Map<string, string>, email = "c@test.de", next?: string) => {
  const before = w.mails.length;
  await inBrowser(jar, async () => (await fns()).requestEmailLogin({ data: { email, next } } as any));
  return w.mails[before]?.html.match(/#link=([a-f0-9]{64})/)?.[1] as string | undefined;
};
const open = (jar: Map<string, string>, link: string) => inBrowser(jar, async () => (await fns()).openEmailLoginLink({ data: { link } } as any)) as Promise<any>;
const enter = async (jar: Map<string, string>, code: string) => (await inBrowser(jar, async () => (await fns()).submitEmailLoginCode({ data: { code } } as any)) as any).tokenHash;
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

beforeAll(async () => {
  t = await createTestDb();
  await seed(t);
  supabaseAdmin.auth.admin.generateLink = async ({ email, type }: any) => ({ data: { properties: { hashed_token: `${type}:${email}` } }, error: null });
  vi.stubEnv("RESEND_API_KEY", "nur-ein-test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "geheim");
  vi.stubEnv("PUBLIC_SITE_URL", "https://app.example.test");
  vi.stubGlobal("fetch", async (_: string, init: any) => { w.mails.push(JSON.parse(init.body)); return new Response("{}", { status: w.mailOk ? 200 : 500 }); });
  // Die Mindestdauer der Antwort nicht abwarten
  const real = setTimeout;
  vi.stubGlobal("setTimeout", (f: any, ms: number, ...a: any[]) => real(f, ms === 1500 ? 0 : ms, ...a));
}, 120_000);
afterAll(() => { delete supabaseAdmin.auth.admin.generateLink; vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
beforeEach(async () => {
  S.fail = null; w.mails = []; w.limits = []; w.mailOk = true;
  await t.sys("delete from email_logins");
  await t.sys("update auth.users set raw_user_meta_data='{}', email_confirmed_at=now()");
});

describe("Gleicher Browser", () => {
  it("der Knopf meldet an, genau einmal", async () => {
    const pc = browser();
    const link = (await request(pc))!;
    expect(w.mails[0].to).toBe("c@test.de");
    expect(await open(pc, link)).toEqual({ result: "login", tokenHash: "magiclink:c@test.de" });
    expect(await open(pc, link)).toEqual({ result: "invalid" });
  });
  it("auch der Link aus der ersten von zwei Mails gilt", async () => {
    const pc = browser();
    const first = (await request(pc))!;
    await request(pc);
    expect((await open(pc, first)).result).toBe("login");
  });
  it("der Schlüssel ist für Skripte und fremde Seiten unerreichbar", async () => {
    await request(browser());
    expect(w.options).toMatchObject({ httpOnly: true, sameSite: "strict", path: "/" });
  });
});

describe("Anderes Gerät", () => {
  it("bekommt nur einen Code, der allein im ersten Browser gilt", async () => {
    const pc = browser(), phone = browser(), thief = browser();
    const link = (await request(pc))!;
    const shown = await open(phone, link);
    expect(shown).toEqual({ result: "code", code: expect.stringMatching(/^\d{6}$/) });
    expect(await enter(phone, shown.code)).toBeNull();
    await request(thief, "v@test.de");
    expect(await enter(thief, shown.code)).toBeNull();
    expect(await enter(pc, shown.code)).toBe("magiclink:c@test.de");
    expect(await enter(pc, shown.code)).toBeNull();
    expect((await open(phone, link)).result).toBe("invalid");
  });
  it("nach fünf falschen Versuchen ist auch der richtige Code und der Link wertlos", async () => {
    const pc = browser(), phone = browser();
    const link = (await request(pc))!;
    const { code } = await open(phone, link);
    for (let i = 0; i < 5; i++) expect(await enter(pc, wrong(code))).toBeNull();
    expect(await enter(pc, code)).toBeNull();
    expect((await open(phone, link)).result).toBe("invalid");
  });
  it("ein neuer Code setzt die Versuche nicht zurück und ersetzt den alten", async () => {
    const pc = browser(), phone = browser();
    const link = (await request(pc))!;
    const a = await open(phone, link);
    for (let i = 0; i < 4; i++) await enter(pc, wrong(a.code));
    const b = await open(phone, link);
    expect(await enter(pc, wrong(b.code))).toBeNull();
    expect(await enter(pc, b.code)).toBeNull();
  });
  it("gleichzeitig eingelöst meldet nur einmal an", async () => {
    const pc = browser();
    const { code } = await open(browser(), (await request(pc))!);
    const all = await Promise.all([1, 2, 3].map(() => enter(pc, code)));
    expect(all.filter(Boolean)).toHaveLength(1);
  });
});

describe("Wer nicht hineinkommt", () => {
  it("nach 10 Minuten gelten Link und Code nicht mehr", async () => {
    const pc = browser();
    const link = (await request(pc))!;
    const { code } = await open(browser(), link);
    expect((await t.sys("select extract(epoch from expires_at-created_at)::int s from email_logins"))[0].s).toBe(600);
    await t.sys("update email_logins set expires_at=now()-interval '1 second'");
    expect(await enter(pc, code)).toBeNull();
    expect((await open(pc, link)).result).toBe("invalid");
  });
  it("unbekannt, ausgeschaltet, Admin, unbestätigt: gleiche Antwort, keine Mail", async () => {
    const { requestEmailLogin } = await fns();
    await t.sys(`update auth.users set raw_user_meta_data='{"email_login":"off"}' where id=$1`, [V]);
    await t.sys("update auth.users set email_confirmed_at=null where id=$1", [C]);
    for (const email of ["niemand@test.de", "v@test.de", "a@test.de", "c@test.de"]) {
      w.jar = browser();
      expect(await requestEmailLogin({ data: { email } } as any)).toEqual({ ok: true });
      expect(w.jar.size).toBe(1);
    }
    expect(w.mails).toHaveLength(0);
    w.mailOk = false;
    expect(await requestEmailLogin({ data: { email: "h@test.de" } } as any)).toEqual({ ok: true });
  });
  it("ausschalten oder Admin werden wirkt auch auf schon verschickte Links und Codes", async () => {
    const pc = browser();
    const link = (await request(pc))!;
    const { code } = await open(browser(), link);
    await t.sys(`update auth.users set raw_user_meta_data='{"email_login":"off"}' where id=$1`, [C]);
    expect(await enter(pc, code)).toBeNull();
    expect((await open(pc, link)).result).toBe("invalid");
    expect((await t.sys("select email_login_allowed($1) v", [A]))[0].v).toBe(false);
  });
  it("in der Datenbank stehen weder Link noch Code noch Browser-Schlüssel, und niemand darf hineinsehen", async () => {
    const pc = browser();
    const link = (await request(pc))!;
    const { code } = await open(browser(), link);
    const row = JSON.stringify(await t.sys("select link_hash, device_hash, code_hash from email_logins"));
    for (const secret of [link, code, [...pc.values()][0]]) expect(row).not.toContain(`"${secret}"`);
    for (const who of [null, C, A]) {
      await expect(t.as(who, "select * from email_logins")).rejects.toThrow(/permission denied/);
      await expect(t.as(who, "select start_email_login('c@test.de','a','b')")).rejects.toThrow(/permission denied/);
      await expect(t.as(who, "select open_email_login('a','b','c')")).rejects.toThrow(/permission denied/);
      await expect(t.as(who, "select redeem_email_login_code('a','b')")).rejects.toThrow(/permission denied/);
      await expect(t.as(who, "select email_login_allowed($1)", [C])).rejects.toThrow(/permission denied/);
    }
  });
  it("jeder Schritt hat eine Mengenbegrenzung", async () => {
    const pc = browser();
    await enter(pc, "123456");
    await open(pc, (await request(pc))!);
    expect(w.limits).toEqual(["email_login_code", "email_login", "email_login_mail", "email_login_open"]);
  });
});

it("nach der Anmeldung geht es nur auf eigene Seiten", async () => {
  const invite = `/eltern-einladung/${"a".repeat(64)}`;
  expect(loginNextPath(invite)).toBe(invite);
  expect(loginNextPath("/eltern?x=1")).toBe("/eltern?x=1");
  for (const bad of ["https://boese.example", "//boese.example", "/admin", `${invite}/x`, 5]) expect(loginNextPath(bad)).toBeUndefined();
  await request(browser(), "c@test.de", "https://boese.example");
  expect(w.mails[0].html).not.toContain("boese");
});

it("wird erst angeboten, wenn Tabelle und Mailversand da sind", async () => {
  const { getLoginOptions } = await fns();
  expect(await getLoginOptions()).toEqual({ emailLogin: true });
  S.fail = (q) => q.table === "email_logins";
  expect(await getLoginOptions()).toEqual({ emailLogin: false });
  S.fail = null;
  vi.stubEnv("RESEND_API_KEY", "");
  expect(await getLoginOptions()).toEqual({ emailLogin: false });
  vi.stubEnv("RESEND_API_KEY", "nur-ein-test");
});
