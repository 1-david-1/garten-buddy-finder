import { describe, expect, it } from "vitest";
import {
  allJobs,
  buildMyHelpers,
  buildTodos,
  openJobs,
  postTitle,
  gigsWithHelper,
  plainTitle,
  simpleProgress,
  simpleStep,
  whenInWords,
  type SimpleBid,
  type SimpleGig,
} from "@/lib/simple-view";

const NOW = new Date("2026-12-24T11:00:00Z"); // Donnerstag, 12 Uhr in Deutschland
const gig = (over: Partial<SimpleGig>): SimpleGig => ({
  id: "g1",
  title: "Rasen mähen",
  status: "assigned",
  scheduled_at: "2026-12-29T09:00:00Z",
  assigned_helper_id: "h1",
  budget_cents: 3000,
  helper_name: "Lukas",
  reviews: [],
  ...over,
});
const bid = (over: Partial<SimpleBid> = {}): SimpleBid => ({
  id: "b1",
  gigTitle: "Hecke",
  helperId: "h2",
  helperName: "Aylin",
  priceCents: 4500,
  message: null,
  waiting: false,
  ...over,
});

describe("simpleStep", () => {
  it("führt durch den ganzen Auftrag", () => {
    expect(
      simpleStep(gig({ status: "pending_helper", scheduled_at: null }), NOW),
    ).toBe("date");
    expect(simpleStep(gig({ status: "pending_helper" }), NOW)).toBe("waiting");
    expect(simpleStep(gig({}), NOW)).toBe("planned");
    expect(simpleStep(gig({ scheduled_at: "2026-12-24T10:00:00Z" }), NOW)).toBe(
      "finish",
    );
    expect(
      simpleStep(gig({ status: "completed", payment_state: "held" }), NOW),
    ).toBe("pay");
    expect(
      simpleStep(gig({ status: "completed", payment_state: "paid_out" }), NOW),
    ).toBe("review");
  });

  it("fordert nicht doppelt zum Bewerten auf und nicht ohne Bewertungsdaten", () => {
    const reviews = [{ direction: "customer_to_helper" }];
    expect(
      simpleStep(
        gig({ status: "completed", payment_state: "paid_out", reviews }),
        NOW,
      ),
    ).toBe("done");
    expect(
      simpleStep(
        gig({ status: "completed", payment_state: "paid_out", reviews: null }),
        NOW,
      ),
    ).toBe("done");
  });

  it("behandelt eine Zahlung in Klärung nicht als offene Aufgabe", () => {
    expect(
      simpleStep(gig({ status: "completed", payment_state: "disputed" }), NOW),
    ).not.toBe("pay");
  });

  it("lässt stornierte und noch nicht vergebene Aufträge weg", () => {
    expect(simpleStep(gig({ status: "cancelled" }), NOW)).toBeNull();
    expect(simpleStep(gig({ status: "open" }), NOW)).toBeNull();
  });
});

describe("gigsWithHelper", () => {
  it("zeigt Bezahlen vor dem nächsten Termin und trennt Vergangenes ab", () => {
    const { current, past } = gigsWithHelper(
      [
        gig({ id: "later", scheduled_at: "2027-01-10T09:00:00Z" }),
        gig({ id: "soon" }),
        gig({
          id: "pay",
          status: "completed",
          payment_state: "pending",
          scheduled_at: "2026-12-01T09:00:00Z",
        }),
        gig({
          id: "old",
          status: "completed",
          payment_state: "paid_out",
          scheduled_at: "2026-11-01T09:00:00Z",
        }),
        gig({ id: "other", assigned_helper_id: "h9" }),
      ],
      "h1",
      NOW,
    );
    expect(current.map((x) => x.gig.id)).toEqual(["pay", "soon", "later"]);
    expect(past.map((x) => x.gig.id)).toEqual(["old"]);
  });
});

describe("whenInWords", () => {
  it("nutzt Alltagssprache in deutscher Ortszeit", () => {
    expect(whenInWords("2026-12-24T14:00:00Z", NOW)).toBe("heute um 15:00 Uhr");
    expect(whenInWords("2026-12-25T08:00:00Z", NOW)).toBe("morgen um 9:00 Uhr");
    expect(whenInWords("2026-12-29T09:00:00Z", NOW)).toBe(
      "am Dienstag, 29. Dezember um 10:00 Uhr",
    );
  });
});

describe("plainTitle", () => {
  it("macht aus technischen Titeln normale Worte", () => {
    expect(plainTitle("Buchungsanfrage: rasenmähen")).toBe("Rasenmähen");
    expect(plainTitle("Buchung: Laub harken")).toBe("Laub harken");
    expect(plainTitle("Hecke am Zaun")).toBe("Hecke am Zaun");
  });
});

describe("buildMyHelpers", () => {
  it("führt Aufträge, Angebote und Nachrichten je Helfer zusammen und stellt Offenes nach oben", () => {
    const list = buildMyHelpers(
      [gig({})],
      [bid()],
      [
        {
          id: "c1",
          otherUser: { id: "h1", displayName: "Lukas" },
          unreadCount: 0,
        },
        {
          id: "c3",
          otherUser: { id: "h3", displayName: "Mira" },
          unreadCount: 0,
        },
      ],
      NOW,
    );
    expect(list).toEqual([
      {
        id: "h2",
        name: "Aylin",
        hint: "Hat dir ein Angebot gemacht",
        needsYou: true,
      },
      {
        id: "h1",
        name: "Lukas",
        hint: "Kommt am Dienstag, 29. Dezember um 10:00 Uhr",
        needsYou: false,
      },
      {
        id: "h3",
        name: "Mira",
        hint: "Ihr habt euch geschrieben",
        needsYou: false,
      },
    ]);
  });

  it("meldet ungelesene Nachrichten auch, wenn ein Termin steht", () => {
    const [first] = buildMyHelpers(
      [gig({})],
      [],
      [
        {
          id: "c1",
          otherUser: { id: "h1", displayName: "Lukas" },
          unreadCount: 2,
        },
      ],
      NOW,
    );
    expect(first).toMatchObject({
      hint: "Hat dir geschrieben",
      needsYou: true,
    });
  });

  it("ein laufendes Gegenangebot ist keine Aufgabe", () => {
    expect(
      buildMyHelpers([], [bid({ waiting: true })], [], NOW)[0].needsYou,
    ).toBe(false);
  });

  it("zeigt niemanden wegen eines stornierten Auftrags", () => {
    expect(buildMyHelpers([gig({ status: "cancelled" })], [], [], NOW)).toEqual(
      [],
    );
  });
});

describe("simpleProgress", () => {
  it("zählt die erledigten Schritte: Angefragt, Zugesagt, Besuch, Bezahlt", () => {
    expect(simpleProgress("waiting", "pending_helper")).toBe(1);
    expect(simpleProgress("date", "pending_helper")).toBe(1);
    expect(simpleProgress("date", "assigned")).toBe(2);
    expect(simpleProgress("planned", "assigned")).toBe(2);
    expect(simpleProgress("finish", "in_progress")).toBe(2);
    expect(simpleProgress("pay", "completed")).toBe(3);
    expect(simpleProgress("done", "completed")).toBe(4);
  });
});

describe("Übersicht über alle Termine", () => {
  const gigs = [
    gig({ id: "offen", status: "open", assigned_helper_id: null }),
    gig({ id: "geplant" }),
    gig({ id: "zahlen", status: "completed", payment_state: "held", assigned_helper_id: "h2" }),
    gig({ id: "alt", status: "completed", scheduled_at: "2026-12-01T09:00:00Z" }),
    gig({ id: "weg", status: "cancelled" }),
  ];

  it("sammelt Termine aller Helfer, Dringendes zuerst", () => {
    const all = allJobs(gigs, NOW);
    expect(all.current.map((x) => x.gig.id)).toEqual(["zahlen", "geplant"]);
    expect(all.past.map((x) => x.gig.id)).toEqual(["alt"]);
  });

  it("zeigt ausgeschriebene Arbeiten ohne Helfer getrennt", () => {
    expect(openJobs(gigs).map((g) => g.id)).toEqual(["offen"]);
  });

  it("nennt, was auf den Auftraggeber wartet, mit dem passenden Ziel", () => {
    const todos = buildTodos(
      gigs,
      [bid(), bid({ id: "b2", waiting: true })],
      [{ id: "c1", otherUser: { id: "h3", displayName: "Tom" }, unreadCount: 2 }],
      NOW,
    );
    expect(todos.map((t) => [t.text, t.target])).toEqual([
      ["Bezahlung an Lukas bestätigen", { seite: "termine" }],
      ["Aylin hat dir ein Angebot gemacht", { seite: "termine" }],
      ["Tom hat dir geschrieben", { seite: "helfer", helfer: "h3", teil: "nachrichten" }],
    ]);
  });
});

describe("postTitle", () => {
  it("baut eine Überschrift aus Arbeit, Stadtteil und Tag", () => {
    expect(postTitle("Rasenmähen", "Herdern", null)).toBe("Rasenmähen in Herdern");
    expect(postTitle("Rasenmähen", "Herdern", "2027-01-05T09:00:00Z")).toBe(
      "Rasenmähen in Herdern am 5. Januar",
    );
  });
});

describe("Terminvorschläge in der Übersicht", () => {
  it("meldet nur Vorschläge der anderen Seite", () => {
    const todos = buildTodos(
      [gig({})],
      [],
      [],
      NOW,
      [
        { id: "p1", gigId: "g1", mine: false },
        { id: "p2", gigId: "g1", mine: true },
        { id: "p3", gigId: "gibt-es-nicht", mine: false },
      ],
    );
    expect(todos.map((t) => [t.text, t.target])).toEqual([
      ["Lukas schlägt einen neuen Termin vor", { seite: "termine" }],
    ]);
  });
});
