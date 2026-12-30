import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { fillText, translateMessage } from "../i18n-messages";

/**
 * Meldungen, die auf Deutsch entstehen (Server, Datenbank, src/lib), werden erst bei der Anzeige übersetzt.
 * Fehlt eine in MESSAGES_EN, sähe sie auf Englisch weiter deutsch aus - das fällt hier auf.
 */

const en = (text: string) => translateMessage(text, "en");

/** Nur für das Team oder den Betreiber, oder bewusst deutsch (siehe Kommentar in i18n-messages.ts). */
const NOT_SHOWN = /admin|system-status|service-role|rate-limit/;
const LEFT_GERMAN = [
  /^server_misconfigured/,
  /^Unauthorized/,
  /^Dein Konto ist derzeit /,
  /^<!doctype html>/i, // Fehlerseite und E-Mail-Vorlage
  /^KOPIE – nur für GreenMatch/,
];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === "__tests__"
        ? []
        : files(join(dir, e.name))
      : [join(dir, e.name)],
  );
}

const GERMAN =
  /[äöüßÄÖÜ„]|\b(der|die|das|den|dem|ein|eine|ist|nicht|und|du|dein|deine|bitte|kein|keine|nur|zum|zur|mit|für|auf)\b/i;

/** Fehlertexte: new Error("…"), new …Required("…"), fail("…") und zurückgegebene Hinweise in src/lib und in den Zwischenschritten jedes Server-Aufrufs */
function thrownMessages(): string[] {
  const found = new Set<string>();
  const root = resolve(process.cwd(), "src");
  for (const f of [
    ...files(join(root, "lib")),
    ...files(join(root, "integrations")),
    join(root, "start.ts"),
  ]) {
    if (!/\.tsx?$/.test(f) || NOT_SHOWN.test(f)) continue;
    const src = readFileSync(f, "utf-8");
    for (const m of src.matchAll(
      /\b(?:new (?:Error|\w+Required)\(|fail\(|autoApproved:|return|\/i,)\s*(?:"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`)/g,
    )) {
      const text = (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, "XY");
      if (GERMAN.test(text) && !LEFT_GERMAN.some((r) => r.test(text)))
        found.add(text);
    }
  }
  return [...found];
}

/** Titel der Benachrichtigungen in der App */
function notificationTitles(): string[] {
  const found = new Set<string>();
  for (const f of files(resolve(process.cwd(), "src/lib"))) {
    if (!/\.tsx?$/.test(f) || NOT_SHOWN.test(f)) continue;
    const src = readFileSync(f, "utf-8");
    for (const block of src.matchAll(/inApp:\s*\{[^}]*\}/g))
      for (const m of (block[0].match(/title:[^\n]*/)?.[0] ?? "").matchAll(
        /"([A-ZÄÖÜ][^"]{2,})"/g,
      ))
        found.add(m[1]);
  }
  return [...found];
}

/** RAISE EXCEPTION '…' in den Migrationen; Hinweise für den Betreiber nennen Dateien oder Tabellen */
function databaseMessages(): string[] {
  const dir = resolve(process.cwd(), "supabase/migrations");
  const found = new Set<string>();
  for (const f of readdirSync(dir))
    for (const m of readFileSync(join(dir, f), "utf-8").matchAll(
      /raise\s+exception\s+'((?:[^']|'')*)'/gi,
    )) {
      const text = m[1].replace(/''/g, "'").replace(/%/g, "XY");
      if (GERMAN.test(text) && !/public\.|\.sql|Tabelle|Rate-Limit|LIESMICH/.test(text))
        found.add(text);
    }
  return [...found];
}

describe("Meldungen auf Englisch", () => {
  it("jede Fehlermeldung aus src/lib hat eine Übersetzung", () => {
    const all = thrownMessages();
    expect(all.length).toBeGreaterThan(40);
    expect(all.filter((m) => en(m) === m)).toEqual([]);
  });

  it("jeder Titel einer Benachrichtigung hat eine Übersetzung", () => {
    const all = notificationTitles();
    expect(all.length).toBeGreaterThan(15);
    expect(all.filter((m) => en(m) === m)).toEqual([]);
  });

  it("jede Meldung aus der Datenbank hat eine Übersetzung", () => {
    const all = databaseMessages();
    expect(all.length).toBeGreaterThan(5);
    expect(all.filter((m) => en(m) === m)).toEqual([]);
  });

  it("auf Deutsch bleibt jede Meldung, wie sie ist", () => {
    for (const m of [...thrownMessages(), ...databaseMessages()])
      expect(translateMessage(m, "de")).toBe(m);
  });

  it("Beträge und Termine bekommen die englische Schreibweise", () => {
    expect(en("1.234,50 €")).toBe("€1,234.50");
    expect(en("30 €")).toBe("€30");
    expect(en("29.12.2026, 09:00 Uhr")).toBe("29/12/2026, 09:00");
    expect(en("am Dienstag, 29. Dezember um 10:00 Uhr")).toBe(
      "on Tuesday, 29 December at 10:00",
    );
    expect(en("Kommt morgen um 9:00 Uhr")).toBe("Coming tomorrow at 9:00");
    expect(en("Okt 2026")).toBe("Oct 2026");
  });

  it("Eingaben von Menschen bleiben unverändert", () => {
    for (const text of [
      "Anna Müller",
      "Bitte das Tor offen lassen",
      "Hecke an der Straße, ca. 12 m",
    ])
      expect(en(text)).toBe(text);
    expect(en("Heute hat dir geschrieben")).toBe("Heute wrote to you");
  });

  it("mehrere Meldungen in einem Text werden Satz für Satz übersetzt", () => {
    const [a, b] = thrownMessages().filter(
      (m) => /^[^.„]+\.$/.test(m) && !m.includes("XY"),
    );
    expect(en(`${a} ${b}`)).toBe(`${en(a)} ${en(b)}`);
  });
});

describe("Platzhalter", () => {
  it("setzt Werte ein und lässt Unbekanntes stehen", () => {
    expect(fillText("Hallo {name}, {n} neu", { name: "Kim", n: 2 })).toBe(
      "Hallo Kim, 2 neu",
    );
  });
});
