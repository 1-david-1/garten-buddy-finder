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
}

export interface SimpleConversation {
  id: string;
  otherUser: { id: string; displayName: string };
  unreadCount: number;
}

/**
 * Was bei einem Auftrag als Nächstes dran ist:
 * date = Termin fehlt, waiting = Helfer muss zusagen, planned = Termin steht,
 * finish = Termin ist vorbei oder läuft, pay = nur noch Bezahlung bestätigen, review = bewerten, done = nichts mehr.
 */
export type SimpleStep =
  "date" | "waiting" | "planned" | "finish" | "pay" | "review" | "done";

export function simpleStep(
  g: SimpleGig,
  now: Date = new Date(),
): SimpleStep | null {
  switch (g.status) {
    case "pending_helper":
      return g.scheduled_at ? "waiting" : "date";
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
  if (step === "waiting") return 1;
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

/** Wohin ein Knopf in der einfachen Ansicht führt (steht so in der Adresszeile). */
export interface SimpleTarget {
  seite?: "buchen" | "ausschreiben" | "termine" | "helfer";
  helfer?: string;
  teil?: "nachrichten";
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
  return [...moves, ...jobs, ...offers, ...messages];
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

export interface SimpleHelperEntry {
  id: string;
  name: string;
  /** Ein kurzer Satz für die Liste, z. B. "Kommt morgen um 10:00 Uhr" */
  hint: string;
  /** Wartet hier etwas auf den Auftraggeber? */
  needsYou: boolean;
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
    if (g.assigned_helper_id && simpleStep(g, now))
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

    let hint =
      past.length > 0 ? "Hat dir schon geholfen" : "Ihr habt euch geschrieben";
    let needsYou = true;
    // Rang: was wartet, zuerst; dann der Termin; dann der Rest.
    let rank = 0;
    if (next?.step === "pay") hint = "Bitte Bezahlung bestätigen";
    else if (next?.step === "finish") hint = "Ist die Arbeit fertig?";
    else if (offer) hint = "Hat dir ein Angebot gemacht";
    else if (unread) hint = "Hat dir geschrieben";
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
    }
    return {
      entry: { id, name: name || "Helfer", hint, needsYou },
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
