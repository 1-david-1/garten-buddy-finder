import { dicts } from "@/lib/i18n";
import { OTHER, stopsFor, wishText, type CheckId, type StopId, type Wish } from "@/lib/job-walk";

/*
 * Erinnerungen für den Helfer: was er vor, bei und nach der Arbeit nicht vergessen soll. Die Wünsche des Auftraggebers stehen nur in
 * der Nachricht, die er nach dem Rundgang schickt (lib/job-walk.ts: briefText, openPointsText). Hier werden sie daraus wieder
 * gelesen. Alles ohne Oberfläche, damit es sich prüfen lässt.
 */

type Translate = (key: string, vars?: Record<string, string | number>) => string;
type Kind = "brief" | "open";
type Texts = Record<string, string>;

const HEAD: Record<Kind, string> = { brief: "app.walk.briefHead", open: "app.walk.openHead" };
/** Die Nachricht steht in der Sprache des Auftraggebers, nicht in der des Helfers. */
const LANGUAGES: Texts[] = [dicts.de, dicts.en];

/** Womit eine Rundgang-Nachricht beginnt, bis zum Titel des Auftrags */
export const WALK_STARTS = (["brief", "open"] as const).flatMap((kind) =>
  LANGUAGES.map((texts) => ({ kind, start: texts[HEAD[kind]].split("{title}")[0] })),
);

export const walkKind = (body: string): Kind | null =>
  WALK_STARTS.find(({ start }) => body.startsWith(start))?.kind ?? null;

const BULLET = "• ";

/** Sprache und Punkte einer Rundgang-Nachricht, oder null, wenn es keine ist */
function read(kind: Kind, body: string) {
  const [head, ...lines] = body.replace(/\r\n/g, "\n").split("\n");
  for (const texts of LANGUAGES) {
    const [start, end] = texts[HEAD[kind]].split("{title}");
    if (head.startsWith(start) && head.trimEnd().endsWith(end)) return { texts, lines };
  }
  return null;
}

/** Eigene Worte hinter „Grünabfall: “, wenn dort keine der Antworten zur Auswahl steht */
const ownWords = (line: string, start: string) =>
  line.startsWith(`${start}: `) ? line.slice(start.length + 2).trim() : "";

/** Die Wünsche aus der Nachricht zum Rundgang. Was nicht zur Leistung passt, bleibt weg. */
export function readBrief(service: string, body: string): Wish[] {
  const message = read("brief", body);
  if (!message) return [];
  const { texts, lines } = message;
  const wishes: Wish[] = [];
  for (const [i, line] of lines.entries()) {
    // Der freie Punkt kommt zuletzt und kann über mehrere Zeilen gehen.
    const note = `${BULLET}${texts["app.walk.note"]}: `;
    if (line.startsWith(note)) {
      const text = [line.slice(note.length), ...lines.slice(i + 1)].join("\n").trim();
      if (text) wishes.push({ id: "note", option: null, text });
      break;
    }
    for (const { id, options } of stopsFor(service)) {
      const option = options.find(
        (o) => line === `${BULLET}${texts[`app.walk.${id}`]}: ${texts[`app.walk.${id}.${o}`]}`,
      );
      if (wishes.some((w) => w.id === id)) continue;
      const own = option ? "" : ownWords(line, `${BULLET}${texts[`app.walk.${id}`]}`);
      if (option) wishes.push({ id, option, text: null });
      else if (own) wishes.push({ id, option: OTHER, text: own });
    }
  }
  return wishes;
}

export type OpenPoint = { id: CheckId; wish: Wish | null; text: string | null };

/** Was bei der Abnahme noch offen war */
export function readOpen(service: string, body: string): OpenPoint[] {
  const message = read("open", body);
  if (!message) return [];
  const { texts, lines } = message;
  const ids: CheckId[] = [...stopsFor(service).map((s) => s.id), "work", "tidy"];
  const points: OpenPoint[] = [];
  for (const [i, line] of lines.entries()) {
    const known = ids
      .filter((id) => texts[`app.walkOpen.${id}`])
      .flatMap((id): OpenPoint[] => {
        const start = `${BULLET}${texts[`app.walkOpen.${id}`]}`;
        if (line === start) return [{ id, wish: null, text: null }];
        const stop = stopsFor(service).find((s) => s.id === id);
        if (!stop) return [];
        const option = stop.options.find((o) => line === `${start}: ${texts[`app.walk.${id}.${o}`]}`);
        if (option) return [{ id, wish: { id: stop.id, option, text: null }, text: null }];
        // Eigene Worte stehen immer in einer Zeile. Geht es ohne neuen Punkt weiter, ist es der freie Punkt.
        const next = lines[i + 1];
        const own = next === undefined || next.startsWith(BULLET) ? ownWords(line, start) : "";
        return own ? [{ id, wish: { id: stop.id, option: OTHER, text: own }, text: null }] : [];
      })
      .at(0);
    // Heißt der freie Punkt wie ein bekannter, kommt er danach.
    if (known && !points.some((p) => p.id === known.id)) {
      points.push(known);
      continue;
    }
    // Alles andere ist der freie Punkt, und der steht zuletzt.
    const text = [line.startsWith(BULLET) ? line.slice(BULLET.length) : line, ...lines.slice(i + 1)]
      .join("\n")
      .trim();
    if (text) points.push({ id: "note", wish: null, text });
    break;
  }
  return points;
}

export type WalkMessage = { id: string; body: string };
/** Die jeweils neueste Nachricht des Auftraggebers; null: keine geschickt */
export type WalkMessages = Record<Kind, WalkMessage | null>;

export type Reminder = { key: string; text: string };
export type Section = {
  id: "open" | "before" | "work" | "leave";
  /** Vom Auftraggeber genannt */
  wishes: Reminder[];
  /** Gilt immer */
  general: Reminder[];
};

/** Leistungen, bei denen meist ein Gerät mit Akku oder Motor im Einsatz ist */
const POWERED = ["rasenmähen", "heckenschnitt"];
/** Worauf es bei der Leistung unabhängig vom Auftrag ankommt */
const CARE: Record<string, string> = {
  rasenmähen: "app.reminders.careLawn",
  heckenschnitt: "app.reminders.careNests",
  baumpflege: "app.reminders.careNests",
  laub: "app.reminders.careLeaves",
  blumenbeete: "app.reminders.careBed",
  unkraut: "app.reminders.careBed",
  gartendesign: "app.reminders.carePlan",
  bewässerung: "app.reminders.careWater",
};

const WHEN: Partial<Record<StopId, Section["id"]>> = {
  tools: "before",
  access: "before",
  waste: "leave",
};

/**
 * Die ganze Liste. walk ist undefined, solange unbekannt ist, was geschickt wurde: Dann fehlt „klären“, denn vielleicht ist es das längst.
 */
export function remindersFor(
  { service, name, walk }: { service: string; name: string; walk: WalkMessages | undefined },
  t: Translate,
): Section[] {
  // „Weiß ich nicht“ ist kein Wunsch, sondern muss geklärt werden.
  const wishes = (walk?.brief ? readBrief(service, walk.brief.body) : []).filter(
    (w) => w.option !== "unsure",
  );
  const wish = (id: StopId) => wishes.find((w) => w.id === id);
  const said = (when: Section["id"]) =>
    wishes
      .filter((w) => (WHEN[w.id] ?? "work") === when)
      .map((w) => ({
        // Mit der Antwort im Schlüssel verliert ein geänderter Wunsch seinen Haken.
        key: `wish:${w.id}:${w.text ?? w.option}`,
        text: w.id === "note" ? wishText(w, t) : `${t(`app.walk.${w.id}`)}: ${wishText(w, t)}`,
      }));
  const point = (key: string): Reminder => ({ key, text: t(key) });

  const missing = walk
    ? stopsFor(service)
        .map((s) => s.id)
        .filter((id) => id !== "note" && !wish(id))
    : [];
  const ask = missing.length
    ? [
        {
          key: `ask:${missing.join()}`,
          text: t("app.reminders.ask", {
            name,
            points: missing.map((id) => t(`app.walk.${id}`)).join(", "),
          }),
        },
      ]
    : [];
  const pack =
    wish("tools")?.option === "ready"
      ? []
      : [point(POWERED.includes(service) ? "app.reminders.packPowered" : "app.reminders.pack")];

  // „Direkt nach Beschreibung“ heißt: nicht erst fragen.
  const care = wish("plan")?.option === "begin" ? undefined : CARE[service];

  const open = walk?.open;
  const sections: Section[] = [
    {
      id: "open",
      wishes: open
        ? readOpen(service, open.body).map((p) => ({
            // Schickt der Auftraggeber es noch einmal, ist es noch nicht erledigt.
            key: `open:${open.id}:${p.id}`,
            text:
              p.text ??
              `${t(`app.walkOpen.${p.id}`)}${p.wish ? `: ${wishText(p.wish, t)}` : ""}`,
          }))
        : [],
      general: [],
    },
    {
      id: "before",
      wishes: said("before"),
      general: [point("app.reminders.details"), ...ask, ...pack, point("app.reminders.gear")],
    },
    {
      id: "work",
      wishes: said("work"),
      general: [
        point("app.reminders.photo"),
        ...(care ? [point(care)] : []),
      ],
    },
    {
      id: "leave",
      wishes: said("leave"),
      general: [
        point("app.reminders.look"),
        point("app.reminders.tidy"),
        point("app.reminders.gate"),
        point("app.reminders.receipt"),
      ],
    },
  ];
  return sections.filter((s) => s.wishes.length + s.general.length > 0);
}

export function progress(sections: Section[], checked: Record<string, boolean>) {
  const all = sections.flatMap((s) => [...s.wishes, ...s.general]);
  return { done: all.filter((r) => checked[r.key]).length, count: all.length };
}
