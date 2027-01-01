/* eslint-disable @typescript-eslint/no-explicit-any */
// „Passwort vergessen“ läuft über unseren eigenen Mailversand. Supabase verschickt selbst nur wenige Mails pro Stunde.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authErrorText } from "../auth-errors";
import { requestPasswordReset } from "../password-reset";

const world = vi.hoisted(() => ({
  limits: [] as unknown[][],
  link: null as any,
  asked: [] as any[],
}));
vi.mock("@tanstack/react-start", async () =>
  (await import("./helpers/server-world")).startMock(),
);
vi.mock("@tanstack/react-start/server", () => ({ getRequest: () => null }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    auth: {
      admin: {
        generateLink: async (input: any) => {
          world.asked.push(input);
          return world.link;
        },
      },
    },
  },
}));
// Die Sicherheitsprüfung hat eigene Tests (turnstile-server.test.ts).
vi.mock("@/lib/server/turnstile.server", () => ({ requireSecurityCheck: async () => {} }));
vi.mock("@/lib/server/rate-limit.server", () => ({
  enforceIpRateLimit: async (...a: unknown[]) => void world.limits.push(a),
  enforceRateLimit: async (a: unknown) => void world.limits.push([a]),
  shortHash: async (v: string) => `hash(${v})`,
}));

const found = (meta = {}) => ({
  data: {
    user: { email: "anna@example.test", user_metadata: meta },
    properties: { hashed_token: "abc123" },
  },
  error: null,
});
const send = vi.fn();
const reset = async (email = " Anna@Example.test ") =>
  (await import("../password-reset.functions")).sendPasswordResetMail({
    data: { email },
  } as any);
const mail = () => JSON.parse(send.mock.calls[0][1].body);

beforeEach(() => {
  world.limits = [];
  world.asked = [];
  world.link = found();
  send
    .mockReset()
    .mockImplementation(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", send);
  vi.stubEnv("RESEND_API_KEY", "nur-ein-test");
  vi.stubEnv("PUBLIC_SITE_URL", "https://app.example.test");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Mail zum Zurücksetzen", () => {
  it("geht über unseren Versand, mit Link auf die Seite für das neue Passwort", async () => {
    expect(await reset()).toEqual({ sent: true });
    expect(world.asked[0]).toMatchObject({
      type: "recovery",
      email: "anna@example.test",
    });
    expect(mail().to).toBe("anna@example.test");
    expect(mail().html).toContain(
      "https://app.example.test/passwort-neu?token_hash=abc123",
    );
  });
  it("nutzt die gewählte Anrede", async () => {
    world.link = found({ address: "sie" });
    await reset();
    expect(mail().html).toMatch(/Sie haben/);
    expect(mail().html).not.toMatch(/\b(du|dein|deine)\b/i);
  });
  it("verrät nicht, ob es das Konto gibt", async () => {
    world.link = {
      data: { user: null, properties: null },
      error: { code: "user_not_found", status: 404 },
    };
    expect(await reset()).toEqual({ sent: true });
    expect(send).not.toHaveBeenCalled();
  });
  it("meldet ehrlich, wenn nichts rausging", async () => {
    send.mockImplementation(async () => new Response("{}", { status: 403 }));
    expect(await reset()).toEqual({ sent: false });
    vi.stubEnv("RESEND_API_KEY", "");
    world.asked = [];
    expect(await reset()).toEqual({ sent: false });
    // Ohne Versand auch kein neuer Code: Er würde den letzten Link ungültig machen.
    expect(world.asked).toHaveLength(0);
  });
  it("bremst je Anschluss und je Adresse, ohne die Adresse zu speichern", async () => {
    await reset();
    expect(world.limits).toHaveLength(2);
    expect(JSON.stringify(world.limits)).toContain("hash(anna@example.test)");
    expect(JSON.stringify(world.limits)).not.toContain('"anna@example.test"');
  });
});

describe("Ablauf im Browser", () => {
  it("fragt Supabase nur, wenn unser Versand ausfällt", async () => {
    const supabase = vi.fn(async () => {});
    await requestPasswordReset(async () => ({ sent: true }), supabase);
    expect(supabase).not.toHaveBeenCalled();
    await requestPasswordReset(async () => ({ sent: false }), supabase);
    await requestPasswordReset(async () => {
      throw new Error("server_misconfigured");
    }, supabase);
    expect(supabase).toHaveBeenCalledTimes(2);
  });
  it("zeigt unsere eigene Grenze an, statt sie zu umgehen", async () => {
    const supabase = vi.fn(async () => {});
    const text =
      "Zu viele Anfragen. Bitte versuche es in einer Stunde noch einmal.";
    await expect(
      requestPasswordReset(async () => {
        throw new Error(text);
      }, supabase),
    ).rejects.toThrow(text);
    expect(supabase).not.toHaveBeenCalled();
    expect(authErrorText(new Error(text))).toBe(text);
  });
});
