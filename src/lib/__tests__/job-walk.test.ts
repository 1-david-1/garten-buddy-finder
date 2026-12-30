import { describe, expect, it } from "vitest";
import { dicts } from "@/lib/i18n";
import {
  EMPTY_VISIT,
  briefText,
  checksFor,
  isVisits,
  lastWishes,
  openPoints,
  openPointsText,
  sentToHelper,
  shownWork,
  stopsFor,
  visitMode,
  wishCount,
  type Visit,
} from "@/lib/job-walk";
import { SERVICE_TYPES } from "@/lib/service-types";

const t = (key: string, vars?: Record<string, unknown>) =>
  Object.entries(vars ?? {}).reduce(
    (text, [k, v]) => text.replace(`{${k}}`, String(v)),
    dicts.de[key] ?? `FEHLT ${key}`,
  );
const visit = (v: Partial<Visit>): Visit => ({ ...EMPTY_VISIT, ...v });

describe("stopsFor: jede Leistung hat ihren eigenen Rundgang", () => {
  it("beginnt beim beauftragten Objekt und endet mit dem freien Punkt", () => {
    expect(stopsFor("rasenmähen").map((s) => s.id)).toEqual([
      "height",
      "waste",
      "tools",
      "access",
      "note",
    ]);
    expect(stopsFor("heckenschnitt")[0].id).toBe("shape");
    expect(stopsFor("laub")[0].id).toBe("area");
    expect(stopsFor("unkraut")[0].id).toBe("keep");
    expect(stopsFor("baumpflege")[0].id).toBe("crown");
    expect(stopsFor("bewässerung")[0].id).toBe("tap");
  });

  it("fragt nur nach Schnittgut, wo welches anfällt", () => {
    const ids = (s: string) => stopsFor(s).map((x) => x.id);
    expect(ids("bewässerung")).not.toContain("waste");
    expect(ids("sonstiges")).toEqual(["tools", "access", "note"]);
  });

  it("bietet den Haufen für Igel nur beim Laub an", () => {
    const waste = (s: string) => stopsFor(s).find((x) => x.id === "waste")!.options;
    expect(waste("laub")).toContain("pile");
    expect(waste("rasenmähen")).not.toContain("pile");
  });

  it.each(SERVICE_TYPES.map((s) => s.value))("%s: alle Texte gibt es auf Deutsch und Englisch", (service) => {
    for (const { id, options } of stopsFor(service)) {
      const keys = [
        `app.walk.${id}`,
        `app.walk.${id}Ask`,
        ...options.map((o) => `app.walk.${id}.${o}`),
      ];
      for (const key of keys) {
        expect(dicts.de[key], key).toBeTruthy();
        expect(dicts.en[key], key).toBeTruthy();
      }
    }
    for (const id of checksFor(service, EMPTY_VISIT)) {
      expect(dicts.de[`app.walkCheck.${id}`], id).toBeTruthy();
      expect(dicts.en[`app.walkCheck.${id}`], id).toBeTruthy();
    }
  });
});

describe("visitMode: vorher einweisen, nachher abnehmen", () => {
  it.each([
    ["offers", "brief"],
    ["choose", "brief"],
    ["waitAccept", "brief"],
    ["date", "brief"],
    ["moved", "brief"],
    ["ready", "brief"],
    ["working", "look"],
    ["check", "check"],
    ["pay", "check"],
    ["clarify", "look"],
    ["done", "look"],
  ] as const)("%s: %s", (headline, mode) => {
    expect(visitMode(headline)).toBe(mode);
  });
});

describe("briefText: was der Helfer liest", () => {
  it("nennt nur, was angegeben ist, in der Reihenfolge des Rundgangs", () => {
    const text = briefText(
      "rasenmähen",
      visit({ wishes: { access: "ring", height: "medium" }, note: "  Der Igel wohnt hinten.  " }),
      "Rasen mähen",
      t,
    );
    expect(text).toBe(
      "Rundgang zu „Rasen mähen“\n" +
        "• Schnitthöhe: mittel\n" +
        "• Zugang: bitte klingeln\n" +
        "• Außerdem: Der Igel wohnt hinten.",
    );
  });

  it("ohne Angaben gibt es nichts zu schicken", () => {
    expect(briefText("rasenmähen", EMPTY_VISIT, "x", t)).toBe("");
    expect(briefText("rasenmähen", visit({ note: "   " }), "x", t)).toBe("");
  });

  it("übergeht Angaben, die zu dieser Leistung nicht gehören", () => {
    expect(briefText("sonstiges", visit({ wishes: { height: "long" } }), "x", t)).toBe("");
    expect(wishCount("sonstiges", visit({ wishes: { height: "long" } }))).toBe(0);
  });
});

describe("Abnahme", () => {
  it("prüft Arbeit, Schnittgut und Ordnung, den freien Punkt nur, wenn es einen gibt", () => {
    expect(checksFor("rasenmähen", EMPTY_VISIT)).toEqual(["height", "waste", "tidy"]);
    expect(checksFor("rasenmähen", visit({ note: "Igel" }))).toEqual(["height", "waste", "tidy", "note"]);
    expect(checksFor("sonstiges", EMPTY_VISIT)).toEqual(["work", "tidy"]);
  });

  it("offen ist nur, was als fehlend markiert wurde", () => {
    const v = visit({ checks: { height: "ok", waste: "open" } });
    expect(openPoints("rasenmähen", v)).toEqual(["waste"]);
  });

  it("schreibt dem Helfer genau die offenen Punkte", () => {
    const v = visit({ checks: { height: "ok", waste: "open", note: "open" }, note: "Tor schließen" });
    expect(openPointsText("rasenmähen", v, "Rasen mähen", t)).toBe(
      "Beim Rundgang zu „Rasen mähen“ ist noch offen:\n• Grünabfall\n• Tor schließen",
    );
    // Was vereinbart war, steht dabei.
    expect(openPointsText("rasenmähen", { ...v, wishes: { waste: "compost" } }, "Rasen mähen", t)).toContain(
      "• Grünabfall: auf den Kompost\n",
    );
    expect(openPointsText("rasenmähen", EMPTY_VISIT, "x", t)).toBe("");
  });
});

describe("lastWishes: beim nächsten Mal wieder so", () => {
  const jobs = [
    { id: "neu", service_type: "rasenmähen", created_at: "2027-06-10" },
    { id: "alt", service_type: "rasenmähen", created_at: "2027-04-10" },
    { id: "mai", service_type: "rasenmähen", created_at: "2027-05-10" },
    { id: "hecke", service_type: "heckenschnitt", created_at: "2027-06-01" },
  ];
  it("nimmt die jüngsten Angaben zur selben Leistung", () => {
    const visits = {
      alt: visit({ wishes: { height: "long" } }),
      mai: visit({ wishes: { height: "short" } }),
      hecke: visit({ wishes: { shape: "lower" } }),
    };
    expect(lastWishes(visits, jobs[0], jobs)?.wishes).toEqual({ height: "short" });
  });
  it("nichts Früheres: kein Vorschlag, und Haken werden nie übernommen", () => {
    expect(lastWishes({}, jobs[0], jobs)).toBeNull();
    const visits = { alt: visit({ checks: { height: "ok" }, wishes: { access: "open" }, sent: "x" }) };
    expect(lastWishes(visits, jobs[0], jobs)).toEqual(visit({ wishes: { access: "open" } }));
  });
});

describe("isVisits: Kaputtes aus dem Browser wird verworfen", () => {
  it.each([null, 3, [], { a: 1 }, { a: { wishes: [], note: "", checks: {} } }, { a: { wishes: {}, note: 4, checks: {} } }, { a: { wishes: { height: 3 }, note: "", checks: {} } }])(
    "%j",
    (value) => expect(isVisits(value)).toBe(false),
  );
  it("nimmt Gespeichertes an", () => {
    expect(isVisits({})).toBe(true);
    expect(isVisits({ a: visit({ wishes: { height: "long" }, sent: "Text" }) })).toBe(true);
  });
});

describe("shownWork: im Garten steht nur, was stimmt", () => {
  const done = visit({ wishes: { height: "medium" } });

  it.each(["offers", "choose", "waitAccept", "date", "ready", "moved"] as const)(
    "%s: vor dem Termin ist nichts bearbeitet",
    (headline) => {
      expect(shownWork("rasenmähen", done, headline, null)).toEqual({ look: null, preview: false });
      expect(shownWork("rasenmähen", done, headline, "waste")).toEqual({ look: null, preview: false });
      expect(shownWork("gartendesign", EMPTY_VISIT, headline, null)).toEqual({ look: "wild", preview: false });
    },
  );

  it("nur an der Station selbst gibt es eine Vorschau, und sie heißt auch so", () => {
    expect(shownWork("rasenmähen", done, "ready", "height")).toEqual({ look: "medium", preview: true });
    expect(shownWork("rasenmähen", EMPTY_VISIT, "ready", "height")).toEqual({ look: null, preview: false });
  });

  it("jede Höhe und jeder Schnitt hat sein eigenes Bild", () => {
    const lawn = (height: string) => shownWork("rasenmähen", visit({ wishes: { height } }), "ready", "height").look;
    expect(["short", "medium", "long"].map(lawn)).toEqual(["short", "medium", "long"]);
    const hedge = (shape: string) => shownWork("heckenschnitt", visit({ wishes: { shape } }), "ready", "shape").look;
    expect(["trim", "lower"].map(hedge)).toEqual(["done", "lower"]);
  });

  it("wer erst fragen oder besprechen will, bekommt kein Ergebnis gezeigt", () => {
    expect(shownWork("baumpflege", visit({ wishes: { crown: "discuss" } }), "ready", "crown").preview).toBe(false);
    expect(shownWork("unkraut", visit({ wishes: { keep: "ask" } }), "ready", "keep")).toEqual({ look: null, preview: false });
    expect(shownWork("gartendesign", visit({ wishes: { plan: "begin" } }), "ready", "plan").preview).toBe(false);
  });

  it("während der Arbeit ist der Helfer da, aber kein Fortschritt behauptet", () => {
    expect(shownWork("rasenmähen", done, "working", null)).toEqual({ look: "helper", preview: false });
    expect(shownWork("gartendesign", EMPTY_VISIT, "working", null)).toEqual({ look: "wildHelper", preview: false });
  });

  it("nach dem Termin ist erst fertig, was der Auftraggeber bestätigt hat", () => {
    expect(shownWork("rasenmähen", done, "check", null).look).toBeNull();
    expect(shownWork("rasenmähen", visit({ checks: { height: "ok" } }), "check", null).look).toBe("short");
    expect(shownWork("rasenmähen", done, "pay", null).look).toBe("medium");
    expect(shownWork("laub", EMPTY_VISIT, "done", null).look).toBe("done");
    expect(shownWork("gartendesign", EMPTY_VISIT, "done", null).look).toBeNull();
  });
});

describe("sentToHelper: ein neuer Helfer hat die alte Nachricht nicht bekommen", () => {
  const sent = visit({ sent: "Wünsche", sentOpen: "Offen", sentTo: "lea" });

  it("beim selben Helfer bleibt alles geschickt", () => {
    expect(sentToHelper(sent, "lea")).toEqual(sent);
  });

  it("übernimmt jemand anderes oder steht niemand fest, gilt nichts als geschickt", () => {
    for (const helper of ["ben", null]) {
      const now = sentToHelper(sent, helper);
      expect(now.sent).toBeUndefined();
      expect(now.sentOpen).toBeUndefined();
      expect(now.wishes).toEqual(sent.wishes);
    }
  });
});
