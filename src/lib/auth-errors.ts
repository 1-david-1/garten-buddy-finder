import { CHECK_TEXT } from "@/lib/turnstile";

export const MIN_PASSWORD_LENGTH = 8;

const TEXTS: [RegExp, string][] = [
  [/captcha/i, CHECK_TEXT.rejected],
  [/invalid_credentials|invalid login/i, "E-Mail-Adresse oder Passwort stimmt nicht. Bitte versuche es noch einmal."],
  [/email_not_confirmed|not confirmed/i, "Bitte bestätige zuerst deine E-Mail-Adresse. Den Link findest du in deinem Postfach, vielleicht auch im Spam-Ordner."],
  [
    /user_already_exists|email_exists|already (been )?registered/i,
    "Für diese E-Mail-Adresse gibt es schon ein Konto. Bitte melde dich an oder setze dein Passwort zurück.",
  ],
  [/mfa_verification_failed|mfa_challenge_expired|invalid totp/i, "Der Code stimmt nicht. Bitte nimm den Code, der gerade in der App steht."],
  [/mfa_totp_(enroll|verify)_not_enabled/i, "Der zweite Anmeldeschritt ist in Supabase ausgeschaltet. Bitte dort unter Authentication > Multi-Factor einschalten."],
  [/mfa_factor_not_found/i, "Dieses Handy ist nicht mehr eingerichtet. Bitte lade die Seite neu."],
  [/same_password|different from the old/i, "Bitte wähle ein anderes Passwort als bisher."],
  [
    /weak_password|password should|pwned/i,
    `Dieses Passwort ist zu unsicher. Nimm mindestens ${MIN_PASSWORD_LENGTH} Zeichen und nichts, was leicht zu erraten ist.`,
  ],
  // Supabase meldet beides mit demselben Code: eine Minute Pause je Adresse und das Stundenlimit für alle Mails zusammen.
  [/security purposes/i, "Die E-Mail ist schon unterwegs. Eine neue geht erst in etwa einer Minute."],
  [
    /over_email_send_rate_limit|email rate limit/i,
    "Gerade gehen keine weiteren E-Mails raus. Nimm den Link aus der neuesten E-Mail, ältere Links gelten nicht mehr. Ist keine da, versuche es in einer Stunde noch einmal.",
  ],
  [/rate_limit|rate limit|too many/i, "Das waren sehr viele Versuche. Bitte warte ein paar Minuten."],
  [/signup_disabled|registration_closed|saving new user/i, "Zurzeit sind keine neuen Registrierungen möglich. Bitte versuche es später noch einmal."],
  [/email_address_invalid|validate email|invalid format/i, "Bitte prüfe deine E-Mail-Adresse."],
  [/session_not_found|session missing|jwt expired|otp_expired|flow_state/i, "Der Link ist abgelaufen. Bitte fordere einen neuen an."],
  [/access_denied/i, "Die Anmeldung wurde abgebrochen."],
  [/failed to fetch|networkerror|load failed/i, "Keine Verbindung. Bitte prüfe deine Internetverbindung und versuche es noch einmal."],
];

/** Meldungen der Anmeldung (englisch, technisch) in verständliche deutsche Sätze übersetzen. */
export function authErrorText(error: unknown): string {
  const e = (error ?? {}) as { code?: string; message?: string };
  const raw = `${e.code ?? ""} ${e.message ?? ""}`;
  const hit = TEXTS.find(([re]) => re.test(raw));
  if (hit) return hit[1];
  // Eigene Hinweise der Seite beginnen mit "Bitte" oder "Der/Die/Das".
  if (!e.code && /^(Bitte|Der|Die|Das|Im|Ein|Zu viele) .*\.$/.test(e.message ?? "")) return e.message as string;
  return "Das hat leider nicht geklappt. Bitte versuche es noch einmal.";
}
