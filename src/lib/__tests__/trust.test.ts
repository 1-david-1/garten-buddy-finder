/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  allowedCancellations,
  nextTrustLevel,
  noShowPossible,
  NO_SHOW_REASON,
  trustChecks,
  trustLevel,
  type TrustFacts,
} from "../trust";
import { P, S, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () =>
  (await import("./helpers/server-world")).startMock(),
);
vi.mock("@/integrations/supabase/client.server", async () => ({
  supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin,
}));
vi.mock("@/lib/server/notifications.server", () => ({
  notifyUserByEmail: async () => {},
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: {},
}));
// Der Schnitt der Bewertungen hat eigene Abfragen (range), die der Datenbank-Ersatz nicht kennt.
const ratings = vi.hoisted(
  () => new Map<string, { average: number; count: number }>(),
);
vi.mock("@/lib/server/ratings.server", () => ({
  fetchHelperRatings: async () => ratings,
}));

const facts = (f: Partial<TrustFacts> = {}): TrustFacts => ({
  verified: true,
  completed: 0,
  customers: 0,
  cancelled: 0,
  noShows: 0,
  rating: null,
  ...f,
});

describe("Regeln für das Schild", () => {
  it("wer noch keine drei Aufträge hatte, ist neu dabei, auch ohne Prüfung", () => {
    expect(trustLevel(facts())).toBe("new");
    expect(
      trustLevel(facts({ completed: 2, customers: 2, verified: false })),
    ).toBe("new");
  });
  it("kommt ohne eine einzige Bewertung aus", () => {
    expect(trustLevel(facts({ completed: 3, customers: 2 }))).toBe("reliable");
    expect(trustLevel(facts({ completed: 10, customers: 4 }))).toBe("proven");
  });
  it("ohne geprüften Ausweis oder nur bei einem Bekannten gibt es kein Schild", () => {
    expect(
      trustLevel(facts({ completed: 12, customers: 5, verified: false })),
    ).toBeNull();
    expect(trustLevel(facts({ completed: 30, customers: 1 }))).toBeNull();
  });
  it("eine Absage ist immer in Ordnung, danach eine auf zehn Aufträge", () => {
    expect([0, 3, 19, 20, 45].map(allowedCancellations)).toEqual([
      1, 1, 1, 2, 4,
    ]);
    expect(
      trustLevel(facts({ completed: 3, customers: 2, cancelled: 1 })),
    ).toBe("reliable");
    expect(
      trustLevel(facts({ completed: 3, customers: 2, cancelled: 2 })),
    ).toBeNull();
    expect(
      trustLevel(facts({ completed: 20, customers: 4, cancelled: 2 })),
    ).toBe("proven");
  });
  it("nicht gekommen zählt wie eine Absage, einmal bleibt ohne Folgen", () => {
    const done = { completed: 3, customers: 2 };
    expect(trustLevel(facts({ ...done, noShows: 1 }))).toBe("reliable");
    expect(trustLevel(facts({ ...done, noShows: 2 }))).toBeNull();
    expect(trustLevel(facts({ ...done, noShows: 1, cancelled: 1 }))).toBeNull();
  });
  it("nicht gekommen lässt sich erst ab dem Termin melden und nur nach einer Zusage", () => {
    const now = new Date("2026-12-30T12:00:00Z");
    const at = (status: string, scheduled_at: string | null) =>
      noShowPossible({ status, scheduled_at }, now);
    expect(at("assigned", "2026-12-30T12:00:00Z")).toBe(true);
    expect(at("assigned", "2026-12-30T12:01:00Z")).toBe(false);
    expect(at("assigned", null)).toBe(false);
    expect(at("pending_helper", "2026-12-29T12:00:00Z")).toBe(false);
  });
  it("Bewertungen zählen erst ab drei Stück", () => {
    const done = { completed: 10, customers: 4 };
    expect(
      trustLevel(facts({ ...done, rating: { average: 1, count: 2 } })),
    ).toBe("proven");
    expect(
      trustLevel(facts({ ...done, rating: { average: 4.2, count: 3 } })),
    ).toBe("reliable");
    expect(
      trustLevel(facts({ ...done, rating: { average: 3.9, count: 3 } })),
    ).toBeNull();
    expect(
      trustChecks(facts({ rating: { average: 1, count: 2 } }), "reliable").map(
        (c) => c.key,
      ),
    ).not.toContain("rating");
  });
  it("nennt das nächste Schild", () => {
    expect(
      [null, "new", "reliable", "proven"].map((l) => nextTrustLevel(l as any)),
    ).toEqual(["reliable", "reliable", "proven", null]);
  });
});

describe("Zahlen aus der Datenbank", () => {
  const { C, V, H, Y } = P;
  let t: TestDb;
  const gig = (
    helper: string,
    customer: string,
    status: string,
    extra: Record<string, unknown> = {},
  ) => {
    const row: Record<string, unknown> = {
      customer_id: customer,
      assigned_helper_id: helper,
      status,
      title: "Rasen mähen",
      service_type: "sonstiges",
      budget_cents: 3000,
      ...extra,
    };
    const k = Object.keys(row);
    return t.sys(
      `insert into gigs(${k.join(",")}) values(${k.map((_, i) => `$${i + 1}`).join(",")})`,
      Object.values(row),
    );
  };
  const cancelled = (by: string, reason: string, daysAgo = 1) => ({
    cancelled_by: by,
    cancellation_reason: reason,
    cancelled_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
  });
  const load = async (id: string) =>
    (await (await import("../server/trust.server")).fetchTrustFacts([id])).get(
      id,
    )!;

  beforeAll(async () => {
    t = await createTestDb();
    await seed(t);
    // Vergangene Aufträge direkt anlegen, ohne die Regeln für neue Aufträge
    await t.db.exec("set session_replication_role=replica");
  }, 120_000);
  beforeEach(async () => {
    S.fail = null;
    ratings.clear();
    await t.sys("delete from gigs");
    await t.sys("delete from account_restrictions");
    await t.sys(
      "update profiles set suspended_at=null, reverification_required_at=null",
    );
  });

  it("zählt nur abgeschlossene Aufträge und verschiedene Auftraggeber", async () => {
    await gig(H, C, "completed");
    await gig(H, C, "completed");
    await gig(H, V, "completed");
    await gig(H, V, "assigned");
    await gig(Y, V, "completed");
    expect(await load(H)).toEqual({
      verified: true,
      completed: 3,
      customers: 2,
      cancelled: 0,
      noShows: 0,
      rating: null,
    });
  });

  it("zählt nur eigene Absagen des letzten Jahres, nie Sicherheitsabbrüche oder Absagen anderer", async () => {
    await gig(H, C, "cancelled", cancelled(H, "Krank"));
    await gig(
      H,
      C,
      "cancelled",
      cancelled(H, "Sicherheitsabbruch: fühle mich unwohl"),
    );
    await gig(H, C, "cancelled", cancelled(H, "Sicherheitsabbruch"));
    await gig(H, C, "cancelled", cancelled(H, "Lange her", 400));
    await gig(H, C, "cancelled", cancelled(C, "Doch nicht"));
    await gig(Y, H, "cancelled", cancelled(H, "Als Auftraggeber abgesagt"));
    // Eltern haben nicht freigegeben: cancelled_by bleibt leer
    await gig(H, C, "cancelled", {
      cancelled_at: new Date().toISOString(),
      cancellation_reason: "Eltern",
    });
    expect((await load(H)).cancelled).toBe(1);
  });

  it("nicht gekommen: nur vom Auftraggeber, nur nach Terminbeginn, je Auftraggeber einmal", async () => {
    const missed = (by: string, startedDaysAgo: number, daysAgo = 1) => ({
      ...cancelled(by, NO_SHOW_REASON, daysAgo),
      scheduled_at: new Date(
        Date.now() - startedDaysAgo * 86_400_000,
      ).toISOString(),
    });
    await gig(H, C, "cancelled", missed(C, 2));
    await gig(H, C, "cancelled", missed(C, 3));
    expect(await load(H)).toMatchObject({ noShows: 1, cancelled: 0 });
    await gig(H, V, "cancelled", missed(V, -1)); // Termin erst morgen
    await gig(H, V, "cancelled", missed(V, 401, 400)); // zu lange her
    await gig(H, V, "cancelled", cancelled(V, NO_SHOW_REASON)); // ohne Termin
    await gig(Y, V, "cancelled", missed(V, 2));
    expect((await load(H)).noShows).toBe(1);
    await gig(H, V, "cancelled", missed(V, 2));
    expect((await load(H)).noShows).toBe(2);
  });

  it("der Server nimmt nicht gekommen vor dem Termin nicht an, danach schon", async () => {
    const { cancelGig } = await import("../gigs.functions");
    const day = (n: number) =>
      new Date(Date.now() + n * 86_400_000).toISOString();
    await gig(H, C, "assigned", { scheduled_at: day(1) });
    const [{ id }] = await t.sys("select id from gigs");
    login(C);
    const report = () =>
      (cancelGig as any)({ data: { gigId: id, reason: NO_SHOW_REASON } });
    await expect(report()).rejects.toThrow("wenn der Termin begonnen hat");
    await t.sys("update gigs set scheduled_at=$1", [day(-1)]);
    await report();
    expect(await load(H)).toMatchObject({ noShows: 1 });
  });

  it("gesperrte Konten und offene Nachprüfungen gelten nicht als geprüft", async () => {
    expect((await load(H)).verified).toBe(true);
    await t.sys(
      "insert into account_restrictions(user_id,kind,source) values($1,'review_hold','team')",
      [H],
    );
    expect((await load(H)).verified).toBe(false);
    await t.sys("update account_restrictions set lifted_at=now()");
    expect((await load(H)).verified).toBe(true);
    await t.sys(
      "update profiles set reverification_required_at=now() where id=$1",
      [H],
    );
    expect((await load(H)).verified).toBe(false);
  });

  it("nach außen geht nur das Schild, und ein Datenbankfehler stört die Seite nicht", async () => {
    const { fetchTrustLevels } = await import("../server/trust.server");
    expect([...(await fetchTrustLevels([H, H, Y]))].sort()).toEqual(
      [
        [H, "new"],
        [Y, "new"],
      ].sort(),
    );
    S.fail = (q) => q.table === "gigs";
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect((await fetchTrustLevels([H])).size).toBe(0);
  });

  it("die eigenen Zahlen bekommt nur, wer angemeldet ist, und nur die eigenen", async () => {
    await gig(H, C, "completed");
    const { getMyTrust } = await import("../trust.functions");
    login(H);
    expect(await getMyTrust()).toMatchObject({
      level: "new",
      facts: { completed: 1 },
    });
    login(Y);
    expect(await (getMyTrust as any)({ data: { userId: H } })).toMatchObject({
      facts: { completed: 0 },
    });
  });
});
