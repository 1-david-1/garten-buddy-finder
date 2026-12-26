import { normalizeForContactCheck } from "@/lib/contact-detection";

// Regeln für Tätigkeiten von Jugendlichen (gemeinsam für Browser und Server).
//
// Vier Stufen:
//  1. Normale Tätigkeiten: Freigabe der Eltern wie bei jedem Auftrag.
//  2. Tätigkeiten mit erhöhtem Risiko (Heckenschnitt, Gartenumgestaltung, Bewässerung): möglich, wenn die Eltern
//     die Bedingungen ausdrücklich bestätigen ("Trotzdem erlauben").
//  3. Maschinen (Rasenmäher, Akku-/Elektro-Heckenschere): erst ab YOUTH_MACHINE_MIN_AGE Jahren. Darunter ist
//     Heckenschnitt nur mit der Handschere möglich.
//  4. Nie vermittelt, auch nicht mit Zustimmung der Eltern: Baumpflege, sehr gefährliche Geräte, große Höhe, Chemikalien.
//
// Warum Stufe 3: § 2 Abs. 2 Nr. 3 KindArbSchV nennt Arbeiten an Maschinen ausdrücklich als nicht leicht für Kinder über
// 13 und für vollzeitschulpflichtige Jugendliche. Eine Zustimmung der Eltern hebt dieses Verbot nicht auf.
// Ob jemand noch vollzeitschulpflichtig ist, kann die App nicht wissen. 16 ist die vorsichtige Grenze dafür.
// Zum Ändern: diesen Wert UND public.youth_machine_min_age() in der Datenbank anpassen, vorher anwaltlich klären.
//
// Die Datenbank prüft dieselben Regeln (enforce_youth_activity_rules, zuletzt 20261226212400) - beide Stellen gemeinsam pflegen.

export const YOUTH_MACHINE_MIN_AGE = 16;

const DANGEROUS_EQUIPMENT_PATTERN =
  /(kettens(ä|ae|a)ge|motors(ä|ae|a)ge|baums(ä|ae|a)ge|h(ä|ae|a)cksler|hochentaster|stangenheckenschere|stangenschere|teleskop|benzin|\bleiter\b|ger(ü|ue|u)st|hubarbeitsb(ü|ue)hne|\bsteiger\b|bagger|r(ü|ue|u)ttelplatte|motorhacke|trennschleifer|winkelschleifer|motorsense|freischneider|laubbl(ä|ae|a)ser|laubsauger|rasentraktor|aufsitzm(ä|ae|a)her|pflanzenschutzmittel|unkrautvernichter|herbizid|pestizid|insektizid|glyphosat)/i;

// Zusammengesetzte Wörter und Umschreibungen: "Stehleiter", "Apfelbaum fällen", "Dachrinne reinigen"
const DANGEROUS_WORK_PATTERN =
  /(^|[^a-zäöüß])((steh|tritt|anlege|schiebe|klapp|haushalts|obst|alu)?leitern?)($|[^a-zäöüß])|(ketten|motor|kreis|baum)[\s-]*s(ä|ae)ge|(baum|bäume)\s+(\S+\s+){0,2}f(ä|ae)llen|baumf(ä|ae)ll|(dach|regen)rinnen?\s+(\S+\s+){0,2}(reinigen|säubern|sauber|putzen)|unkrautvernicht|roundup/i;

const POWERED_TOOL_PATTERN = /(akku|elektro|elektrisch|motor|rasenm(ä|ae|a)her|rasentrimmer|vertikutierer)/i;

// "Rasen bitte mähen", "Mäher steht im Schuppen"
const MOWING_PATTERN =
  /rasen\s+(\S+\s+){0,2}m(ä|ae)hen|(^|[^a-zäöüß])m(ä|ae)her($|[^a-zäöüß])/i;

/** "ohne Leiter", "kein Häcksler": das unmittelbar verneinte Wort zählt nicht als Hinweis auf das Gerät. */
function withoutNegated(...texts: (string | null | undefined)[]): string {
  // Zerlegte Umlaute und fremde Buchstaben vereinheitlichen, sonst fällt "Kettensa\u0308ge" nicht auf
  return normalizeForContactCheck(texts.filter(Boolean).join(" "))
    .replace(/(^|[^\p{L}])(ohne|keine?n?)\s+\S+/giu, "$1 ");
}

/** Weist der Text auf ein sehr gefährliches Gerät, Chemikalien oder zu große Höhe hin? */
export function mentionsDangerousEquipment(...texts: (string | null | undefined)[]): boolean {
  const text = withoutNegated(...texts);
  return DANGEROUS_EQUIPMENT_PATTERN.test(text) || DANGEROUS_WORK_PATTERN.test(text);
}

/** Alter Name (Heckenschnitt), bleibt für bestehenden Code erhalten. */
export const mentionsDangerousHedgeEquipment = mentionsDangerousEquipment;

/** Weist der Text auf ein motorisiertes Gerät hin (erst ab YOUTH_MACHINE_MIN_AGE)? */
export function mentionsPoweredTool(...texts: (string | null | undefined)[]): boolean {
  const text = withoutNegated(...texts);
  return POWERED_TOOL_PATTERN.test(text) || MOWING_PATTERN.test(text);
}

/** "Heckenschnitt " und "heckenschnitt" sind dieselbe Tätigkeit: Eine andere Schreibweise darf keine Regel umgehen. */
function activityKey(serviceType: string | null | undefined): string {
  return (serviceType ?? "").normalize("NFC").trim().toLowerCase();
}

/** Tätigkeiten, die Jugendlichen nie vermittelt werden (auch nicht mit Zustimmung der Eltern). */
export const YOUTH_BLOCKED_SERVICE_TYPES = ["baumpflege"] as const;

/** Tätigkeiten mit erhöhtem Risiko: Die Eltern müssen die Bedingungen ausdrücklich bestätigen. */
export const PARENT_ACK_SERVICE_TYPES = ["heckenschnitt", "gartendesign", "bewässerung"] as const;
export type ParentAckServiceType = (typeof PARENT_ACK_SERVICE_TYPES)[number];

/** Müssen die Eltern bei dieser Tätigkeit ausdrücklich "Trotzdem erlauben" bestätigen? */
export function requiresParentAcknowledgement(serviceType: string | null | undefined): serviceType is ParentAckServiceType {
  return (PARENT_ACK_SERVICE_TYPES as readonly string[]).includes(activityKey(serviceType));
}

/**
 * Darf dieser Auftrag Jugendlichen überhaupt angezeigt werden (unabhängig vom genauen Alter)? Nein bei verbotenen
 * Tätigkeiten und bei Hinweisen auf sehr gefährliche Geräte, Chemikalien oder große Höhe.
 */
export function isYouthEligible(serviceType: string, ...texts: (string | null | undefined)[]): boolean {
  if ((YOUTH_BLOCKED_SERVICE_TYPES as readonly string[]).includes(activityKey(serviceType))) return false;
  return !mentionsDangerousEquipment(...texts);
}

/** Vollendete Lebensjahre an einem Stichtag. Beide Daten als "YYYY-MM-DD". Ohne Geburtsdatum: null. */
export function ageOn(birthdate: string | null | undefined, dateKey: string): number | null {
  const b = birthdate?.slice(0, 10);
  if (!b || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return null;
  const years = Number(dateKey.slice(0, 4)) - Number(b.slice(0, 4));
  return dateKey.slice(5) < b.slice(5) ? years - 1 : years;
}

/**
 * Darf eine jugendliche Person mit diesem Alter die Tätigkeit ausführen? Gibt einen verständlichen Grund zurück oder null.
 * Unbekanntes Alter wird wie "zu jung für Maschinen" behandelt.
 */
export function youthActivityProblem(
  serviceType: string,
  age: number | null,
  ...texts: (string | null | undefined)[]
): string | null {
  if ((YOUTH_BLOCKED_SERVICE_TYPES as readonly string[]).includes(activityKey(serviceType))) {
    return "Diese Tätigkeit wird Jugendlichen nicht vermittelt: Baumpflege bedeutet Klettern, Sägen und Arbeiten in der Höhe.";
  }
  if (mentionsDangerousEquipment(...texts)) {
    return "Für Jugendliche nicht möglich: In Titel oder Beschreibung steht ein gefährliches Gerät, eine Leiter oder ein Gerüst oder ein chemisches Mittel.";
  }
  if (age === null || age < YOUTH_MACHINE_MIN_AGE) {
    if (activityKey(serviceType) === "rasenmähen") {
      return `Rasenmähen ist erst ab ${YOUTH_MACHINE_MIN_AGE} Jahren möglich, weil Rasenmäher Maschinen sind. Das gilt auch mit Zustimmung der Eltern.`;
    }
    if (mentionsPoweredTool(...texts)) {
      return `Arbeiten mit Akku-, Elektro- oder Motorgeräten sind erst ab ${YOUTH_MACHINE_MIN_AGE} Jahren möglich. Mit Handwerkzeug, zum Beispiel einer Handschere, geht es.`;
    }
  }
  return null;
}
