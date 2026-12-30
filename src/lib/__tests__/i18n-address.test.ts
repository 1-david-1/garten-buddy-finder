import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { addressMessage, addressText } from "@/lib/address";
import { dicts } from "@/lib/i18n";
import { KEYS_DU, KEYS_SIE, MESSAGES_DU, MESSAGES_SIE } from "@/lib/i18n-address";
import { MESSAGES_EN } from "@/lib/i18n-messages";

/**
 * Wer „Sie“ gewählt hat, soll nirgends geduzt werden. Kommt irgendwo ein neuer Text mit Anrede dazu, schlägt das hier fehl:
 * Dann fehlt die Sie-Fassung in i18n-address.ts (KEYS_SIE für t(), MESSAGES_SIE für tm() und E-Mails).
 */
const DU = /(?<![\p{L}-])(du|dich|dir|dein(e[mnrs]?)?|euch|euer|eure[mnrs]?)(?![\p{L}-])/iu;
/** Imperative und Verbformen, die ohne Pronomen duzen */
const DU_VERB =
  /(^|[.!?:–] |[Bb]itte |[Dd]ann |[„(])(gib|wähle?|prüfe?|schau|schreib|tipp|klick|lade|öffne|melde|versuche|versuch(?! ?,)|bestätige|trage?|nimm|such|schick|leg|mach|warte|achte|sprich|lies|frag|hol|bezahle?|zieh|vereinbare|schlag|stell|erstelle|beschreibe?|ergänze|ändere|verbinde|reiche?|wende|bewerte)(?![\p{L}])(?! ich)/iu;
const SIE = /(?<!\p{L})(Ihnen|Ihr(e[mnrs]?)?)(?!\p{L})/u;
const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();

/** Die Wahl selbst zeigt beide Formen. Und die Nachricht, die ein Kind seinen Eltern schickt, duzt die Eltern. */
const BOTH = /^address\.|^app\.guardianInviteStep\.hiIdLikeToDo$/;

describe("Texte der Oberfläche in beiden Anreden", () => {
  it("niemand wird trotz „Sie“ geduzt", () => {
    const left = Object.entries(dicts.de)
      .filter(([k]) => !BOTH.test(k))
      .map(([k, v]) => [k, addressText(k, v, "sie")])
      .filter(([, v]) => DU.test(v) || DU_VERB.test(v));
    expect(left).toEqual([]);
  });
  it("niemand wird trotz „Du“ gesiezt", () => {
    const left = Object.entries(dicts.de)
      .filter(([k]) => !BOTH.test(k))
      .map(([k, v]) => [k, addressText(k, v, "du")])
      // „Ihr“ am Satzanfang kann auch „ihr beide“ meinen
      .filter(([, v]) => /(?<!\p{L})(Ihnen|Ihre[mnrs]?)(?!\p{L})/u.test(v) || /\p{Ll} Ihr(?!\p{L})/u.test(v));
    expect(left).toEqual([]);
  });
  it.each([
    ["Sie", KEYS_SIE],
    ["Du", KEYS_DU],
  ])("Fassung %s: nur bekannte Schlüssel, dieselben Platzhalter, wirklich anders", (_, texts) => {
    for (const [k, v] of Object.entries(texts)) {
      expect(dicts.de, k).toHaveProperty([k]);
      expect(placeholders(v), k).toBe(placeholders(dicts.de[k]));
      expect(v, k).not.toBe(dicts.de[k]);
    }
  });
});

const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "__tests__" ? [] : walk(join(d, e.name))) : [join(d, e.name)],
  );

/**
 * Feste Texte, die für alle gleich bleiben: Rechtstexte und Einwilligungen (ihr Wortlaut ist ein Nachweis), öffentliche Seiten vor
 * der Registrierung, Eltern ohne eigenes Konto, Team-Bereich.
 */
const FIXED =
  /i18n|types\.ts$|routeTree|consent-texts|error-page|garden-view|contact-detection|system-status|admin|components\/landing|routes\/(nutzungsbedingungen|datenschutz|einverstaendnis|eltern-|auftrag-freigabe|freiburg|arbeit|vermittler|index|__root)/;

function literals(): [file: string, text: string][] {
  const out: [string, string][] = [];
  for (const f of walk("src")) {
    if (!/\.tsx?$/.test(f) || FIXED.test(f)) continue;
    const source = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const add = (s: string) =>
      s.split(/<[^>]*>/).forEach((p) => {
        const text = p.replace(/\s+/g, " ").trim();
        if (/ /.test(text) && (DU.test(text) || SIE.test(text))) out.push([f, text]);
      });
    const visit = (n: ts.Node) => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isJsxText(n)) add(n.text);
      else if (ts.isTemplateExpression(n)) add(n.head.text + n.templateSpans.map((s) => `XY${s.literal.text}`).join(""));
      ts.forEachChild(n, visit);
    };
    visit(source);
  }
  return out;
}

describe("Meldungen, Benachrichtigungen und E-Mails in beiden Anreden", () => {
  it("jede Meldung im Code mit „du“ hat eine Sie-Fassung", () => {
    const left = literals().filter(([, s]) => DU.test(addressMessage(s, "sie")));
    expect(left).toEqual([]);
  });
  it("jede Meldung aus der Übersetzungsliste mit „du“ hat eine Sie-Fassung", () => {
    const left = Object.keys(MESSAGES_EN)
      .map((s) => s.replace(/\{\w+\}/g, "XY"))
      .filter((s) => DU.test(addressMessage(s, "sie")) || DU_VERB.test(addressMessage(s, "sie")));
    expect(left).toEqual([]);
  });
  it.each([
    ["Sie", MESSAGES_SIE],
    ["Du", MESSAGES_DU],
  ])("Fassung %s: dieselben Platzhalter, nie nur ein Platzhalter", (_, texts) => {
    for (const [from, to] of Object.entries(texts)) {
      expect(placeholders(to), from).toBe(placeholders(from));
      expect(from.replace(/\{\w+\}/g, "").replace(/[^\p{L}]/gu, "").length, from).toBeGreaterThan(3);
    }
  });
});
