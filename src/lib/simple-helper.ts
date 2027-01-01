/** Logik der einfachen Ansicht für Helfer, ohne React und daher testbar. */
import { isPaymentReleasable } from "@/lib/partners";
import type { SimpleConversation, SimpleTarget, SimpleTodo } from "@/lib/simple-view";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

export interface HelperJob {
  id: string;
  title: string;
  status: string;
  scheduledAt: string | null;
  customerId: string;
  customerName: string;
  paymentState: string | null;
  cancelledAt: string | null;
  cancelledByMe: boolean;
}

/**
 * Was bei einem Auftrag als Nächstes dran ist:
 * answer = zusagen oder ablehnen, late = der gewünschte Tag ist vorbei, planned = Termin steht, over = Termin läuft oder ist
 * vorbei, payment = fertig, aber noch nicht als bezahlt bestätigt, done = nichts mehr.
 */
export type HelperStep = "answer" | "late" | "planned" | "over" | "payment" | "done";

export function helperStep(job: HelperJob, now: Date = new Date()): HelperStep | null {
  const passed = !!job.scheduledAt && new Date(job.scheduledAt) <= now;
  switch (job.status) {
    case "pending_helper":
      // Nach dem Termin nimmt die Datenbank keine Zusage mehr an.
      return passed ? "late" : "answer";
    case "assigned":
      return passed ? "over" : "planned";
    case "in_progress":
      return "over";
    case "completed":
      return isPaymentReleasable(job.paymentState) ? "payment" : "done";
    default:
      return null;
  }
}

type Stepped<T> = { job: T; step: HelperStep };

/** Anfragen, laufende Termine und Erledigtes. Der früheste Termin steht oben, bei Erledigtem der letzte. */
export function helperJobs<T extends HelperJob>(
  jobs: T[],
  now: Date = new Date(),
): { requests: Stepped<T>[]; current: Stepped<T>[]; past: Stepped<T>[] } {
  const all = jobs
    .flatMap((job) => {
      const step = helperStep(job, now);
      return step ? [{ job, step }] : [];
    })
    .sort((a, b) => ((a.job.scheduledAt ?? "9999") < (b.job.scheduledAt ?? "9999") ? -1 : 1));
  const of = (...steps: HelperStep[]) => all.filter((x) => steps.includes(x.step));
  return {
    requests: [...of("answer"), ...of("late")],
    current: [...of("over"), ...of("planned")],
    past: of("payment", "done").reverse(),
  };
}

const CANCELLED_DAYS = 14;

/** Termine, die jemand anders abgesagt hat. Ohne diese Liste verschwänden sie, und der Helfer stünde vor der Tür. */
export function cancelledJobs<T extends HelperJob>(
  jobs: T[],
  seen: readonly string[] = [],
  now: Date = new Date(),
): T[] {
  return jobs.filter(
    (j) =>
      j.status === "cancelled" &&
      !!j.cancelledAt &&
      !j.cancelledByMe &&
      !seen.includes(j.id) &&
      ((!!j.scheduledAt && new Date(j.scheduledAt) > now) ||
        now.getTime() - new Date(j.cancelledAt).getTime() < CANCELLED_DAYS * 86_400_000),
  );
}

export interface HelperOffer {
  id: string;
  gigId: string;
  customerName: string;
  state: string;
  gigStatus: string;
}

/** Eigene Preisvorschläge, über die noch nicht entschieden ist. Wo der Helfer dran ist, steht oben. */
export function openOffers<T extends HelperOffer>(offers: T[]): T[] {
  return offers
    .filter(
      (o) =>
        ["countered", "pending", "awaiting_guardian"].includes(o.state) &&
        ["open", "negotiating"].includes(o.gigStatus),
    )
    .sort((a, b) => Number(b.state === "countered") - Number(a.state === "countered"));
}

/** Alles, was auf eine Antwort des Helfers wartet. */
export function buildHelperTodos(
  {
    jobs,
    offers,
    conversations,
    proposals = [],
    cancelled = [],
  }: {
    jobs: HelperJob[];
    offers: HelperOffer[];
    conversations: SimpleConversation[];
    proposals?: { id: string; gigId: string; mine: boolean }[];
    cancelled?: HelperJob[];
  },
  t: Translate,
  now: Date = new Date(),
): SimpleTodo[] {
  const { requests, current } = helperJobs(jobs, now);
  const todo = (key: string, text: string, name: string, target: SimpleTarget) => ({
    key,
    text: t(text, { name }),
    target,
  });
  return [
    ...cancelled.map((j) =>
      todo(`${j.id}-cancelled`, "app.simpleHelper.todoCancelled", j.customerName, { seite: "termine" }),
    ),
    ...requests.map(({ job }) =>
      todo(job.id, "app.simpleHelper.todoRequest", job.customerName, { seite: "anfragen" }),
    ),
    // Bei einer offenen Anfrage steht der neue Termin schon mit auf ihrer Karte.
    ...proposals.flatMap((p) => {
      const found = !p.mine && current.find(({ job }) => job.id === p.gigId);
      return found
        ? [todo(p.id, "app.simpleHelper.todoMove", found.job.customerName, { seite: "termine" })]
        : [];
    }),
    ...openOffers(offers)
      .filter((o) => o.state === "countered")
      .map((o) => todo(o.id, "app.simpleHelper.todoPrice", o.customerName, { seite: "anfragen" })),
    ...conversations
      .filter((c) => c.unreadCount > 0)
      .map((c) =>
        todo(c.id, "app.simpleHelper.todoMessage", c.otherUser.displayName, {
          seite: "nachrichten",
          person: c.otherUser.id,
          teil: "nachrichten",
        }),
      ),
  ];
}

export interface SimpleCustomer {
  id: string;
  name: string;
  unread: boolean;
}

/** Alle Auftraggeber mit Terminen oder Nachrichten. Wer geschrieben hat, steht oben, dann wer einen Termin hat. */
export function buildCustomers(
  jobs: HelperJob[],
  conversations: SimpleConversation[],
  now: Date = new Date(),
): SimpleCustomer[] {
  const people = new Map<string, SimpleCustomer & { active: boolean }>();
  const { requests, current } = helperJobs(jobs, now);
  const active = new Set([...requests, ...current].map(({ job }) => job.customerId));
  for (const c of conversations) {
    const { id, displayName } = c.otherUser;
    const known = people.get(id);
    people.set(id, {
      id,
      name: displayName,
      unread: c.unreadCount > 0 || !!known?.unread,
      active: active.has(id),
    });
  }
  for (const j of jobs)
    if (!people.has(j.customerId))
      people.set(j.customerId, {
        id: j.customerId,
        name: j.customerName,
        unread: false,
        active: active.has(j.customerId),
      });
  return [...people.values()]
    .sort(
      (a, b) =>
        Number(b.unread) - Number(a.unread) ||
        Number(b.active) - Number(a.active) ||
        a.name.localeCompare(b.name, "de"),
    )
    .map(({ id, name, unread }) => ({ id, name, unread }));
}

export interface WorkFilter {
  work: string;
  district: string;
}

/** Ausgeschriebene Arbeit, für die sich der Helfer noch melden kann: kein vergangener Tag, noch kein eigener Preis. */
export function findWork<
  T extends { id: string; service_type: string; district: string | null; scheduled_at: string | null },
>(gigs: T[], offers: HelperOffer[], { work, district }: WorkFilter, now: Date = new Date()): T[] {
  const asked = new Set(openOffers(offers).map((o) => o.gigId));
  return gigs.filter(
    (g) =>
      !asked.has(g.id) &&
      (!g.scheduled_at || new Date(g.scheduled_at) > now) &&
      (!work || g.service_type === work) &&
      (!district || g.district === district),
  );
}

/** Eigene Zeiten, die schon belegt sind. Der Termin, der verschoben werden soll, zählt nicht dazu. */
export function ownBusyTimes(
  jobs: { id: string; status: string; scheduledAt: string | null; durationMinutes: number | null }[],
  except: string,
): { start: string; end: string }[] {
  return jobs.flatMap((j) =>
    j.scheduledAt &&
    j.id !== except &&
    ["pending_helper", "assigned", "in_progress"].includes(j.status)
      ? [
          {
            start: j.scheduledAt,
            end: new Date(
              new Date(j.scheduledAt).getTime() + (j.durationMinutes ?? 60) * 60_000,
            ).toISOString(),
          },
        ]
      : [],
  );
}

/** Statt der Zusage wurden zuerst die Eltern gefragt (verification.server.ts: ensureJobApproval). */
export const askedParents = (error: unknown): boolean =>
  error instanceof Error &&
  /^(Wir haben deine Eltern per E-Mail|Deine Eltern wurden schon gefragt)/.test(error.message);
