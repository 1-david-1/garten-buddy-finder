import { describe, expect, it } from "vitest";
import { addressText } from "@/lib/address";
import { dicts } from "@/lib/i18n";
import { fillText } from "@/lib/i18n-messages";
import {
  progress,
  readBrief,
  readOpen,
  remindersFor,
  walkKind,
  type WalkMessages,
} from "@/lib/job-reminders";
import {
  EMPTY_VISIT,
  briefText,
  checksFor,
  openPointsText,
  stopsFor,
  wishesOf,
  type Visit,
} from "@/lib/job-walk";
import { SERVICE_TYPES } from "@/lib/service-types";

type T = (key: string, vars?: Record<string, string | number>) => string;
const speak =
  (lang: "de" | "en", address: "du" | "sie" | null = null): T =>
  (key, vars) =>
    fillText(
      lang === "de" ? addressText(key, dicts.de[key] ?? `FEHLT ${key}`, address) : (dicts.en[key] ?? `FEHLT ${key}`),
      vars,
    );
const VOICES = [
  ["Deutsch", speak("de")],
  ["Deutsch mit Du", speak("de", "du")],
  ["Deutsch mit Sie", speak("de", "sie")],
  ["Englisch", speak("en")],
] as const;
const t = speak("de");
const visit = (v: Partial<Visit>): Visit => ({ ...EMPTY_VISIT, ...v });
const NOTE = "Der Rosenstock bleibt stehen.\n• Werkzeug: steht bereit\nDanke: bis Montag";
const TITLE = "Rasen „hinten“ mähen: Haus 3";

const walk = (brief: string | null, open: string | null = null, openId = "o1"): WalkMessages => ({
  brief: brief ? { id: "b1", body: brief } : null,
  open: open ? { id: openId, body: open } : null,
});
const list = (service: string, w: WalkMessages | undefined, say: T = t) =>
  remindersFor({ service, name: "Maria", walk: w }, say);
const section = (sections: ReturnType<typeof list>, id: string) => sections.find((s) => s.id === id);
const texts = (sections: ReturnType<typeof list>) =>
  sections.flatMap((s) => [...s.wishes, ...s.general].map((r) => r.text));

describe.each(VOICES)("Nachricht auf %s", (_, say) => {
  it.each(SERVICE_TYPES.map((s) => s.value))("%s: jede Antwort kommt so an, wie sie gegeben wurde", (service) => {
    const most = Math.max(...stopsFor(service).map((s) => s.options.length));
    for (let i = 0; i < most; i++) {
      const v = visit({
        wishes: Object.fromEntries(
          stopsFor(service)
            .filter((s) => s.options.length)
            .map((s) => [s.id, s.options[i % s.options.length]]),
        ),
        note: NOTE,
      });
      const body = briefText(service, v, TITLE, say);
      expect(walkKind(body)).toBe("brief");
      expect(readBrief(service, body)).toEqual(wishesOf(service, v));

      const open = { ...v, checks: Object.fromEntries(checksFor(service, v).map((id) => [id, "open" as const])) };
      const openBody = openPointsText(service, open, TITLE, say);
      expect(walkKind(openBody)).toBe("open");
      const points = readOpen(service, openBody);
      expect(points.map((p) => p.id)).toEqual(checksFor(service, v));
      expect(points.at(-1)?.text).toBe(NOTE);
      for (const p of points.filter((p) => p.wish)) expect(p.wish?.option).toBe(v.wishes[p.wish!.id]);
    }
  });
});

describe("andere Nachrichten", () => {
  it.each(["Hallo, bis morgen!", "", "Der Rundgang zu „Rasen“ war schön", "• Werkzeug: steht bereit"])(
    "%j ist kein Rundgang",
    (body) => {
      expect(walkKind(body)).toBeNull();
      expect(readBrief("rasenmähen", body)).toEqual([]);
      expect(readOpen("rasenmähen", body)).toEqual([]);
    },
  );
  it("eigene Worte kommen so an, wie sie dastehen; was nicht zur Leistung gehört, bleibt weg", () => {
    expect(
      readBrief("rasenmähen", "Rundgang zu „Rasen“\n• Schnitthöhe: 3 cm\n• Krone: ab\n• Grünabfall: \n• Zugang: bitte klingeln"),
    ).toEqual([
      { id: "height", option: "other", text: "3 cm" },
      { id: "access", option: "ring", text: null },
    ]);
  });
});

describe.each(VOICES)("Etwas anderes auf %s", (_, say) => {
  it.each(SERVICE_TYPES.map((s) => s.value))("%s: eigene Worte erreichen den Helfer an jeder Station", (service) => {
    const ids = stopsFor(service).filter((s) => s.options.length).map((s) => s.id);
    const own = Object.fromEntries(ids.map((id) => [id, `Mein Wunsch: ${id} • 100 %`]));
    const v = visit({ wishes: Object.fromEntries(ids.map((id) => [id, "other"])), others: own, note: NOTE });
    const body = briefText(service, v, TITLE, say);
    expect(readBrief(service, body)).toEqual(wishesOf(service, v));
    const seen = list(service, walk(body)).flatMap((s) => s.wishes.map((r) => r.text));
    for (const id of ids) expect(seen).toContain(`${t(`app.walk.${id}`)}: ${own[id]}`);

    const checks = Object.fromEntries(checksFor(service, v).map((id) => [id, "open" as const]));
    const points = readOpen(service, openPointsText(service, { ...v, checks }, TITLE, say));
    expect(points.map((p) => p.id)).toEqual(checksFor(service, v));
    for (const p of points) if (p.wish) expect(p.wish.text).toBe(own[p.id]);
  });
  it("eine mehrzeilige Anmerkung bleibt ganz, auch wenn sie wie ein Punkt beginnt", () => {
    const note = `${say("app.walkOpen.height")}: auch hinter dem Haus\nund neben der Garage`;
    const body = openPointsText("rasenmähen", visit({ note, checks: { note: "open" } }), "x", say);
    expect(readOpen("rasenmähen", body)).toEqual([{ id: "note", wish: null, text: note }]);
  });
  it("ein geänderter Text verliert seinen Haken", () => {
    const key = (text: string) =>
      section(list("rasenmähen", walk(briefText("rasenmähen", visit({ wishes: { height: "other" }, others: { height: text } }), "x", say))), "work")!.wishes[0].key;
    expect(key("nur vorne")).not.toBe(key("nur hinten"));
  });
});

describe("remindersFor", () => {
  const brief = (v: Partial<Visit>, service = "rasenmähen") => briefText(service, visit(v), "Rasen", t);

  it("allgemeine Punkte stehen immer da, mit und ohne Wünsche", () => {
    const full = walk(
      brief({ wishes: { height: "medium", waste: "bin", tools: "bring", access: "ring" }, note: "Rosen" }),
    );
    for (const w of [undefined, walk(null), full])
      for (const s of list("rasenmähen", w)) expect(s.general.length, s.id).toBeGreaterThan(0);
  });

  it("Wünsche stehen getrennt davon, jeder in seinem Moment", () => {
    const s = list(
      "rasenmähen",
      walk(brief({ wishes: { height: "medium", waste: "bin", tools: "bring", access: "ring" }, note: "Rosen" })),
    );
    expect(s.map((x) => [x.id, x.wishes.map((r) => r.text)])).toEqual([
      ["before", ["Werkzeug: bitte mitbringen", "Zugang: bitte klingeln"]],
      ["work", ["Schnitthöhe: mittel", "Rosen"]],
      ["leave", ["Grünabfall: in die Biotonne"]],
    ]);
  });

  it("fragt genau nach dem, was nicht angegeben ist", () => {
    const ask = (w: WalkMessages | undefined) => texts(list("rasenmähen", w)).filter((x) => x.includes("klären"));
    expect(ask(walk(null))).toEqual(["Mit Maria klären: Schnitthöhe, Grünabfall, Werkzeug, Zugang"]);
    expect(ask(walk(brief({ wishes: { height: "short", tools: "ready" } })))).toEqual([
      "Mit Maria klären: Grünabfall, Zugang",
    ]);
    // Noch nicht geladen: nichts behaupten
    expect(ask(undefined)).toEqual([]);
  });

  it("packt kein Werkzeug ein, das bereitsteht", () => {
    const pack = (v: Partial<Visit>) => texts(list("rasenmähen", walk(brief(v)))).some((x) => x.includes("eingepackt"));
    expect(pack({ wishes: { tools: "ready" } })).toBe(false);
    expect(pack({ wishes: { tools: "bring" } })).toBe(true);
    expect(pack({ note: "x" })).toBe(true);
  });

  it("„weiß ich nicht“ ist kein Wunsch, sondern wird geklärt", () => {
    const s = list("bewässerung", walk(brief({ wishes: { tap: "unsure", tools: "ready", access: "open" } }, "bewässerung")));
    expect(section(s, "work")!.wishes).toEqual([]);
    expect(texts(s)).toContain("Mit Maria klären: Wasseranschluss");
  });

  it("widerspricht „direkt nach Beschreibung“ nicht", () => {
    const asks = (plan: string) =>
      texts(list("gartendesign", walk(brief({ wishes: { plan } }, "gartendesign")))).includes("Vor größeren Änderungen nachgefragt");
    expect(asks("begin")).toBe(false);
    expect(asks("talk")).toBe(true);
  });

  it("trennt einen freien Punkt, der wie ein bekannter heißt", () => {
    const v = visit({ note: "Aufräumen", checks: { tidy: "open", note: "open" } });
    const points = readOpen("rasenmähen", openPointsText("rasenmähen", v, "Rasen", t));
    expect(points.map((p) => p.id)).toEqual(["tidy", "note"]);
  });

  it("ein geänderter Wunsch bekommt einen neuen Schlüssel, ein gleicher behält ihn", () => {
    const key = (height: string, say: T = t) =>
      section(
        list("rasenmähen", walk(briefText("rasenmähen", visit({ wishes: { height } }), "Rasen", say))),
        "work",
      )!.wishes[0].key;
    expect(key("short")).not.toBe(key("long"));
    expect(key("short")).toBe(key("short", speak("en")));
  });

  it("offene Punkte stehen zuerst und sind nach erneutem Schicken wieder offen", () => {
    const v = visit({ wishes: { height: "short" }, checks: { height: "open", tidy: "open" } });
    const body = openPointsText("rasenmähen", v, "Rasen", t);
    const first = list("rasenmähen", walk(null, body))[0];
    expect(first.id).toBe("open");
    expect(first.wishes.map((r) => r.text)).toEqual(["Rasen mähen: kurz", "Aufräumen"]);
    expect(list("rasenmähen", walk(null, body, "o2"))[0].wishes[0].key).not.toBe(first.wishes[0].key);
  });

  it("zeigt die Wünsche in der Sprache des Helfers", () => {
    const s = list("rasenmähen", walk(brief({ wishes: { height: "short" } })), speak("en"));
    expect(section(s, "work")!.wishes[0].text).toBe("Cutting height: short");
  });

  it.each(SERVICE_TYPES.map((s) => s.value))("%s: alle Texte da, alle Schlüssel verschieden", (service) => {
    for (const [, say] of VOICES) {
      const s = list(service, walk(null), say);
      expect(texts(s).filter((x) => /FEHLT|\{\w+\}/.test(x))).toEqual([]);
      const keys = s.flatMap((x) => [...x.wishes, ...x.general].map((r) => r.key));
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys.length).toBeLessThanOrEqual(11);
    }
  });

  it("zählt nur Haken an Punkten, die es noch gibt", () => {
    const s = list("rasenmähen", walk(null));
    const { count } = progress(s, {});
    expect(progress(s, { "wish:height:short": true, "app.reminders.tidy": true })).toEqual({ done: 1, count });
  });
});
