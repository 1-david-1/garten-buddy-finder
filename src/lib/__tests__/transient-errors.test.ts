import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { authErrorText } from "@/lib/auth-errors";
import { loadUser } from "@/lib/current-user";
import { GuestClient } from "@/lib/guest-client";

const user = { id: "u" };
const signOut = vi.fn(async () => ({ error: null }));
const auth = (error: unknown, session: unknown = null) =>
  ({
    signOut,
    getUser: async () => ({ data: { user: error ? null : user }, error }),
    getSession: async () => ({ data: { session }, error: null }),
  }) as never;

describe("Wer ist angemeldet?", () => {
  it("wertet eine kurze Störung nicht als Abmeldung", async () => {
    const offline = {
      name: "AuthRetryableFetchError",
      status: 0,
      message: "Failed to fetch",
    };
    expect(await loadUser(auth(offline, { user }))).toBe(user);
    expect(await loadUser(auth({ ...offline, status: 503 }, { user }))).toBe(
      user,
    );
    // Zu viele Anfragen: auch kein Grund, jemanden abzumelden
    expect(await loadUser(auth({ name: "AuthApiError", status: 429 }, { user }))).toBe(user);
    expect(signOut).not.toHaveBeenCalled();
  });
  it("meldet ab, wenn der Server die Anmeldung ablehnt", async () => {
    expect(
      await loadUser(
        auth(
          { name: "AuthApiError", status: 403, message: "invalid JWT" },
          { user },
        ),
      ),
    ).toBeNull();
    // Auch auf dem Gerät, sonst schickt die Anmeldeseite sofort wieder zurück
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(
      await loadUser(auth({ name: "AuthSessionMissingError", status: 400 })),
    ).toBeNull();
  });
});

describe("Mail-Limit", () => {
  it("sagt, was los ist, statt der Person viele Versuche vorzuwerfen", () => {
    const hour = authErrorText({
      code: "over_email_send_rate_limit",
      message: "email rate limit exceeded",
    });
    expect(hour).toMatch(/neuesten E-Mail/);
    expect(hour).toMatch(/Stunde/);
    expect(hour).not.toMatch(/Versuche/);
    const minute = authErrorText({
      code: "over_email_send_rate_limit",
      message:
        "For security purposes, you can only request this after 42 seconds.",
    });
    expect(minute).toMatch(/Minute/);
  });
});

describe("Gastansicht", () => {
  it("versucht es bei einer kurzen Störung noch einmal, aber nicht bei gesperrten Abfragen", () => {
    const client = new GuestClient(
      "customer",
      { t: (k) => k, service: (k) => k },
      vi.fn(),
      vi.fn(),
    );
    const { retry } = client.defaultQueryOptions({
      queryKey: ["marketplace-helpers"],
    });
    expect(retry(0, new Error("Failed to fetch"))).toBe(true);
    expect(retry(2, new Error("Failed to fetch"))).toBe(false);
    expect(retry(0, new Error("guest_needs_account"))).toBe(false);
  });
});

describe("Fehlerkarten", () => {
  it("ersetzen nie Inhalte, die schon da sind: Abfragen prüfen isLoadingError statt isError", () => {
    const files = readdirSync("src", {
      recursive: true,
      encoding: "utf8",
    }).filter((f) => f.endsWith(".tsx"));
    const hits = files.flatMap((f) =>
      readFileSync(join("src", f), "utf8")
        .split("\n")
        // Aktionen (Mutationen) haben keine alten Inhalte, dort ist isError richtig.
        .filter(
          (l) =>
            /\{[^}]*\bisError\b[^}]*\} = use/.test(
              l.replace("isLoadingError: isError", ""),
            ) || /(?<!send|decide|[mM]utation)\.isError\b/.test(l),
        )
        .map((l) => `${f}: ${l.trim()}`),
    );
    expect(hits).toEqual([]);
  });
});
