import { describe, expect, it } from "vitest";
import { addressEmail, addressMessage, addressOf, addressText } from "@/lib/address";

const texts = {
  sie: {
    keys: { "x.hello": "Schön, dass Sie da sind, {name}" },
    messages: {
      "Du hast ein neues Angebot von {name}.": "Sie haben ein neues Angebot von {name}.",
      "Bitte prüfe deine Eingabe.": "Bitte prüfen Sie Ihre Eingabe.",
      "Hallo {name},": "Guten Tag {name},",
      "Dein Helfer kommt": "Ihr Helfer kommt",
    },
  },
  du: { keys: { "p.child": "Dein Kind" }, messages: { "Ihr Kind wartet.": "Dein Kind wartet." } },
};

describe("addressOf: die Wahl aus dem Konto", () => {
  it("kennt nur du und sie", () => {
    expect(addressOf({ address: "sie" })).toBe("sie");
    expect(addressOf({ address: "du" })).toBe("du");
    for (const bad of [undefined, null, {}, { address: "<b>" }, { address: 1 }]) expect(addressOf(bad)).toBeNull();
  });
});

describe("addressText: Texte der Oberfläche", () => {
  it("nimmt die gewählte Fassung, sonst den Ausgangstext", () => {
    expect(addressText("x.hello", "Schön, dass du da bist, {name}", "sie", texts)).toContain("Sie da sind");
    expect(addressText("x.hello", "Schön, dass du da bist, {name}", "du", texts)).toContain("du da bist");
    expect(addressText("p.child", "Ihr Kind", "du", texts)).toBe("Dein Kind");
    expect(addressText("p.child", "Ihr Kind", null, texts)).toBe("Ihr Kind");
  });
});

describe("addressMessage: fertige Meldungen", () => {
  it("findet Vorlagen mit eingesetzten Namen und lässt die Namen unverändert", () => {
    expect(addressMessage("Du hast ein neues Angebot von Du-Yen.", "sie", texts)).toBe("Sie haben ein neues Angebot von Du-Yen.");
  });
  it("übersetzt mehrere Sätze einzeln und lässt Unbekanntes stehen", () => {
    expect(addressMessage("Bitte prüfe deine Eingabe. Ganz eigener Text.", "sie", texts)).toBe("Bitte prüfen Sie Ihre Eingabe. Ganz eigener Text.");
    expect(addressMessage("Kannst du Samstag?", "sie", texts)).toBe("Kannst du Samstag?");
    expect(addressMessage("Bitte prüfe deine Eingabe.", null, texts)).toBe("Bitte prüfe deine Eingabe.");
  });
});

describe("addressEmail", () => {
  it("ändert nur den sichtbaren Text, nie Links, Gestaltung oder Nutzereingaben", () => {
    const html = '<style>.du{color:red}</style><h1>Dein Helfer kommt</h1><p class="du">Hallo Ada &amp; Bo,</p>\n<a href="https://x.de/?t=Dein Helfer kommt">Zum Auftrag</a><p>&lt;b&gt; du &lt;/b&gt;</p>';
    const out = addressEmail(html, "sie", texts);
    expect(out).toContain("<h1>Ihr Helfer kommt</h1>");
    expect(out).toContain("Guten Tag Ada &amp; Bo,");
    expect(out).toContain('href="https://x.de/?t=Dein Helfer kommt"');
    expect(out).toContain(".du{color:red}");
    expect(out).toContain("&lt;b&gt; du &lt;/b&gt;");
  });
  it("lässt durch eingesetzte Zeichen kein HTML entstehen", () => {
    const out = addressEmail("<p>Hallo &lt;script&gt;,</p>", "sie", texts);
    expect(out).toBe("<p>Guten Tag &lt;script&gt;,</p>");
  });
});
