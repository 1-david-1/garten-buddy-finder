/* eslint-disable @typescript-eslint/no-explicit-any */
// Der Server fragt Cloudflare, ob die Sicherheitsprüfung echt ist. Ohne klares Ja geht nichts weiter.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHECK_TEXT } from "../turnstile";

const w = vi.hoisted(() => ({ limits: [] as string[], did: [] as string[] }));
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@tanstack/react-start/server-entry", () => ({ default: { fetch: async () => new Response("ok") } }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/server/rate-limit.server", () => ({
  getClientIp: () => "203.0.113.7",
  enforceIpRateLimit: async (a: string) => void w.limits.push(a),
  enforceRateLimit: async (a: any) => void w.limits.push(a.action),
  shortHash: async (v: string) => v,
}));
vi.mock("@/lib/server/email-login.server", () => ({ startEmailLogin: async () => void w.did.push("login") }));
vi.mock("@/lib/server/password-reset.server", () => ({ mailPasswordLink: async () => (w.did.push("reset"), true) }));
vi.mock("@/lib/server/guardian.server", () => ({
  registerGuardianFromEmailLink: async () => (w.did.push("guardian"), { email: "e@test.de", childName: "Kim", signInKey: "k" }),
}));

const siteverify = vi.fn();
const answer = (body: unknown, status = 200) => siteverify.mockImplementation(async () => new Response(JSON.stringify(body), { status }));
const good = (action: string, extra = {}) => ({ success: true, hostname: "app.example.test", action, ...extra });
const check = async (token?: string, action: any = "login-link") =>
  (await import("../server/turnstile.server")).requireSecurityCheck(token, action);

beforeEach(() => {
  w.limits = [];
  w.did = [];
  siteverify.mockReset();
  vi.stubGlobal("fetch", siteverify);
  vi.stubEnv("TURNSTILE_SECRET", "geheim");
  vi.stubEnv("TURNSTILE_HOSTNAMES", "");
  vi.stubEnv("PUBLIC_SITE_URL", "https://app.example.test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("requireSecurityCheck", () => {
  it("lässt eine bestätigte Prüfung durch und fragt dafür Cloudflare", async () => {
    answer(good("login-link"));
    await expect(check("tok")).resolves.toBeUndefined();
    const [url, init] = siteverify.mock.calls[0];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(JSON.parse(init.body)).toEqual({ secret: "geheim", response: "tok", remoteip: "203.0.113.7" });
  });
  it("ohne Ergebnis wird gar nicht erst gefragt", async () => {
    for (const token of [undefined, "", "x".repeat(2049)]) await expect(check(token)).rejects.toThrow(CHECK_TEXT.rejected);
    expect(siteverify).not.toHaveBeenCalled();
  });
  it.each([
    ["abgelehnt oder schon benutzt", { success: false, "error-codes": ["timeout-or-duplicate"] }],
    ["nur fast ein Ja", { ...good("login-link"), success: "true" }],
    ["aus einem anderen Formular", good("password-reset")],
    ["von einer fremden Seite", good("login-link", { hostname: "boese.example" })],
  ])("lehnt ab: %s", async (_, body) => {
    answer(body);
    await expect(check("tok")).rejects.toThrow(CHECK_TEXT.rejected);
  });
  it("ohne geheimen Schlüssel, bei falschem Schlüssel und bei Ausfall bleibt die Tür zu", async () => {
    vi.stubEnv("TURNSTILE_SECRET", "");
    await expect(check("tok")).rejects.toThrow(CHECK_TEXT.unavailable);
    vi.stubEnv("TURNSTILE_SECRET", "falsch");
    answer({ success: false, "error-codes": ["invalid-input-secret"] });
    await expect(check("tok")).rejects.toThrow(CHECK_TEXT.unavailable);
    siteverify.mockRejectedValue(new Error("offline"));
    await expect(check("tok")).rejects.toThrow(CHECK_TEXT.unavailable);
    siteverify.mockResolvedValue(new Response("<html>", { status: 502 }));
    await expect(check("tok")).rejects.toThrow(CHECK_TEXT.unavailable);
  });
  it("weitere Adressen gelten nur, wenn sie eingetragen sind", async () => {
    vi.stubEnv("TURNSTILE_HOSTNAMES", "eins.example.test, zwei.example.test");
    answer(good("login-link", { hostname: "zwei.example.test" }));
    await expect(check("tok")).resolves.toBeUndefined();
    answer(good("login-link"));
    await expect(check("tok")).rejects.toThrow(CHECK_TEXT.rejected);
  });
  it("Cloudflares Testschlüssel gelten nur in der Entwicklung", async () => {
    answer({ success: true, hostname: "example.com", metadata: { result_with_testing_key: true } });
    vi.stubEnv("DEV", true);
    await expect(check("tok")).resolves.toBeUndefined();
    vi.stubEnv("DEV", false);
    await expect(check("tok")).rejects.toThrow(CHECK_TEXT.rejected);
  });
});

const guardian = { token: "a".repeat(64), fullName: "Eva Muster", password: "langes-passwort", confirmedParent: true };
describe.each([
  ["Anmelde-Link", "login-link", "login", async (c?: string) => (await import("../email-login.functions")).requestEmailLogin({ data: { email: "e@test.de", check: c } } as any)],
  ["Passwort vergessen", "password-reset", "reset", async (c?: string) => (await import("../password-reset.functions")).sendPasswordResetMail({ data: { email: "e@test.de", check: c } } as any)],
  ["Eltern-Registrierung", "guardian-signup", "guardian", async (c?: string) => (await import("../guardian.functions")).registerGuardianFn({ data: { ...guardian, check: c } } as any)],
])("%s", (_, action, done, call) => {
  it("ohne gültige Prüfung passiert nichts, und die Grenze je Adresse wird nicht verbraucht", async () => {
    await expect(call()).rejects.toThrow(CHECK_TEXT.rejected);
    answer({ success: false, "error-codes": ["invalid-input-response"] });
    await expect(call("falsch")).rejects.toThrow(CHECK_TEXT.rejected);
    expect(w.did).toEqual([]);
    expect(new Set(w.limits).size).toBe(1);
  });
  it("mit gültiger Prüfung geht es weiter", async () => {
    answer(good(action));
    await call("tok");
    expect(w.did).toEqual([done]);
  });
});

it("die Inhaltsregeln erlauben Skript und Rahmen von Cloudflare", async () => {
  const server = (await import("@/server")).default;
  const res = await server.fetch(new Request("https://app.example.test/", { method: "POST", headers: { "content-length": "9999999" } }), {}, {});
  const csp = res.headers.get("Content-Security-Policy") ?? "";
  expect(csp).toMatch(/script-src [^;]*https:\/\/challenges\.cloudflare\.com/);
  expect(csp).toMatch(/frame-src 'self' https:\/\/challenges\.cloudflare\.com/);
});
