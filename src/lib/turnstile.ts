/**
 * Sicherheitsprüfung gegen automatische Anmeldungen (Cloudflare Turnstile), Teil im Browser.
 * Geprüft wird das Ergebnis nie hier, sondern von Supabase (Passwort-Anmeldung, Registrierung, erneute Mails) oder von unserem
 * Server (lib/server/turnstile.server.ts). Einrichtung: docs/anmeldung/LIESMICH.md
 */

/** Öffentlich. Lokal lässt sich in .env ein Testschlüssel von Cloudflare eintragen. */
export const TURNSTILE_SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY || "0x4AAAAAAHMe12bI1DIA6zys";

/** Wofür die Prüfung gilt. Der Server nimmt ein Ergebnis nur für das Formular an, in dem es entstanden ist. */
export type CheckAction = "signin" | "signup" | "login-link" | "password-reset" | "guardian-signup" | "guardian-signin";

/** Der Server hat dieselben Texte. Übersetzung und Sie-Fassung stehen in i18n-messages.ts und i18n-address.ts. */
export const CHECK_TEXT = {
  confirm: "Bitte bestätige zuerst die Sicherheitsprüfung.",
  tick: "Bitte setze hier kurz das Häkchen.",
  expired: "Die Sicherheitsprüfung ist abgelaufen. Bitte bestätige sie noch einmal.",
  slow: "Die Sicherheitsprüfung dauert gerade zu lange. Bitte versuche es noch einmal.",
  blocked: "Die Sicherheitsprüfung lädt nicht. Bitte prüfe deine Internetverbindung oder schalte einen Werbeblocker kurz aus.",
  rejected: "Die Sicherheitsprüfung hat nicht geklappt. Bitte versuche es noch einmal.",
  unavailable: "Die Sicherheitsprüfung ist gerade nicht erreichbar. Bitte versuche es in ein paar Minuten noch einmal.",
  reload: "Bitte lade zuerst die Sicherheitsprüfung neu.",
  retry: "Prüfung neu laden",
} as const;

/** Liegt es an der Sicherheitsprüfung und nicht an den Eingaben? */
export function isCheckError(error: unknown): boolean {
  const e = (error ?? {}) as { code?: string; message?: string };
  return /captcha|Sicherheitsprüfung/i.test(`${e.code ?? ""} ${e.message ?? ""}`);
}

export type CheckState = "loading" | "ready" | "interactive" | "expired" | "failed";

const WAIT_MS = 20_000;

/** Verbindet Widget und Formular: Das Widget meldet, was passiert, das Formular holt sich mit take() ein Ergebnis. */
export class CheckGate {
  state: CheckState = "loading";
  private token: string | null = null;
  private used = false;
  private asks = false;
  private reset: (() => void) | null = null;
  private waiting = new Set<{ done: (token: string) => void; fail: (text: string) => void }>();
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getState = () => this.state;

  attach(reset: () => void) {
    this.reset = reset;
  }
  detach() {
    this.reset = null;
    this.token = null;
    this.used = false;
    this.asks = false;
    this.set("loading");
  }

  solved(token: string) {
    this.used = false;
    this.asks = false;
    this.token = token;
    this.set("ready");
    const [first] = this.waiting;
    if (first) first.done(this.use()!);
  }
  /** Cloudflare möchte ein Häkchen sehen. */
  interactive() {
    this.asks = true;
    if (this.state !== "expired") this.set("interactive");
    this.refuse(CHECK_TEXT.confirm);
  }
  /** Ein Ergebnis gilt fünf Minuten. Das Widget prüft danach von selbst neu. */
  expired() {
    this.token = null;
    this.asks = false;
    this.set("expired");
  }
  failed() {
    this.token = null;
    this.asks = false;
    this.set("failed");
    this.refuse(CHECK_TEXT.reload);
  }

  /** Nach einem Versuch aufrufen, damit für den nächsten schon ein neues Ergebnis bereitliegt. */
  renew() {
    if (!this.used) return;
    this.used = false;
    this.set("loading");
    this.reset?.();
  }

  /** Liefert ein unbenutztes Ergebnis und wartet kurz darauf, wenn die Prüfung noch läuft. */
  take(): Promise<string> {
    this.renew();
    const token = this.use();
    if (token) return Promise.resolve(token);
    if (this.asks) return Promise.reject(new Error(CHECK_TEXT.confirm));
    if (this.state === "failed") return Promise.reject(new Error(CHECK_TEXT.reload));
    return new Promise((resolve, reject) => {
      const end = () => {
        clearTimeout(timer);
        this.waiting.delete(entry);
      };
      const entry = {
        done: (value: string) => (end(), resolve(value)),
        fail: (text: string) => (end(), reject(new Error(text))),
      };
      const timer = setTimeout(() => entry.fail(CHECK_TEXT.slow), WAIT_MS);
      this.waiting.add(entry);
    });
  }

  private use(): string | null {
    const token = this.token;
    if (token) {
      this.token = null;
      this.used = true;
    }
    return token;
  }
  private refuse(text: string) {
    for (const entry of [...this.waiting]) entry.fail(text);
  }
  private set(state: CheckState) {
    this.state = state;
    for (const listener of this.listeners) listener();
  }
}

export interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string | undefined;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
    greenmatchTurnstileReady?: () => void;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=greenmatchTurnstileReady";
let loading: Promise<TurnstileApi> | null = null;

/** Lädt das Skript erst, wenn ein Formular es braucht. Nach einem Fehler geht ein neuer Versuch. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    window.greenmatchTurnstileReady = () => resolve(window.turnstile!);
    script.src = SCRIPT;
    script.async = true;
    script.onerror = () => {
      script.remove();
      loading = null;
      reject(new Error(CHECK_TEXT.blocked));
    };
    document.head.appendChild(script);
  });
  return loading;
}
