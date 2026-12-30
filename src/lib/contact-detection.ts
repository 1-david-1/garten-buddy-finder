/**
 * Erkennt private Kontaktdaten in Nachrichten (Telefonnummer, E-Mail, Link, Messenger).
 * Gleiche Logik wie die Datenbankfunktion public.contains_private_contact (Migration
 * 20261021000000, zuletzt 20261231090000) - beide Stellen gemeinsam pflegen. Die Datenbank ist die verbindliche
 * Durchsetzung (nur in Chats mit Jugendlichen); diese Funktion dient der frühen Warnung im UI.
 *
 * Der Text wird vor der Prüfung normalisiert (Unicode NFKC, unsichtbare Zeichen entfernt,
 * Kleinschreibung, kyrillische/griechische Lookalikes -> lateinisch), damit Tricks wie
 * "nаme@domain.de" (kyrillisches "а"), Vollbreite-Ziffern oder Zero-Width-Zeichen nicht greifen.
 *
 * Bewusst NICHT erkannt: Kontaktdaten, die auf mehrere Nachrichten verteilt werden, und
 * Kontaktdaten in Bildern.
 */

const HOMOGLYPHS: Record<string, string> = {
  "\u0430": "a", // kyrillisch а
  "\u0435": "e", // е
  "\u043e": "o", // о
  "\u0440": "p", // р
  "\u0441": "c", // с
  "\u0443": "y", // у
  "\u0445": "x", // х
  "\u0456": "i", // і
  "\u0458": "j", // ј
  "\u0455": "s", // ѕ
  "\u03bf": "o", // griechisch ο
};

/** Normalisiert Text für die Kontaktprüfung (entspricht public.normalize_contact_text). */
export function normalizeForContactCheck(text: string): string {
  return text
    .normalize("NFKC")
    // eslint-disable-next-line no-misleading-character-class -- hier sind die unsichtbaren Zeichen einzeln gemeint
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u034F\u180E\u20E3\uFE0F\uFEFF\u00AD]/gu, "")
    .toLowerCase()
    .replace(/[\u0430\u0435\u043e\u0440\u0441\u0443\u0445\u0456\u0458\u0455\u03bf]/g, (ch) => HOMOGLYPHS[ch] ?? ch);
}

const PATTERNS: RegExp[] = [
  // E-Mail, auch verschleiert: name (at) domain (dot) de
  /[a-z0-9._%+-]+\s*(@|\(at\)|\[at\])\s*[a-z0-9.-]+\s*(\.|\(dot\)|\[dot\])\s*[a-z]{2,}/,
  // Links
  /(https?:\/\/|www\.)\S+/,
  // Telefon: internationale Vorwahl
  /(\+|\b00)\d[\d\s/()-]{7,}\d/,
  // Telefon: deutsche Vorwahl (0176 1234567, 030/123456) - Datumsangaben wie 12.10.2026 nicht
  /\b0\d{2,4}[\s/-]?\d{3,}[\s/-]?\d{2,}/,
  // lange Ziffernfolgen
  /\d{9,}/,
  // einzelne Ziffern mit Trennzeichen: "0 1 7 6 1 2 3 4 5"
  /(\d[\s.*_-]){8,}\d/,
  // Messenger / soziale Netzwerke, auch mit Leetspeak und Trennzeichen (w h a t s a p p, 1nstagram)
  /(^|[^a-z])(w[\s._*-]?h[\s._*-]?[a4@][\s._*-]?[t7][\s._*-]?[s5$][\s._*-]?[a4@][\s._*-]?p[\s._*-]?p|[t7][\s._*-]?[e3][\s._*-]?l[\s._*-]?[e3][\s._*-]?g[\s._*-]?r[\s._*-]?[a4@][\s._*-]?m|[s5$][\s._*-]?n[\s._*-]?[a4@][\s._*-]?p[\s._*-]?c[\s._*-]?h[\s._*-]?[a4@][\s._*-]?[t7]|[i1!|][\s._*-]?n[\s._*-]?[s5$][\s._*-]?[t7][\s._*-]?[a4@][\s._*-]?g[\s._*-]?r[\s._*-]?[a4@][\s._*-]?m|[i1!|][\s._*-]?n[\s._*-]?[s5$][\s._*-]?[t7][\s._*-]?[a4@]|[t7][\s._*-]?[i1!|][\s._*-]?k[\s._*-]?[t7][\s._*-]?[o0][\s._*-]?k|d[\s._*-]?[i1!|][\s._*-]?[s5$][\s._*-]?c[\s._*-]?[o0][\s._*-]?r[\s._*-]?d|f[\s._*-]?[a4@][\s._*-]?c[\s._*-]?[e3][\s._*-]?b[\s._*-]?[o0][\s._*-]?[o0][\s._*-]?k|m[\s._*-]?[e3][\s._*-]?[s5$][\s._*-]?[s5$][\s._*-]?[e3][\s._*-]?n[\s._*-]?g[\s._*-]?[e3][\s._*-]?r)($|[^a-z])/,
  // ausgeschriebene Ziffern: "null eins sieben sechs ..." (mindestens 6 in Folge)
  /(^|[^a-zäöüß])((?:null|eins|ein|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zero|one|two|three|four|five|six|seven|eight|nine|oh)[\s,.\-]+){5,}(?:null|eins|ein|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zero|one|two|three|four|five|six|seven|eight|nine|oh)($|[^a-zäöüß])/,
  // Handynummer mit beliebigen Trennzeichen: "0176 12 34 56 78", "(0176) 12345678"
  /(^|[^0-9])0\s?1\s?[567]\d([\s./()–-]{0,3}\d){6,}/,
  // Festnetz in Zweier- oder Dreiergruppen: "0761 12 34 56" (Uhrzeiten wie 0800-1000 nicht)
  /(^|[^0-9.,:])0[2-9]\d{2,3}[\s/)–-]{1,3}\d{2,3}([\s/-]?\d{2,3}){2,3}($|[^0-9.:,])/,
  // null, dann mindestens 7 weitere Ziffern, auch gemischt oder zusammengeschrieben: "null eins sieben sechs 12345678"
  /(^|[^a-zäöüß])(null|zero)[\s,.-]*((null|eins|zwei|zwo|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zero|one|two|three|four|five|six|seven|eight|nine|\d)[\s,.-]*){7,}/,
  // bekannte Mail-Anbieter ohne @: "max at gmail punkt com"
  /(^|[^a-z])(gmail|googlemail|gmx|outlook|hotmail|icloud|yahoo|posteo|t-online|web)\s*(\.|\(?(punkt|dot)\)?)\s*(com|de|net|ch|at)($|[^a-z])/,
  /(^|[^a-z])(gmail|googlemail|gmx|hotmail|icloud)\s+(com|de|net)($|[^a-z])/,
  // Messenger, die oben fehlen
  /whatsapp|whatapp|whats\s?app?($|[^a-z])|threema|instagramm|telegramm\s*[:@]|(^|[^a-z])snap($|[^a-z])|(^|[^a-z])(ig|tg)\s*[:@]|(^|[^a-z])t\.me\//,
  // Signal nur als Messenger ("auf Signal", "Signal-Gruppe", "s i g n a l"), nicht als Zeichen ("gib mir ein Signal")
  /(^|[^a-zäöüß])(auf|über|ueber|via|per|bei|hast du|habe|nutze|nutzt du|on|use|have)\s+signal($|[^a-zäöüß])|(^|[^a-z])signal[\s-]?(app|messenger|gruppe|nummer|number)|(^|[^a-z])signal\s*[:@]|^\s*signal[\s?!.]*$/,
  /(^|[^a-z])(s[\s._*-]+i[\s._*-]+g[\s._*-]+n[\s._*-]+a[\s._*-]+l|[5$][i1!|]gn[a4@]l|s[1!|]gn[a4@]l|sign[4@]l)($|[^a-z])/,
  // Internetadresse ohne www: "max-garten.de"
  /(^|[^a-z0-9äöüß@.-])[a-z0-9äöüß-]{2,}\.(de|com|net|org|eu|shop|biz)($|[^a-z0-9äöüß])/,
  // Handynummer ohne führende Null: "176 1234 5678"
  /(^|[^0-9.,])1[567]\d[\s/-]{0,3}\d{3,4}[\s/-]?\d{4}($|[^0-9])/,
];

export function containsPrivateContact(text: string): boolean {
  const normalized = normalizeForContactCheck(text);
  return PATTERNS.some((p) => p.test(normalized));
}

export const CONTACT_WARNING =
  "Bitte gib keine privaten Kontaktdaten weiter (Telefonnummer, E-Mail, Messenger, Links). In Chats mit Jugendlichen werden solche Nachrichten nicht zugestellt, wiederholte Versuche führen zur Sperre der Kommunikation.";
