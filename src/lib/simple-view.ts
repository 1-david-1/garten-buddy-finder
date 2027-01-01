/**
 * Logik der einfachen Ansicht (/einfach) - ohne React, daher testbar.
 *
 * Die einfache Ansicht dreht die App um: nicht nach Bereichen (Aufträge, Gebote, Nachrichten) sortiert, sondern nach
 * Menschen. Hier wird aus den vorhandenen Daten je Helfer EIN Eintrag gebaut, mit einem kurzen Satz, was gerade ansteht.
 */
import { BERLIN_TIME_ZONE } from "@/lib/berlin-time";
import { relativeDay } from "@/lib/customer-dashboard-data";
import { serviceParts } from "@/lib/dashboard-format";
import { isPaymentReleasable } from "@/lib/partners";
import type { TrustLevel } from "@/lib/trust";

export interface SimpleGig {
  id: string;
  title: string;
  status: string;
  scheduled_at: string | null;
  assigned_helper_id: string | null;
  budget_cents: number;
  payment_state?: string | null;
  helper_name?: string | null;
  reviews?: { direction: string }[] | null;
  /** Hat der Auftraggeber selbst abgesagt? */
  cancelled_by_me?: boolean;
  cancelled_at?: string | null;
  /** Zuletzt abgesprungener Helfer, auch wenn es sein Konto nicht mehr gibt */
  helper_left_at?: string | null;
  updated_at?: string | null;
}

export interface SimpleBid {
  id: string;
  gigId?: string;
  gigTitle: string;
  helperId: string;
  helperName: string;
  /** Vertrauens-Schild (lib/trust.ts) */
  trustLevel?: TrustLevel | null;
  priceCents: number;
  message: string | null;
  /** true: Ein Gegenangebot des Auftraggebers liegt beim Helfer - es ist nichts zu tun. */
  waiting: boolean;
  /** Jugendlicher, für den der persönliche Abgleich noch fehlt: Annehmen würde scheitern. */
  needsCheck?: boolean;
}

export interface SimpleConversation {
  id: string;
  otherUser: { id: string; displayName: string };
  unreadCount: number;
}

/**
 * Was bei einem Auftrag als Nächstes dran ist:
 * date = Termin fehlt, waiting = Helfer muss zusagen, unanswered = bis zum Termin kam keine Zusage, planned = Termin steht,
 * finish = Termin ist vorbei oder läuft, pay = nur noch Bezahlung bestätigen, review = bewerten, done = nichts mehr.
 */
export type SimpleStep =
  | "date"
  | "waiting"
  | "unanswered"
  | "planned"
  | "finish"
  | "pay"
  | "review"
  | "done";

export function simpleStep(
  g: SimpleGig,
  now: Date = new Date(),
): SimpleStep | null {
  switch (g.status) {
    case "pending_helper":
      if (!g.scheduled_at) return "date";
      // Nach dem Termin kann der Helfer nicht mehr zusagen.
      return new Date(g.scheduled_at).getTime() <= now.getTime()
        ? "unanswered"
        : "waiting";
    case "assigned":
      if (!g.scheduled_at) return "date";
      return new Date(g.scheduled_at).getTime() <= now.getTime()
        ? "finish"
        : "planned";
    case "in_progress":
      return "finish";
    case "completed": {
      if (isPaymentReleasable(g.payment_state)) return "pay";
      // Ohne geladene Bewertungen (Feld fehlt) wird nicht zum Bewerten aufgefordert.
      const open =
        Array.isArray(g.reviews) &&
        !g.reviews.some((r) => r.direction === "customer_to_helper");
      return open ? "review" : "done";
    }
    default:
      return null;
  }
}

const STEP_ORDER: SimpleStep[] = [
  "pay",
  "finish",
  "unanswered",
  "date",
  "planned",
  "waiting",
  "review",
  "done",
];

/** Die vier Schritte, die der Auftraggeber sieht. */
export const PROGRESS_STEPS = ["Angefragt", "Zugesagt", "Besuch", "Bezahlt"];

/** Wie viele dieser Schritte sind erledigt? */
export function simpleProgress(step: SimpleStep, status: string): number {
  if (step === "waiting" || step === "unanswered") return 1;
  if (step === "date") return status === "pending_helper" ? 1 : 2;
  if (step === "planned" || step === "finish") return 2;
  return step === "pay" ? 3 : 4;
}

type StepGig<T> = { gig: T; step: SimpleStep };

/** Aufträge mit Helfer: was zu tun ist zuerst, dann der früheste Termin. Stornierte fehlen. */
export function allJobs<T extends SimpleGig>(
  gigs: T[],
  now: Date = new Date(),
): { current: StepGig<T>[]; past: StepGig<T>[] } {
  const all = gigs
    .filter((g) => g.assigned_helper_id)
    .flatMap((gig) => {
      const step = simpleStep(gig, now);
      return step ? [{ gig, step }] : [];
    });
  const time = (g: SimpleGig) => g.scheduled_at ?? "9999";
  const isPast = (s: SimpleStep) => s === "review" || s === "done";
  return {
    current: all
      .filter((x) => !isPast(x.step))
      .sort(
        (a, b) =>
          STEP_ORDER.indexOf(a.step) - STEP_ORDER.indexOf(b.step) ||
          (time(a.gig) < time(b.gig) ? -1 : 1),
      ),
    past: all
      .filter((x) => isPast(x.step))
      .sort((a, b) => (time(a.gig) > time(b.gig) ? -1 : 1)),
  };
}

export function gigsWithHelper<T extends SimpleGig>(
  gigs: T[],
  helperId: string,
  now: Date = new Date(),
) {
  return allJobs(
    gigs.filter((g) => g.assigned_helper_id === helperId),
    now,
  );
}

/** Ausgeschriebene Arbeiten, für die noch niemand ausgewählt ist. */
export function openJobs<T extends SimpleGig>(gigs: T[]): T[] {
  return gigs.filter((g) => g.status === "open" || g.status === "negotiating");
}

/** So lange bleibt ein geplatzter Termin stehen, auch wenn er schon vorbei ist. */
const MISSED_DAYS = 14;

/**
 * Termine, die ohne Zutun des Auftraggebers ausfallen: Der Helfer hat abgelehnt oder abgesagt, die Eltern haben nicht
 * zugestimmt oder das Konto gibt es nicht mehr. Ohne diese Liste verschwänden sie einfach, und jemand wartet umsonst.
 */
export function missedJobs<T extends SimpleGig>(
  gigs: T[],
  seen: readonly string[] = [],
  now: Date = new Date(),
): T[] {
  return gigs.filter((g) => {
    if (g.status !== "cancelled" || g.cancelled_by_me || seen.includes(g.id))
      return false;
    if (g.scheduled_at && new Date(g.scheduled_at) > now) return true;
    return isRecent(g.cancelled_at ?? g.updated_at, now);
  });
}

/** Wer sich von einem offenen Auftrag zurückgezogen hat. Ein neues Angebot derselben Person hebt das auf. */
export function droppedOut<
  T extends {
    id: string;
    helper_id: string;
    status: string;
    created_at: string;
    updated_at: string;
  },
>(bids: T[], seen: readonly string[] = [], now: Date = new Date()): T[] {
  return bids.filter(
    (b) =>
      b.status === "withdrawn" &&
      isRecent(b.updated_at, now) &&
      !seen.includes(b.id) &&
      !bids.some(
        (o) =>
          o.helper_id === b.helper_id &&
          new Date(o.created_at) > new Date(b.created_at),
      ),
  );
}

/**
 * Der Helfer ist abgesprungen, und sein Gebot gibt es nicht mehr (Konto gelöscht). Steht das Gebot noch da, meldet
 * droppedOut() dieselbe Absage schon, mit Namen. Gibt die Kennung zurück, unter der sie als gelesen gilt.
 */
export function leftWithoutTrace(
  gig: SimpleGig,
  bids: { status: string; updated_at: string }[],
  seen: readonly string[] = [],
  now: Date = new Date(),
): string | null {
  const left = gig.helper_left_at;
  if (!left || !isRecent(left, now)) return null;
  const id = `${gig.id}:${left}`;
  const explained = bids.some(
    (b) =>
      b.status === "withdrawn" &&
      Math.abs(new Date(b.updated_at).getTime() - new Date(left).getTime()) <
        60_000,
  );
  return explained || seen.includes(id) ? null : id;
}

/**
 * Alle Kennungen, unter denen eine Absage als gelesen gilt. Löscht der Helfer später sein Konto, verschwindet sein Gebot,
 * und leftWithoutTrace() würde dieselbe Absage sonst noch einmal melden, nur ohne Namen.
 */
export function seenIds(id: string, missed: Missed[]): string[] {
  const m = missed.find((x) => x.id === id);
  const trace =
    m?.stillPosted && m.gig.helper_left_at
      ? `${m.gig.id}:${m.gig.helper_left_at}`
      : null;
  // Steht die namenlose Meldung gerade selbst da, hat sie noch niemand gelesen.
  return trace && !missed.some((x) => x.id === trace) ? [id, trace] : [id];
}

/** Abgesagt, als der Termin schon lief: „findet nicht statt“ wäre dann falsch. */
export const brokenOff = (g: SimpleGig): boolean =>
  !!g.scheduled_at &&
  !!g.cancelled_at &&
  new Date(g.cancelled_at) >= new Date(g.scheduled_at);

const isRecent = (
  since: string | null | undefined,
  now: Date = new Date(),
): boolean =>
  !!since &&
  now.getTime() - new Date(since).getTime() < MISSED_DAYS * 86_400_000;

/** Eine Absage, die jemand noch lesen soll */
export interface Missed<T extends SimpleGig = SimpleGig> {
  /** Merkt sich, was schon gelesen ist */
  id: string;
  gig: T;
  helperName: string | null;
  /** Der Auftrag ist weiter ausgeschrieben, nur dieser Helfer macht ihn nicht. */
  stillPosted: boolean;
}

/** Alle Seiten der einfachen Ansicht neben der Startseite */
export const SIMPLE_PAGES = [
  "buchen",
  "ausschreiben",
  "termine",
  "helfer",
  "ausweis",
  "daten",
  "hilfe",
  // Helfer
  "anfragen",
  "arbeit",
  "nachrichten",
  // Eltern
  "zustimmen",
  "kind",
] as const;

/** Wohin ein Knopf in der einfachen Ansicht führt (steht so in der Adresszeile). */
export interface SimpleTarget {
  seite?: (typeof SIMPLE_PAGES)[number];
  helfer?: string;
  teil?: "nachrichten";
  /** Helfer: der Auftraggeber, um den es geht */
  person?: string;
  /** Eltern: die Anfrage aus der E-Mail */
  anfrage?: string;
  /** Eltern: Link „Melden“ aus der E-Mail */
  melden?: true;
}

export interface SimpleTodo {
  key: string;
  text: string;
  target: SimpleTarget;
}

/** Alles, was auf eine Antwort des Auftraggebers wartet. */
export function buildTodos(
  gigs: SimpleGig[],
  bids: SimpleBid[],
  conversations: SimpleConversation[],
  now: Date = new Date(),
  proposals: { id: string; gigId: string; mine: boolean }[] = [],
  missed: Missed[] = [],
): SimpleTodo[] {
  const moves = proposals.flatMap((p) => {
    const gig = gigs.find((g) => g.id === p.gigId);
    return gig && !p.mine
      ? [
          {
            key: p.id,
            text: `${gig.helper_name?.trim() || "Dein Helfer"} schlägt einen neuen Termin vor`,
            target: { seite: "termine" as const },
          },
        ]
      : [];
  });
  const jobs = allJobs(gigs, now).current.flatMap(({ gig, step }) => {
    const name = gig.helper_name?.trim() || "den Helfer";
    const text =
      step === "pay"
        ? `Bezahlung an ${name} bestätigen`
        : step === "finish"
          ? `Ist die Arbeit mit ${name} fertig?`
          : step === "unanswered"
            ? `${gig.helper_name?.trim() || "Dein Helfer"} hat nicht zugesagt`
            : step === "date"
              ? `Termin mit ${name} auswählen`
              : null;
    return text
      ? [{ key: gig.id, text, target: { seite: "termine" as const } }]
      : [];
  });
  const offers = bids
    .filter((b) => !b.waiting)
    .map((b) => ({
      key: b.id,
      text: `${b.helperName} hat dir ein Angebot gemacht`,
      target: { seite: "termine" as const },
    }));
  const messages = conversations
    .filter((c) => c.unreadCount > 0)
    .map((c) => ({
      key: c.id,
      text: `${c.otherUser.displayName} hat dir geschrieben`,
      target: {
        seite: "helfer" as const,
        helfer: c.otherUser.id,
        teil: "nachrichten" as const,
      },
    }));
  const cancelled = missed.map((m) => ({
    key: `${m.id}-cancelled`,
    text: m.stillPosted
      ? `${m.helperName?.trim() || "Ein Helfer"} macht die Arbeit doch nicht`
      : `Termin mit ${m.helperName?.trim() || "dem Helfer"} ${brokenOff(m.gig) ? "wurde abgebrochen" : "findet nicht statt"}`,
    target: { seite: "termine" as const },
  }));
  return [...cancelled, ...moves, ...jobs, ...offers, ...messages];
}

/** Überschrift für eine ausgeschriebene Arbeit - der Auftraggeber muss sich keine ausdenken. */
export function postTitle(
  work: string,
  district: string,
  iso: string | null,
): string {
  const day = iso
    ? ` am ${new Date(iso).toLocaleDateString("de-DE", { timeZone: BERLIN_TIME_ZONE, day: "numeric", month: "long" })}`
    : "";
  return `${work} in ${district}${day}`.slice(0, 100);
}

/** Auswahl auf der Seite „Buchen“. Leer heißt: alle. */
export interface HelperFilter {
  work: string;
  city: string;
}

/**
 * Helfer für eine Arbeit an einem Ort. Wer nichts Bestimmtes anbietet, lässt sich nach allem fragen und steht deshalb hinter
 * denen, die genau diese Arbeit anbieten.
 */
export function filterHelpers<
  T extends { serviceTypes: string[]; city: string | null },
>(helpers: T[], { work, city }: HelperFilter): T[] {
  const offers = (h: T) => h.serviceTypes.includes(work);
  return helpers
    .filter((h) => !city || h.city?.trim() === city)
    .filter((h) => !work || offers(h) || h.serviceTypes.length === 0)
    .sort((a, b) => (work ? Number(offers(b)) - Number(offers(a)) : 0));
}

export interface SimpleHelperEntry {
  id: string;
  name: string;
  /** Ein kurzer Satz für die Liste, z. B. "Kommt morgen um 10:00 Uhr" */
  hint: string;
  /** Wartet hier etwas auf den Auftraggeber? */
  needsYou: boolean;
  /** Es gab nur abgesagte Termine: Er steht hier, damit man ihn melden kann, gilt aber nicht als bekannt. */
  onlyCancelled?: true;
}

const longDay = (iso: string, locale: string) =>
  new Date(iso).toLocaleDateString(locale, {
    timeZone: BERLIN_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  });
const clock = (iso: string, locale: string) =>
  new Date(iso).toLocaleTimeString(locale, {
    timeZone: BERLIN_TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
  });

/** "heute um 10:00 Uhr", "morgen um 9:00 Uhr" oder "am Dienstag, 29. Dezember um 10:00 Uhr" */
export function whenInWords(
  iso: string,
  now: Date = new Date(),
  locale: string = "de-DE",
): string {
  const rel = relativeDay(iso, now);
  if (locale !== "de-DE") {
    const day =
      rel === "Heute"
        ? "today"
        : rel === "Morgen"
          ? "tomorrow"
          : `on ${longDay(iso, locale)}`;
    return `${day} at ${clock(iso, locale)}`;
  }
  const day =
    rel === "Heute" || rel === "Morgen"
      ? rel.toLowerCase()
      : `am ${longDay(iso, locale)}`;
  return `${day} um ${clock(iso, locale)} Uhr`;
}

/** Technische Titel aus der Direktbuchung in normale Worte: "Buchungsanfrage: rasenmähen" -> "Rasenmähen" */
export function plainTitle(title: string): string {
  const request = title.match(/^Buchungsanfrage:\s*(.+)$/);
  if (request) return serviceParts(request[1]).name;
  return title.replace(/^Buchung:\s*/, "");
}

/** Alle Helfer, mit denen es schon Aufträge, Angebote oder Nachrichten gibt - was auf dich wartet, steht oben. */
export function buildMyHelpers(
  gigs: SimpleGig[],
  bids: SimpleBid[],
  conversations: SimpleConversation[],
  now: Date = new Date(),
): SimpleHelperEntry[] {
  const names = new Map<string, string>();
  const remember = (id: string, name: string | null | undefined) => {
    if (!names.get(id)) names.set(id, name?.trim() || "");
  };
  for (const g of gigs)
    if (g.assigned_helper_id && (simpleStep(g, now) || g.status === "cancelled"))
      remember(g.assigned_helper_id, g.helper_name);
  for (const b of bids) remember(b.helperId, b.helperName);
  for (const c of conversations)
    remember(c.otherUser.id, c.otherUser.displayName);

  const entries = [...names].map(([id, name]) => {
    const { current, past } = gigsWithHelper(gigs, id, now);
    const next = current[0];
    const offer = bids.find((b) => b.helperId === id && !b.waiting);
    const unread = conversations.some(
      (c) => c.otherUser.id === id && c.unreadCount > 0,
    );

    const onlyCancelled =
      !next &&
      past.length === 0 &&
      !bids.some((b) => b.helperId === id) &&
      !conversations.some((c) => c.otherUser.id === id);

    let hint =
      past.length > 0 ? "Hat dir schon geholfen" : "Ihr habt euch geschrieben";
    let needsYou = true;
    // Rang: was wartet, zuerst; dann der Termin; dann der Rest.
    let rank = 0;
    if (next?.step === "pay") hint = "Bitte Bezahlung bestätigen";
    else if (next?.step === "finish") hint = "Ist die Arbeit fertig?";
    else if (offer) hint = "Hat dir ein Angebot gemacht";
    else if (unread) hint = "Hat dir geschrieben";
    else if (next?.step === "unanswered") hint = "Hat nicht zugesagt";
    else if (next?.step === "date") hint = "Termin fehlt noch";
    else {
      needsYou = false;
      rank = 2;
      if (next?.step === "planned") {
        hint = `Kommt ${whenInWords(next.gig.scheduled_at!, now)}`;
        rank = 1;
      } else if (next?.step === "waiting") {
        hint = "Muss noch zusagen";
        rank = 1;
      } else if (bids.some((b) => b.helperId === id))
        hint = "Überlegt sich deinen Preis";
      else if (onlyCancelled) {
        hint = "Termin abgesagt";
        rank = 3;
      }
    }
    return {
      entry: { id, name: name || "Helfer", hint, needsYou, ...(onlyCancelled ? { onlyCancelled } : {}) },
      rank,
      time: next?.gig.scheduled_at ?? "9999",
    };
  });

  return entries
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        (a.time === b.time
          ? a.entry.name.localeCompare(b.entry.name, "de")
          : a.time < b.time
            ? -1
            : 1),
    )
    .map((x) => x.entry);
}
