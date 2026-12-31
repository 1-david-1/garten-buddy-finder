import type { JobHeadline } from "@/lib/job-scene";

/*
 * Der Rundgang zu einem Auftrag, wie man ihn mit einem Gärtner auch in echt macht. Vor dem Termin: an Ort und Stelle sagen, worauf es
 * ankommt. Nach der Arbeit: noch einmal durchgehen, bevor bezahlt wird. Die Angaben bleiben im Browser, bis der Auftraggeber sie dem
 * Helfer als Nachricht schickt. Alles ohne Oberfläche, damit es sich prüfen lässt.
 */

/** Stationen, an denen gefragt wird. note ist der freie Punkt ohne Auswahl. */
export type StopId =
  | "height"
  | "shape"
  | "area"
  | "keep"
  | "crown"
  | "plan"
  | "tap"
  | "waste"
  | "tools"
  | "access"
  | "note";
/** Stationen der Abnahme: dieselben Orte, dazu die Arbeit allgemein und ob aufgeräumt ist */
export type CheckId = StopId | "work" | "tidy";
export type Stop = { id: StopId; options: string[] };

const TOOLS: Stop = { id: "tools", options: ["ready", "bring", "discuss"] };
const ACCESS: Stop = { id: "access", options: ["open", "ring", "outside"] };
const NOTE: Stop = { id: "note", options: [] };
const waste = (...more: string[]): Stop => ({
  id: "waste",
  options: ["bin", "compost", "take", ...more],
});

const FIRST: Record<string, Stop[]> = {
  rasenmähen: [{ id: "height", options: ["short", "medium", "long"] }, waste("leave")],
  heckenschnitt: [{ id: "shape", options: ["trim", "lower"] }, waste()],
  laub: [{ id: "area", options: ["terrace", "everywhere"] }, waste("pile")],
  blumenbeete: [{ id: "keep", options: ["weeds", "faded", "ask"] }, waste()],
  unkraut: [{ id: "keep", options: ["weeds", "faded", "ask"] }, waste()],
  baumpflege: [{ id: "crown", options: ["dead", "thin", "discuss"] }, waste()],
  gartendesign: [{ id: "plan", options: ["talk", "begin"] }, waste()],
  bewässerung: [{ id: "tap", options: ["outside", "inside", "unsure"] }],
};

export const stopsFor = (service: string): Stop[] => [
  ...(FIRST[service] ?? []),
  TOOLS,
  ACCESS,
  NOTE,
];

/** Antwort „Etwas anderes“: Was gemeint ist, steht in Visit.others. */
export const OTHER = "other";

export type Visit = {
  /** Gewählte Antwort je Station */
  wishes: Partial<Record<StopId, string>>;
  /** Eigene Worte je Station. Sie gelten nur, solange dort OTHER gewählt ist. Bei früher Gespeichertem fehlt das Feld. */
  others?: Partial<Record<StopId, string>>;
  note: string;
  checks: Partial<Record<CheckId, "ok" | "open">>;
  /** Wortlaut der zuletzt geschickten Nachricht: So fällt auf, wenn sich danach etwas geändert hat. */
  sent?: string;
  /** Dasselbe für die offenen Punkte aus der Abnahme */
  sentOpen?: string;
  /** An welchen Helfer beides ging */
  sentTo?: string;
};
export type Visits = Record<string, Visit>;
export const EMPTY_VISIT: Visit = { wishes: {}, note: "", checks: {} };

type Limit = { words: number; chars: number };
export const NOTE_LIMIT: Limit = { words: 40, chars: 300 };
export const OTHER_LIMIT: Limit = { words: 12, chars: 120 };

export const wordCount = (text: string) => text.match(/\S+/g)?.length ?? 0;

const isTexts = (v: unknown) =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  Object.values(v).every((x) => typeof x === "string");

export const isVisits = (value: unknown): value is Visits =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(
    (v) =>
      typeof v === "object" &&
      v !== null &&
      isTexts(v.wishes) &&
      (v.others === undefined || isTexts(v.others)) &&
      isTexts(v.checks) &&
      typeof v.note === "string",
  );

/** Übernimmt jemand anderes den Auftrag, hat diese Person von den Wünschen noch nichts gehört: Dann gilt nichts als geschickt. */
export const sentToHelper = (visit: Visit, helperId: string | null): Visit =>
  visit.sentTo && visit.sentTo !== helperId
    ? { ...visit, sent: undefined, sentOpen: undefined }
    : visit;

/** brief: vorher sagen, worauf es ankommt. check: nachher durchgehen. look: nur umsehen. */
export function visitMode(headline: JobHeadline): "brief" | "check" | "look" {
  if (headline === "check" || headline === "pay") return "check";
  return ["working", "clarify", "done", "cancelled"].includes(headline)
    ? "look"
    : "brief";
}

export type Wish = { id: StopId; option: string | null; text: string | null };

/** Was angegeben ist, in der Reihenfolge des Rundgangs */
export const wishesOf = (service: string, visit: Visit): Wish[] =>
  stopsFor(service).flatMap(({ id, options }): Wish[] => {
    if (id === "note")
      return visit.note.trim() ? [{ id, option: null, text: visit.note.trim() }] : [];
    const option = visit.wishes[id];
    if (option === OTHER) {
      // Eine Zeile, denn der Helfer bekommt je Punkt eine (lib/job-reminders.ts).
      const text = (visit.others?.[id] ?? "").replace(/\s+/g, " ").trim();
      return text ? [{ id, option, text }] : [];
    }
    return option && options.includes(option) ? [{ id, option, text: null }] : [];
  });
export const wishCount = (service: string, visit: Visit) =>
  wishesOf(service, visit).length;

/** Die erste Station, an der zu viel steht. So lange wird nichts geschickt: Gekürzt wird vom Auftraggeber, nicht von der App. */
export const tooLong = (service: string, visit: Visit): StopId | undefined =>
  wishesOf(service, visit).find(
    ({ id, text }) => !!text && wordCount(text) > (id === "note" ? NOTE_LIMIT : OTHER_LIMIT).words,
  )?.id;

type Translate = (key: string, vars?: Record<string, string | number>) => string;

export const wishText = ({ id, option, text }: Wish, t: Translate) => text ?? t(`app.walk.${id}.${option}`);

const list = (head: string, points: string[]) =>
  points.length ? [head, ...points.map((p) => `• ${p}`)].join("\n") : "";

export const briefText = (service: string, visit: Visit, title: string, t: Translate) =>
  list(
    t("app.walk.briefHead", { title }),
    wishesOf(service, visit).map((w) => `${t(`app.walk.${w.id}`)}: ${wishText(w, t)}`),
  );

/** Was bei der Abnahme durchgegangen wird */
export function checksFor(service: string, visit: Visit): CheckId[] {
  const work = (FIRST[service] ?? [])
    .map((s) => s.id)
    // Der Wasseranschluss selbst ist keine Arbeit, die man abnehmen könnte.
    .filter((id) => id !== "tap");
  return [
    ...(work.length ? work : (["work"] as const)),
    "tidy",
    ...(visit.note.trim() ? (["note"] as const) : []),
  ];
}

export const openPoints = (service: string, visit: Visit) =>
  checksFor(service, visit).filter((id) => visit.checks[id] === "open");

export const checkText = (id: CheckId, visit: Visit, t: Translate) =>
  id === "note" ? visit.note.trim() : t(`app.walkCheck.${id}`);

/** Was noch zu tun ist, mit dem, was dazu vereinbart war */
export function openText(id: CheckId, service: string, visit: Visit, t: Translate) {
  if (id === "note") return visit.note.trim();
  const wish = wishesOf(service, visit).find((w) => w.id === id);
  return `${t(`app.walkOpen.${id}`)}${wish ? `: ${wishText(wish, t)}` : ""}`;
}

export const openPointsText = (service: string, visit: Visit, title: string, t: Translate) =>
  list(
    t("app.walk.openHead", { title }),
    openPoints(service, visit).map((id) => openText(id, service, visit, t)),
  );

type Job = { id: string; service_type: string; created_at: string };

/** Angaben vom letzten Auftrag derselben Leistung. Haken und Versand gehören zum alten Auftrag und bleiben dort. */
export function lastWishes(visits: Visits, job: Job, jobs: Job[]): Visit | null {
  const before = jobs
    .filter(
      (j) =>
        j.id !== job.id &&
        j.service_type === job.service_type &&
        !!visits[j.id] &&
        wishCount(j.service_type, visits[j.id]) > 0,
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .at(0);
  if (!before) return null;
  const { wishes, others, note } = visits[before.id];
  return { ...EMPTY_VISIT, wishes, others, note };
}

/**
 * Welches Bild des Gartens zu sehen ist (lib/garden-scenes.ts). null ist der Garten, wie er an diesem Standpunkt vor der Arbeit aussieht.
 */
export type Look =
  | null
  | "short"
  | "medium"
  | "long"
  | "done"
  | "lower"
  | "wild"
  | "helper"
  | "wildHelper";
export type Shown = { look: Look; preview: boolean };

const LAWN = ["short", "medium", "long"] as const;

/** So sieht das Objekt aus, wenn die Arbeit getan ist. */
function doneLook(object: CheckId, wish?: string): Look {
  if (object === "height") return LAWN.find((l) => l === wish) ?? "short";
  if (object === "shape") return wish === "lower" ? "lower" : "done";
  return object === "area" || object === "keep" ? "done" : null;
}

/** Was im Garten zu sehen ist: vor dem Termin nichts, außer als Vorschau an der Station; nachher, was bestätigt ist. */
export function shownWork(
  service: string,
  visit: Visit,
  headline: JobHeadline,
  at: CheckId | null,
): Shown {
  const object = checksFor(service, EMPTY_VISIT)[0];
  const wish = object === "work" ? undefined : visit.wishes[object as StopId];
  const wild = object === "plan";
  // Wie weit die Arbeit ist, weiß die App nicht. Darum steht der Helfer da, und am Garten ändert sich noch nichts.
  if (headline === "working") return { look: wild ? "wildHelper" : "helper", preview: false };
  const finished =
    ["pay", "done", "clarify"].includes(headline) ||
    (headline === "check" && visit.checks[object] === "ok");
  const done = doneLook(object, wish);
  if (finished) return { look: done, preview: false };
  // Was die Antwort im Garten nicht verändert, bekommt auch keine Vorschau.
  const preview =
    headline !== "check" && at === object && !!done && !!wish && wish !== "ask" && wish !== OTHER;
  return { look: preview ? done : wild ? "wild" : null, preview };
}
