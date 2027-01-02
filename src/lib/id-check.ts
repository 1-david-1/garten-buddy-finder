// Gemeinsame Regeln der Ausweisprüfung (Browser und Server).
import { ageOn } from "@/lib/hedge-rules";

/** So lange darf eine Ausweiskopie höchstens gespeichert sein, auch wenn sie noch niemand geprüft hat. */
export const ID_COPY_MAX_DAYS = 14;

/** Dateiname des freiwilligen Gesichtsbildes. Nur Auftraggeber und Eltern schicken es mit, Jugendliche nie. */
export const FACE_DOC_KEY = "identity_face";

/** Ergebnis, wenn ein Mensch Gesichtsbild und Lichtbild verglichen hat. Passt es nicht, wird abgelehnt. */
export const FACE_RESULTS = ["match", "unclear"] as const;
export type FaceResult = (typeof FACE_RESULTS)[number];

/**
 * Prüfcode: steht auf einem Zettel neben dem Ausweis. Der Server vergibt ihn zufällig, er gilt nur kurz und nur für ein
 * Konto. So lässt sich kein altes, geliehenes oder gestohlenes Ausweisfoto verwenden.
 */
export const ID_CODE_VALID_HOURS = 72;
// ohne leicht verwechselbare Zeichen (0/O, 1/I/L, 5/S, 8/B)
const CODE_CHARS = "ACDEFGHJKMNPQRTUVWXYZ234679";

export function newIdCheckCode(
  random: Uint8Array = crypto.getRandomValues(new Uint8Array(6)),
): string {
  const c = Array.from(random, (b) => CODE_CHARS[b % CODE_CHARS.length]).join(
    "",
  );
  return `GM-${c.slice(0, 3)}-${c.slice(3, 6)}`;
}

/** Einheitliche Schreibweise für den Abgleich: ohne Akzente, Groß-/Kleinschreibung, Leer- und Satzzeichen. */
export function normalizeIdName(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[^a-z]/g, "");
}

/** Passt der Profilname zum Ausweis? Alle Teile des Profilnamens müssen auf dem Ausweis stehen. Zweitnamen dürfen fehlen, der Nachname darf abgekürzt sein („Carla K.“). */
export function nameMatchesId(profileName: string, idName: string): boolean {
  const parts = (n: string) =>
    n
      .split(/[\s-]+/)
      .map(normalizeIdName)
      .filter(Boolean);
  const id = parts(idName);
  const profile = parts(profileName);
  const last = profile.length - 1;
  return (
    profile.length >= 2 &&
    profile.every((p, i) =>
      i === last && p.length === 1
        ? id.slice(1).some((x) => x.startsWith(p))
        : id.includes(p),
    )
  );
}

export interface IdFacts {
  /** Vor- und Nachname laut Ausweis */
  name: string;
  /** YYYY-MM-DD */
  birthdate: string;
  /** YYYY-MM-DD */
  expires: string;
}

/**
 * Rechnet nach, was der Prüfer vom Ausweis abgetippt hat. Der Server entscheidet damit selbst über Alter, Gültigkeit und
 * Übereinstimmung, statt sich auf ein Häkchen zu verlassen. Gibt den ersten Widerspruch zurück oder null.
 */
export function idFactsProblem(
  facts: IdFacts,
  profile: { name: string; birthdate: string | null },
  expected: "adult" | "youth",
  today: string,
): string | null {
  const age = ageOn(facts.birthdate, today);
  if (age === null) return "Das Geburtsdatum ist ungültig.";
  if (facts.expires < today) return "Der Ausweis ist abgelaufen.";
  if (!nameMatchesId(profile.name, facts.name))
    return `Der Name auf dem Ausweis passt nicht zum Profil („${profile.name}“).`;
  if (profile.birthdate && profile.birthdate.slice(0, 10) !== facts.birthdate)
    return "Das Geburtsdatum weicht vom Profil ab.";
  if (expected === "adult" && age < 18) return "Die Person ist noch nicht 18.";
  if (expected === "youth" && (age < 13 || age > 17))
    return "Die Person ist nicht zwischen 13 und 17 Jahre alt.";
  return null;
}

/** Text, der fest in jede Ausweiskopie eingebrannt wird (§ 20 Abs. 2 PAuswG: dauerhaft als Kopie erkennbar). */
export function idWatermarkText(date: Date = new Date()): string {
  return `KOPIE – nur für GreenMatch – ${date.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })}`;
}

/** Geschwärzter Bereich, relativ zur Bildgröße (0..1). */
export interface RedactionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Rechteck aus zwei Eckpunkten, auf das Bild begrenzt. null, wenn es zu klein ist (versehentliches Tippen). */
export function rectFromPoints(
  a: { x: number; y: number },
  b: { x: number; y: number },
): RedactionRect | null {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const x = clamp(Math.min(a.x, b.x));
  const y = clamp(Math.min(a.y, b.y));
  const w = clamp(Math.max(a.x, b.x)) - x;
  const h = clamp(Math.max(a.y, b.y)) - y;
  return w < 0.01 || h < 0.01 ? null : { x, y, w, h };
}
