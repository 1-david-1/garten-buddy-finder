import { describe, expect, it } from "vitest";
import { authErrorText } from "@/lib/auth-errors";

describe("authErrorText", () => {
  it.each([
    [{ code: "invalid_credentials", message: "Invalid login credentials" }, /E-Mail-Adresse oder Passwort/],
    [{ message: "Invalid login credentials" }, /E-Mail-Adresse oder Passwort/],
    [{ code: "email_not_confirmed", message: "Email not confirmed" }, /bestätige/],
    [{ code: "user_already_exists", message: "User already registered" }, /schon ein Konto/],
    [{ code: "weak_password", message: "Password should be at least 8 characters" }, /Passwort/],
    [{ code: "over_email_send_rate_limit", message: "email rate limit exceeded" }, /in einer Stunde/],
    [{ code: "same_password", message: "New password should be different from the old password." }, /anderes Passwort/],
    [{ message: "Failed to fetch" }, /Internetverbindung/],
    [{ code: "unexpected_failure", message: "Database error saving new user" }, /keine neuen Registrierungen/],
  ])("%o", (err, text) => expect(authErrorText(err)).toMatch(text));

  it("zeigt nie Technik oder Englisch", () => {
    for (const message of ["AuthApiError: foo", "Failed to fetch", "Database error saving new user", "whatever"]) {
      expect(authErrorText({ message })).not.toMatch(/supabase|cloudflare|failed|error|whatever/i);
    }
  });
  it("reicht eigene deutsche Hinweise durch", () => {
    expect(authErrorText(new Error("Bitte gib deinen Namen an."))).toBe("Bitte gib deinen Namen an.");
  });
});
