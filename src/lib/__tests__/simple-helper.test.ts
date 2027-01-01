import { describe, expect, it } from "vitest";
import {
  askedParents,
  buildCustomers,
  buildHelperTodos,
  cancelledJobs,
  findWork,
  helperJobs,
  helperStep,
  openOffers,
  ownBusyTimes,
  type HelperJob,
  type HelperOffer,
} from "../simple-helper";
import type { SimpleConversation } from "../simple-view";

const NOW = new Date("2027-01-10T12:00:00Z");
const SOON = "2027-01-12T09:00:00Z";
const BEFORE = "2027-01-08T09:00:00Z";
const job = (over: Partial<HelperJob> = {}): HelperJob => ({
  id: "j",
  title: "Rasenmähen",
  status: "assigned",
  scheduledAt: SOON,
  customerId: "k",
  customerName: "Inge",
  paymentState: null,
  cancelledAt: null,
  cancelledByMe: false,
  ...over,
});
const offer = (over: Partial<HelperOffer> = {}): HelperOffer => ({
  id: "o",
  gigId: "g",
  customerName: "Inge",
  state: "pending",
  gigStatus: "negotiating",
  ...over,
});
const chat = (id: string, name: string, unreadCount = 0) =>
  ({ id: `c-${id}`, otherUser: { id, displayName: name }, unreadCount }) as SimpleConversation;
const t = (key: string, vars?: Record<string, string | number>) => `${key.split(".").pop()}:${vars?.name}`;

describe("einfache Ansicht für Helfer", () => {
  it("weiß, was bei einem Auftrag als Nächstes dran ist", () => {
    const step = (over: Partial<HelperJob>) => helperStep(job(over), NOW);
    expect(step({ status: "pending_helper" })).toBe("answer");
    expect(step({ status: "pending_helper", scheduledAt: null })).toBe("answer");
    expect(step({ status: "pending_helper", scheduledAt: BEFORE })).toBe("late");
    expect(step({})).toBe("planned");
    expect(step({ scheduledAt: BEFORE })).toBe("over");
    expect(step({ status: "in_progress" })).toBe("over");
    expect(step({ status: "completed", paymentState: "held" })).toBe("payment");
    expect(step({ status: "completed", paymentState: "paid_out" })).toBe("done");
    expect(step({ status: "cancelled" })).toBeNull();
  });

  it("trennt Anfragen, Termine und Erledigtes", () => {
    const all = helperJobs(
      [
        job({ id: "später", scheduledAt: "2027-01-20T09:00:00Z" }),
        job({ id: "bald" }),
        job({ id: "frage", status: "pending_helper" }),
        job({ id: "alt", status: "completed", scheduledAt: "2026-12-01T09:00:00Z" }),
        job({ id: "neu", status: "completed", scheduledAt: BEFORE }),
        job({ id: "weg", status: "cancelled" }),
      ],
      NOW,
    );
    const ids = (list: { job: HelperJob }[]) => list.map((x) => x.job.id);
    expect(ids(all.requests)).toEqual(["frage"]);
    expect(ids(all.current)).toEqual(["bald", "später"]);
    expect(ids(all.past)).toEqual(["neu", "alt"]);
  });

  it("zeigt Absagen anderer, bis sie gelesen sind", () => {
    const off = (over: Partial<HelperJob>) => job({ status: "cancelled", cancelledAt: "2027-01-09T08:00:00Z", ...over });
    const ids = (jobs: HelperJob[], seen: string[] = []) => cancelledJobs(jobs, seen, NOW).map((j) => j.id);
    expect(ids([off({ id: "a" }), off({ id: "ich", cancelledByMe: true }), job({ id: "läuft" })])).toEqual(["a"]);
    expect(ids([off({ id: "a" })], ["a"])).toEqual([]);
    // Abgelehnte Anfrage: kein Zeitpunkt
    expect(ids([off({ cancelledAt: null })])).toEqual([]);
    expect(ids([off({ scheduledAt: BEFORE, cancelledAt: "2026-12-01T08:00:00Z" })])).toEqual([]);
  });

  it("nennt alles, was auf eine Antwort wartet", () => {
    const todos = buildHelperTodos(
      {
        jobs: [job({ id: "frage", status: "pending_helper" }), job({ id: "termin", customerName: "Karl" })],
        offers: [offer({ state: "countered", customerName: "Rosa" }), offer({ id: "o2" })],
        conversations: [chat("k", "Inge", 2), chat("l", "Leo")],
        proposals: [
          { id: "p1", gigId: "termin", mine: false },
          { id: "p2", gigId: "termin", mine: true },
          { id: "p3", gigId: "frage", mine: false },
        ],
      },
      t,
      NOW,
    );
    expect(todos.map((x) => x.text)).toEqual(["todoRequest:Inge", "todoMove:Karl", "todoPrice:Rosa", "todoMessage:Inge"]);
    expect(todos.at(-1)?.target).toEqual({ seite: "nachrichten", person: "k", teil: "nachrichten" });
  });

  it("zeigt nur eigene Preise, über die noch nicht entschieden ist", () => {
    const list = [
      offer({ id: "wartet" }),
      offer({ id: "antwort", state: "countered" }),
      offer({ id: "nein", state: "declined" }),
      offer({ id: "vergeben", gigStatus: "assigned" }),
    ];
    expect(openOffers(list).map((o) => o.id)).toEqual(["antwort", "wartet"]);
  });

  it("listet jede Person einmal, Ungelesenes zuerst", () => {
    const people = buildCustomers(
      [job(), job({ id: "j2" }), job({ id: "j3", customerId: "m", customerName: "Mara", status: "completed" })],
      [chat("l", "Leo", 1), chat("k", "Inge")],
      NOW,
    );
    expect(people.map((p) => [p.name, p.unread])).toEqual([["Leo", true], ["Inge", false], ["Mara", false]]);
  });

  it("findet passende Arbeit ohne Vergangenes und schon Beantwortetes", () => {
    const gig = (id: string, over = {}) => ({ id, service_type: "rasenmähen", district: "Wiehre", scheduled_at: SOON as string | null, ...over });
    const gigs = [gig("a"), gig("b", { service_type: "laub" }), gig("c", { district: null, scheduled_at: null }), gig("alt", { scheduled_at: BEFORE }), gig("g")];
    const ids = (work: string, district: string) => findWork(gigs, [offer()], { work, district }, NOW).map((g) => g.id);
    expect(ids("", "")).toEqual(["a", "b", "c"]);
    expect(ids("rasenmähen", "")).toEqual(["a", "c"]);
    expect(ids("rasenmähen", "Wiehre")).toEqual(["a"]);
  });

  it("kennt die eigenen belegten Zeiten", () => {
    const jobs = [
      { ...job({ id: "a" }), durationMinutes: 90 },
      { ...job({ id: "b" }), durationMinutes: null },
      { ...job({ id: "c", status: "completed" }), durationMinutes: 60 },
    ];
    expect(ownBusyTimes(jobs, "b")).toEqual([{ start: SOON, end: "2027-01-12T10:30:00.000Z" }]);
    expect(ownBusyTimes(jobs, "a")[0].end).toBe("2027-01-12T10:00:00.000Z");
  });

  it("erkennt die Rückfrage bei den Eltern", () => {
    expect(askedParents(new Error("Deine Eltern wurden schon gefragt. Sobald …"))).toBe(true);
    expect(askedParents(new Error("Deine Eltern haben dein Konto pausiert."))).toBe(false);
  });
});
