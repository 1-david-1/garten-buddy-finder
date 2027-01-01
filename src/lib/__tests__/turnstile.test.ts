// Sicherheitsprüfung (Cloudflare Turnstile) im Browser: wann es ein Ergebnis gibt und was die Person sonst liest.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addressMessage } from "../address";
import { authErrorText } from "../auth-errors";
import { translateMessage } from "../i18n-messages";
import { requestPasswordReset } from "../password-reset";
import { CHECK_TEXT, CheckGate, isCheckError } from "../turnstile";

let reset: ReturnType<typeof vi.fn<() => void>>;
let gate: CheckGate;
beforeEach(() => {
  vi.useFakeTimers();
  reset = vi.fn<() => void>();
  gate = new CheckGate();
  gate.attach(reset);
});
afterEach(() => void vi.useRealTimers());

describe("Ergebnis der Prüfung", () => {
  it("liegt es schon bereit, geht es sofort weiter", async () => {
    gate.solved("a");
    expect(await gate.take()).toBe("a");
  });
  it("läuft die Prüfung noch, wird kurz gewartet", async () => {
    const token = gate.take();
    gate.solved("a");
    expect(await token).toBe("a");
  });
  it("jedes Ergebnis gilt nur einmal, das nächste kommt aus einer neuen Prüfung", async () => {
    gate.solved("a");
    await gate.take();
    const next = gate.take();
    expect(reset).toHaveBeenCalledTimes(1);
    gate.solved("b");
    expect(await next).toBe("b");
  });
  it("nach einem Versuch startet die neue Prüfung, aber nur, wenn das Ergebnis verbraucht ist", async () => {
    gate.solved("a");
    gate.renew();
    expect(reset).not.toHaveBeenCalled();
    await gate.take();
    gate.renew();
    gate.renew();
    expect(reset).toHaveBeenCalledTimes(1);
  });
  it("ein abgelaufenes Ergebnis wird nicht mehr verwendet", async () => {
    gate.solved("alt");
    gate.expired();
    expect(gate.state).toBe("expired");
    const token = gate.take();
    gate.solved("neu");
    expect(await token).toBe("neu");
  });
});

describe("Statt endlos zu warten, steht da, was zu tun ist", () => {
  it("wenn ein Häkchen nötig ist, auch mitten im Warten", async () => {
    const waiting = expect(gate.take()).rejects.toThrow(CHECK_TEXT.confirm);
    gate.interactive();
    await waiting;
    await expect(gate.take()).rejects.toThrow(CHECK_TEXT.confirm);
  });
  it("wenn das Häkchen nach dem Ablaufen noch einmal nötig ist", async () => {
    gate.expired();
    gate.interactive();
    expect(gate.state).toBe("expired");
    await expect(gate.take()).rejects.toThrow(CHECK_TEXT.confirm);
  });
  it("wenn die Prüfung nicht lädt", async () => {
    const waiting = expect(gate.take()).rejects.toThrow(CHECK_TEXT.reload);
    gate.failed();
    await waiting;
    await expect(gate.take()).rejects.toThrow(CHECK_TEXT.reload);
  });
  it("wenn es zu lange dauert", async () => {
    const waiting = expect(gate.take()).rejects.toThrow(CHECK_TEXT.slow);
    await vi.advanceTimersByTimeAsync(20_000);
    await waiting;
  });
  it("ein spätes Ergebnis nach einem Fehler zählt wieder", async () => {
    gate.failed();
    gate.solved("a");
    expect(await gate.take()).toBe("a");
  });
  it("verschwindet das Formular, bleibt kein altes Ergebnis übrig", async () => {
    gate.solved("a");
    gate.detach();
    expect(gate.state).toBe("loading");
    const token = gate.take();
    gate.attach(reset);
    gate.solved("b");
    expect(await token).toBe("b");
  });
});

describe("Meldungen", () => {
  it.each(Object.values(CHECK_TEXT))("„%s“ gibt es auf Englisch und mit Sie", (text) => {
    expect(translateMessage(text, "en")).not.toBe(text);
    if (/\b(bestätige|versuche|prüfe|setze|lade)\b/.test(text)) expect(addressMessage(text, "sie")).toMatch(/ Sie /);
    if (text.endsWith(".")) expect(authErrorText(new Error(text))).toBe(text);
  });
  it("lehnt Supabase die Prüfung ab, ist nicht vom Passwort die Rede", () => {
    const err = { code: "captcha_failed", message: "captcha protection: request disallowed (timeout-or-duplicate)" };
    expect(authErrorText(err)).toBe(CHECK_TEXT.rejected);
    expect(isCheckError(err)).toBe(true);
    expect(isCheckError({ code: "invalid_credentials", message: "Invalid login credentials" })).toBe(false);
  });
  it("„Passwort vergessen“ weicht einer abgelehnten Prüfung nicht aus", async () => {
    const supabaseMail = vi.fn(async () => {});
    await expect(
      requestPasswordReset(async () => {
        throw new Error(CHECK_TEXT.rejected);
      }, supabaseMail),
    ).rejects.toThrow(CHECK_TEXT.rejected);
    expect(supabaseMail).not.toHaveBeenCalled();
  });
});
