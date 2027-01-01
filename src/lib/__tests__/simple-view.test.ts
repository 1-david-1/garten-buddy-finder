import { describe, expect, it } from "vitest";
import {
  allJobs,
  buildMyHelpers,
  buildTodos,
  openJobs,
  postTitle,
  brokenOff,
  droppedOut,
  filterHelpers,
  gigsWithHelper,
  leftWithoutTrace,
  missedJobs,
  plainTitle,
  seenIds,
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

describe("missedJobs", () => {
  const off = (over: Partial<SimpleGig>) => gig({ status: "cancelled", cancelled_by_me: false, ...over });
  const ids = (gigs: SimpleGig[], seen: string[] = []) => missedJobs(gigs, seen, NOW).map((g) => g.id);

  it("zeigt Absagen anderer, nicht die eigenen und nicht laufende Termine", () => {
    expect(ids([off({ id: "helfer" }), off({ id: "ich", cancelled_by_me: true }), gig({ id: "läuft" })])).toEqual(["helfer"]);
  });
  it("lässt sie nach zwei Wochen oder nach dem Lesen verschwinden", () => {
    const past = { scheduled_at: "2026-11-01T09:00:00Z" };
    expect(ids([
      off({ id: "neu", ...past, cancelled_at: "2026-12-20T09:00:00Z" }),
      off({ id: "abgelehnt", ...past, cancelled_at: null, updated_at: "2026-12-20T09:00:00Z" }),
      off({ id: "alt", ...past, cancelled_at: "2026-11-01T09:00:00Z" }),
    ])).toEqual(["neu", "abgelehnt"]);
    expect(ids([off({ id: "gelesen" })], ["gelesen"])).toEqual([]);
  });
  it("steht auf der Startseite ganz oben, statt „Alles erledigt“", () => {
    const todos = buildTodos([], [], [], NOW, [], [
      { id: "a", gig: off({ id: "a" }), helperName: "Lukas", stillPosted: false },
      { id: "b", gig: gig({ id: "b", status: "open" }), helperName: null, stillPosted: true },
    ]);
    expect(todos[0]).toMatchObject({ text: "Termin mit Lukas findet nicht statt", target: { seite: "termine" } });
    expect(todos[1].text).toBe("Ein Helfer macht die Arbeit doch nicht");
  });
});

describe("droppedOut und brokenOff", () => {
  const bid = (id: string, helper_id: string, status: string, day: number) => {
    const at = `2026-12-${day}T09:00:00Z`;
    return { id, helper_id, status, created_at: at, updated_at: at };
  };
  it("meldet Rückzüge, aber nicht, wenn dieselbe Person neu bietet", () => {
    const bids = [bid("neu", "anna", "pending", 21), bid("alt", "anna", "withdrawn", 20), bid("ben", "ben", "withdrawn", 20)];
    expect(droppedOut(bids, [], NOW).map((b) => b.id)).toEqual(["ben"]);
    expect(droppedOut(bids, ["ben"], NOW)).toEqual([]);
  });
  it("unterscheidet abgebrochen von abgesagt", () => {
    const at = { scheduled_at: "2026-12-20T09:00:00Z" };
    expect(brokenOff(gig({ ...at, cancelled_at: "2026-12-20T10:00:00Z" }))).toBe(true);
    expect(brokenOff(gig({ ...at, cancelled_at: "2026-12-19T10:00:00Z" }))).toBe(false);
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

  it("zeigt nach einer Absage den Helfer ganz unten, damit man ihn melden kann", () => {
    const off = gig({ id: "ab", status: "cancelled", assigned_helper_id: "h9", helper_name: "Anna" });
    const list = buildMyHelpers([off, gig({ status: "completed" })], [], [], NOW);
    expect(list.map((h) => h.id)).toEqual(["h1", "h9"]);
    expect(list[1]).toMatchObject({ hint: "Termin abgesagt", needsYou: false, onlyCancelled: true });
    expect(list[0].onlyCancelled).toBeUndefined();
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

describe("Anfragen ohne Zusage", () => {
  const late = gig({ status: "pending_helper", scheduled_at: "2026-12-24T10:00:00Z" });
  it("gelten nach dem Termin nicht mehr als wartend", () => {
    expect(simpleStep(late, NOW)).toBe("unanswered");
    expect(allJobs([late], NOW).current.map((x) => x.step)).toEqual(["unanswered"]);
  });
  it("stehen in der Liste der offenen Dinge und beim Helfer", () => {
    expect(buildTodos([late], [], [], NOW).map((t) => t.text)).toEqual(["Lukas hat nicht zugesagt"]);
    expect(buildMyHelpers([late], [], [], NOW)[0]).toMatchObject({ hint: "Hat nicht zugesagt", needsYou: true });
  });
});

describe("leftWithoutTrace", () => {
  const left = "2026-12-23T11:00:00Z";
  const open = gig({ status: "open", assigned_helper_id: null, helper_left_at: left });
  const withdrawn = { status: "withdrawn", updated_at: "2026-12-23T11:00:02Z" };
  it("meldet die Absage, wenn das Gebot mit dem Konto verschwunden ist", () => {
    expect(leftWithoutTrace(open, [], [], NOW)).toBe(`g1:${left}`);
    expect(leftWithoutTrace(open, [{ ...withdrawn, updated_at: "2026-12-20T11:00:00Z" }], [], NOW)).toBe(`g1:${left}`);
  });
  it("schweigt, wenn droppedOut() sie schon zeigt, sie gelesen oder alt ist oder es keine gab", () => {
    expect(leftWithoutTrace(open, [withdrawn], [], NOW)).toBeNull();
    expect(leftWithoutTrace(open, [], [`g1:${left}`], NOW)).toBeNull();
    expect(leftWithoutTrace({ ...open, helper_left_at: "2026-12-01T11:00:00Z" }, [], [], NOW)).toBeNull();
    expect(leftWithoutTrace({ ...open, helper_left_at: null }, [], [], NOW)).toBeNull();
  });
});

describe("seenIds", () => {
  const left = "2026-12-23T11:00:00Z";
  const card = { id: "gebot", gig: gig({ status: "open", helper_left_at: left }), helperName: "Lukas", stillPosted: true };
  it("merkt sich auch die namenlose Meldung, damit sie nach einer Kontolöschung nicht noch einmal kommt", () => {
    const ids = seenIds("gebot", [card]);
    expect(ids).toEqual(["gebot", `g1:${left}`]);
    expect(leftWithoutTrace(card.gig, [], ids, NOW)).toBeNull();
  });
  it("legt keine andere, noch ungelesene Meldung weg", () => {
    expect(seenIds("gebot", [card, { ...card, id: `g1:${left}`, helperName: null }])).toEqual(["gebot"]);
    expect(seenIds("g1", [{ ...card, id: "g1", stillPosted: false }])).toEqual(["g1"]);
  });
});

describe("filterHelpers", () => {
  const h = (id: string, serviceTypes: string[], city: string | null) => ({ id, serviceTypes, city });
  const all = [h("offen", [], "Freiburg"), h("rasen", ["rasenmähen"], "Freiburg "), h("hecke", ["heckenschnitt"], "Gundelfingen")];
  const ids = (work: string, city: string) => filterHelpers(all, { work, city }).map((x) => x.id);
  it("ohne Auswahl bleibt alles, wie es ist", () => expect(ids("", "")).toEqual(["offen", "rasen", "hecke"]));
  it("wer die Arbeit anbietet, steht vor denen, die man fragen kann", () => expect(ids("rasenmähen", "")).toEqual(["rasen", "offen"]));
  it("Ort und Arbeit zusammen", () => {
    expect(ids("", "Freiburg")).toEqual(["offen", "rasen"]);
    expect(ids("heckenschnitt", "Freiburg")).toEqual(["offen"]);
    expect(ids("heckenschnitt", "Gundelfingen")).toEqual(["hecke"]);
  });
});
