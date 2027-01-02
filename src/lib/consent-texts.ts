/**
 * Texte und Versionen der Einwilligungen/Bestätigungen.
 * Die Version wird bei jeder Zustimmung mitgespeichert. Wird ein Text geändert, MUSS die
 * Versionsnummer erhöht werden, damit nachvollziehbar bleibt, wem welcher Text gezeigt wurde.
 * Alle Texte müssen vor dem öffentlichen Start anwaltlich geprüft werden.
 */

/** Einwilligung der Eltern zur Nutzung der Plattform durch das Kind */
export const GUARDIAN_CONSENT_VERSION = "eltern-einwilligung-2026-12-v2";
export const GUARDIAN_CONSENT_TEXT =
  "Ich bin gesetzliche Vertretung der minderjährigen Person und willige in die Nutzung von GreenMatch für leichte, geeignete und ungefährliche Gartenarbeiten ein. Ich weiß, dass mein Kind jeden Auftrag erst annehmen kann, wenn ich ihn freigegeben habe. Im Eltern-Konto kann ich ausdrücklich festlegen, dass ich für einen bestimmten Auftrag oder Auftraggeber nicht erneut gefragt werde; über jeden Auftrag werde ich trotzdem informiert und kann das jederzeit ändern. Meine Zustimmung erlaubt nichts, was das Jugendarbeitsschutzgesetz verbietet. Ich kann die Einwilligung und einzelne Freigaben jederzeit widerrufen, soweit der Auftrag noch nicht begonnen hat.";

/** Zustimmung zu einem einzelnen Auftrag (Eltern) */
// v3 (2026-12): Maschinen erst ab 16. v2 (2026-11): Info-Banner mit "Trotzdem erlauben" bei Tätigkeiten mit erhöhtem Risiko, Dauerfreigaben (ACTIVITY_BANNERS)
export const JOB_CONSENT_VERSION = "auftrags-freigabe-2026-12-v3";

/** Bestätigung des Auftraggebers vor JEDER Veröffentlichung eines Auftrags */
export const GIG_SAFETY_VERSION = "auftrag-geeignet-2026-12-v2";
export const GIG_SAFETY_TEXT =
  "Ich bestätige, dass die angebotene Tätigkeit für die angegebene Altersgruppe geeignet, leicht und ungefährlich ist. Ich werde keine gefährlichen Maschinen, Chemikalien, Pflanzenschutzmittel, Arbeiten in großer Höhe, schweren Lasten oder sonstigen verbotenen Tätigkeiten verlangen. Den Auftrag schließe ich direkt mit der helfenden Person, nicht mit GreenMatch. Ich bin selbst dafür verantwortlich, dass Garten und gestellte Geräte sicher sind, dass ich in die Arbeit einweise und dass ich eine Beschäftigung anmelde, falls das nötig ist (zum Beispiel per Haushaltsscheck bei der Minijob-Zentrale).";

/** Auftraggeber: Kinderschutzregeln und verbotene Tätigkeiten (einmalig, je Version) */
export const CUSTOMER_RULES_VERSION = "auftraggeber-regeln-2026-12-v2";
export const CUSTOMER_RULES_TEXT =
  "Ich habe die Kinderschutzregeln gelesen und akzeptiere sie, auch die Liste der verbotenen Tätigkeiten: gefährliche Maschinen, Chemikalien, Pflanzenschutzmittel, schwere Lasten, große Höhe, Baustellen, Gewässer und sonstige erhebliche Risiken. Minderjährige dürfen nur ab dem vollendeten 13. Lebensjahr, höchstens zwei Stunden täglich, nur zwischen 08:00 und 18:00 Uhr, an höchstens fünf Tagen pro Woche, nicht vor oder während des Schulunterrichts und nicht an Sonn- und Feiertagen beschäftigt werden. Rasenmäher sowie Akku- und Elektrogeräte sind für unter 16-Jährige verboten. Ich beaufsichtige Minderjährige während der Arbeit oder bin jederzeit erreichbar.";

/** Helfer: Sicherheitsinformationen */
export const HELPER_SAFETY_VERSION = "helfer-sicherheit-2026-12-v2";
export const HELPER_SAFETY_POINTS = [
  "Bei akuter Gefahr rufst du sofort den Notruf 112.",
  "Du kannst jeden Auftrag jederzeit sofort abbrechen, wenn du dich unsicher fühlst. Das hat keine negativen Folgen für deine Bewertung.",
  "Tausche keine privaten Kontaktdaten (Telefonnummer, E-Mail, Messenger) aus – schreibe nur über die Plattform.",
  "Melde unangemessene Nachrichten, Druck, gefährliche oder verbotene Tätigkeiten sofort über die Plattform.",
  "Du darfst nicht mit gefährlichen Maschinen, Chemikalien, Pflanzenschutzmitteln, schweren Lasten oder in großer Höhe arbeiten.",
  "Bist du unter 16, arbeitest du nur mit Handwerkzeug: kein Rasenmäher, keine Akku- oder Elektrogeräte.",
  "Hast du dich verletzt oder ist etwas kaputtgegangen, brich ab, mach Fotos und sag es dem Auftraggeber sofort. Unter „Arbeit, Versicherung, Schaden“ steht, was dann zu tun ist.",
  "Sprich bei Unsicherheit mit deinen Eltern. Sie sehen alle Auftragsdaten in ihrem Eltern-Konto.",
] as const;

/** Bestätigung vor dem Ausweis-Upload */
export const ID_REDACTION_CONFIRMATION =
  "Ich bestätige, dass ich nicht benötigte Angaben dauerhaft geschwärzt habe und dass nur die für die Identitäts- und Altersprüfung erforderlichen Angaben sichtbar sind.";

/**
 * Einwilligung in die Verarbeitung der Ausweiskopie (Erwachsene, Profis, Auftraggeber).
 * Die Version wird bei der Einreichung in verification_requests.documents.consent gespeichert.
 * Bei Textänderung die Version erhöhen.
 */
export const ID_CONSENT_VERSION = "ausweis-einwilligung-2026-12-v3";
export const ID_CONSENT_TEXT =
  "Es ist mein eigener Ausweis. Ich stimme zu, dass davon eine als Kopie gekennzeichnete Aufnahme erstellt wird, und willige ein, dass GreenMatch sie einmalig zur Prüfung meiner Identität und meines Alters verarbeitet. Die Kopie wird nach der Prüfung gelöscht, spätestens 14 Tage nach dem Hochladen, gespeichert bleiben nur Ergebnis, Prüfdatum, Prüfverfahren und ein nicht lesbarer Fingerabdruck aus Name und Geburtsdatum, der Doppelkonten und gesperrte Personen erkennt. Ich kann meine Einwilligung jederzeit mit Wirkung für die Zukunft widerrufen. Eine andere Art der Prüfung kann ich per E-Mail erfragen. Hinweise dazu stehen in der";

/** Zusätzliche, freiwillige Einwilligung in das Gesichtsbild (Auftraggeber und Eltern). Bei Textänderung die Version erhöhen. */
export const FACE_CONSENT_VERSION = "gesichtsbild-einwilligung-2027-01-v1";
export const FACE_CONSENT_TEXT =
  "Ich schicke freiwillig ein aktuelles Foto von meinem Gesicht mit und lasse das Lichtbild auf meinem Ausweis sichtbar. Ich willige ein, dass ein Mensch aus dem GreenMatch-Team beide Bilder einmalig miteinander vergleicht. Eine automatische Gesichtserkennung findet nicht statt. Das Foto wird nach der Prüfung zusammen mit der Ausweiskopie gelöscht, spätestens 14 Tage nach dem Hochladen. Gespeichert bleibt nur, dass und wann verglichen wurde. Ohne das Foto kann ich den Ausweis im Videogespräch oder vor Ort zeigen. Ich kann die Einwilligung jederzeit mit Wirkung für die Zukunft widerrufen.";

/** Einwilligung Jugendlicher in die Prüfung des eigenen Ausweises (die Eltern willigen in der Einverständniserklärung ein). */
export const YOUTH_ID_CONSENT_VERSION = "ausweis-einwilligung-jugend-2026-12-v2";
export const YOUTH_ID_CONSENT_TEXT =
  "Es ist mein eigener Ausweis, und meine Eltern wissen, dass ich ihn hochlade. Ich stimme zu, dass davon eine als Kopie gekennzeichnete Aufnahme erstellt wird und GreenMatch sie einmalig nutzt, um Name und Alter zu prüfen. Die Kopie wird danach gelöscht, spätestens nach 14 Tagen. Es bleibt nur ein nicht lesbarer Fingerabdruck aus Name und Geburtsdatum, der Doppelkonten erkennt. Ich kann das jederzeit widerrufen. Mehr dazu steht in der";

/**
 * Zustimmung zu den Nutzungsbedingungen (alle Konten). Wird der Text unter /nutzungsbedingungen inhaltlich geändert,
 * diese Version erhöhen: Dann fragt die App jede Person beim nächsten Login erneut.
 */
export const TERMS_VERSION = "nutzungsbedingungen-2026-12-v3";

/** Vermittlerhinweis am Annahme-Knopf (src/components/contract-notice.tsx). Bei Textänderung erhöhen. */
export const CONTRACT_NOTICE_VERSION = "vermittlerhinweis-2026-12-v1";

/** Auswahltext, wenn die E-Mail der Eltern nicht eingegeben wird */
export const NO_PARENT_EMAIL_OPTION =
  "Ich kann oder möchte die E-Mail-Adresse meiner gesetzlichen Vertretung nicht eingeben.";

/** Erkennbare Risiken je Tätigkeit - für die Eltern-Mail und die Freigabeseite */
export const ACTIVITY_RISK_NOTES: Record<string, string> = {
  rasenmähen:
    "Rasenmäher sind Maschinen mit scharfen, schnell drehenden Teilen. Wir vermitteln sie deshalb erst ab 16 Jahren. Bitte prüfen Sie, ob Ihr Kind mit dem Gerät vertraut ist und ob der Auftraggeber es einweist. Feste Schuhe und lange Hosen sind Pflicht.",
  heckenschnitt:
    "Heckenschnitt ist für Jugendliche nur mit Ihrer Zustimmung möglich und nur, wenn die Hecke niedrig ist (ohne Leiter erreichbar, ca. bis 1,5 m) und kein sehr gefährliches Gerät genutzt wird. Nicht erlaubt sind Motor- oder Kettensägen, Benzin- oder Stangenheckenscheren und Häcksler. Unter 16 Jahren ist nur die Handschere erlaubt, ab 16 auch eine leichte Akku- oder Elektro-Heckenschere. Handschuhe und Schutzbrille werden empfohlen.",
  gartendesign:
    "Gartenumgestaltung kann Graben, Heben und den Einsatz von Werkzeug umfassen. Für Jugendliche ist nur leichte Handarbeit möglich (planen, Beete anlegen, pflanzen, Mulch verteilen) - ohne schwere Lasten und ohne Maschinen wie Bagger, Rüttelplatte oder Motorhacke. Die Tätigkeit kann für jüngere Jugendliche unzulässig sein.",
  bewässerung:
    "Bewässerungsanlagen bedeuten Graben, Rohre und Pumpen. Für Jugendliche ist nur einfache Handarbeit möglich (gießen, Schläuche oder Tropfschläuche auslegen) - ohne Elektro- und Druckanlagen und ohne Maschinen. Die Tätigkeit kann für jüngere Jugendliche unzulässig sein.",
  unkraut: "Gebückte Haltung, ggf. Dornen oder Stechpflanzen. Keine Unkrautvernichtungsmittel.",
  blumenbeete: "Geringes Risiko. Handschuhe empfohlen; keine Düngemittel oder Pflanzenschutzmittel handhaben.",
  laub: "Geringes Risiko. Keine Laubbläser oder Häcksler; rutschiges Laub beachten.",
  sonstiges:
    "Art und Risiko hängen von der Beschreibung ab. Bitte besonders sorgfältig prüfen, ob die Tätigkeit leicht und ungefährlich ist.",
};
/** Bedingungen für Heckenschnitt durch Jugendliche - die Eltern bestätigen sie bei der Freigabe ausdrücklich */
export const HEDGE_YOUTH_CONDITIONS =
  "Die Hecke ist niedrig (ohne Leiter erreichbar, ca. bis 1,5 m), und es wird kein sehr gefährliches Gerät genutzt (keine Motor-/Kettensäge, keine Benzin- oder Stangenheckenschere, kein Häcksler). Unter 16 Jahren wird nur die Handschere benutzt, ab 16 ist auch eine leichte Akku-/Elektro-Heckenschere in Ordnung.";

/**
 * Kurzer Info-Banner im Eltern-Konto, wenn ein Jugendlicher Heckenschnitt machen möchte.
 * Der Klick auf "Trotzdem erlauben" gilt als ausdrückliche Bestätigung der Bedingungen und wird im
 * Einwilligungsprotokoll mitgespeichert. Bei Textänderung JOB_CONSENT_VERSION erhöhen.
 */
export const HEDGE_BANNER = {
  title: "Heckenschnitt: Verletzungsgefahr – bitte kurz prüfen",
  intro: "Heckenscheren haben scharfe, schnell bewegte Schneiden. Für Jugendliche gilt deshalb:",
  rules: [
    "Nur niedrige Hecken (ohne Leiter erreichbar, ca. bis 1,5 m)",
    "Unter 16 nur Handschere, ab 16 auch leichte Akku-/Elektro-Heckenschere",
    "Nie Motor-/Kettensäge, Benzin- oder Stangenheckenschere, Häcksler",
  ],
  note: "Ihre Zustimmung ersetzt keine gesetzliche Vorgabe. Höhe und Gerät können wir vor Ort nicht prüfen – bitte klären Sie beides vorab mit dem Auftraggeber.",
  confirm: "Mit „Trotzdem erlauben“ bestätigen Sie, dass diese Bedingungen für genau diesen Auftrag gelten.",
  needsCheckHint: "Setzen Sie zuerst oben den Haken zur Prüfung, dann ist „Trotzdem erlauben“ aktiv.",
  allowButton: "Trotzdem erlauben",
  declineButton: "Nicht erlauben",
} as const;

interface ActivityBanner {
  title: string;
  intro: string;
  rules: readonly string[];
  note: string;
  confirm: string;
  needsCheckHint: string;
  allowButton: string;
  declineButton: string;
}

const SHARED_BANNER_TEXT = {
  confirm: "Mit „Trotzdem erlauben“ bestätigen Sie, dass diese Bedingungen für den Auftrag gelten.",
  needsCheckHint: HEDGE_BANNER.needsCheckHint,
  allowButton: HEDGE_BANNER.allowButton,
  declineButton: HEDGE_BANNER.declineButton,
} as const;

/** Info-Banner je Tätigkeit mit erhöhtem Risiko. Baumpflege und gefährliche Geräte gibt es hier nicht: Sie bleiben immer gesperrt. */
export const ACTIVITY_BANNERS: Record<"heckenschnitt" | "gartendesign" | "bewässerung", ActivityBanner> = {
  heckenschnitt: HEDGE_BANNER,
  gartendesign: {
    title: "Gartenumgestaltung: schwere Arbeit – bitte kurz prüfen",
    intro: "Umgestalten heißt oft graben, heben und Werkzeug benutzen. Für Jugendliche gilt deshalb:",
    rules: [
      "Nur leichte Handarbeit: planen, Beete anlegen, pflanzen, Mulch verteilen",
      "Keine schweren Lasten (z. B. Steine oder Erdsäcke über 7,5 kg)",
      "Nie Bagger, Rüttelplatte, Motorhacke oder andere Maschinen",
    ],
    note: "Ihre Zustimmung ersetzt keine gesetzliche Vorgabe. Umfang und Geräte können wir vor Ort nicht prüfen – bitte klären Sie beides vorab mit dem Auftraggeber.",
    ...SHARED_BANNER_TEXT,
  },
  bewässerung: {
    title: "Bewässerung: Wasser und Technik – bitte kurz prüfen",
    intro: "Bewässerungsanlagen bedeuten Graben, Rohre und Pumpen. Für Jugendliche gilt deshalb:",
    rules: [
      "Nur einfache Handarbeit: gießen, Schläuche oder Tropfschläuche auslegen",
      "Keine Elektro- oder Druckanlagen, keine Pumpen am Stromnetz",
      "Nie Graben mit Maschinen (Bagger, Motorhacke)",
    ],
    note: "Ihre Zustimmung ersetzt keine gesetzliche Vorgabe. Umfang und Geräte können wir vor Ort nicht prüfen – bitte klären Sie beides vorab mit dem Auftraggeber.",
    ...SHARED_BANNER_TEXT,
  },
};

/** Bedingungen als ein Satz für die Eltern-Mail */
export function activityConditionsText(serviceType: string): string {
  if (serviceType === "heckenschnitt") return HEDGE_YOUTH_CONDITIONS;
  const b = (ACTIVITY_BANNERS as Record<string, ActivityBanner>)[serviceType];
  return b ? `${b.rules.join("; ")}.` : "";
}

/** Auswahl "Wie soll es weitergehen?" bei der Freigabe */
export const REMEMBER_OPTIONS = {
  none: { label: "Nur dieses Mal fragen", hint: "Sie werden beim ersten Schritt und – falls verhandelt wird – am Ende gefragt." },
  gig: { label: "Für diesen Auftrag nicht mehr fragen", hint: "Auch nach einer Verhandlung (anderer Preis, Termin ...) müssen Sie nicht erneut bestätigen. Ausnahme: ein neuer Termin in der möglichen Schulzeit." },
  customer: { label: "Für diesen Auftraggeber immer erlauben", hint: "Alle künftigen Aufträge dieses Auftraggebers werden automatisch freigegeben. Sie werden per E-Mail informiert und können es jederzeit widerrufen." },
} as const;

/** Zusatzfrage zu "immer erlauben": Termine, in denen das Kind noch Unterricht haben könnte (siehe school-hours.ts). */
export const SCHOOL_TIME_CHOICE = {
  title: "Sollen wir trotzdem nachfragen, wenn ein Termin in die mögliche Schulzeit fällt?",
  hint: "Gemeint ist Montag bis Donnerstag, unter 16 Jahren bis 16:00 Uhr, ab 16 Jahren bis 17:40 Uhr. Vormittage an Schultagen sind immer gesperrt.",
  ask: "Ja, bitte nachfragen (empfohlen)",
  skip: "Nein, ich achte selbst darauf, dass mein Kind dann keinen Unterricht hat",
} as const;

export const REMEMBER_RISKY_NOTE =
  "Gilt auch für Tätigkeiten mit erhöhtem Risiko (z. B. Heckenschnitt) unter den oben genannten Bedingungen. Baumpflege und gefährliche Geräte bleiben immer ausgeschlossen.";

export const GENERAL_RISK_NOTE =
  "Allgemein: Sonne und Hitze (ausreichend trinken), Verletzungen durch Werkzeug, unbekannte Personen und Orte.";

export const FORBIDDEN_ACTIVITIES_NOTE =
  "Verboten für Jugendliche sind insbesondere Arbeiten mit gefährlichen Maschinen, Chemikalien, Pflanzenschutzmitteln, schweren Lasten, in großer Höhe, auf Baustellen, an Gewässern und sonstige Tätigkeiten mit erheblichen Risiken.";
