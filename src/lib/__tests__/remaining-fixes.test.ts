/* eslint-disable @typescript-eslint/no-explicit-any */
// Fehler aus der Durchsicht vom 30.12.2026, Server-Teil. Grün = der Fehler ist weg.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { berlinInputToIso } from "../berlin-time";
import { mergeMessages } from "../chat-messages";
import { allRows, inChunks, rowsOf } from "../chunks";
import { vatIdSchema } from "../validation";
import { P, S, files, gig, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/server/rate-limit.server", async (orig) => ({
  ...((await orig()) as any), enforceUserRateLimit: async () => {}, enforceIpRateLimit: async () => {}, checkRateLimit: async () => true,
}));
vi.mock("@/lib/server/notifications.server", async () => {
  const m = await import("./helpers/server-world");
  return { notifyUserByEmail: async (x: any) => void m.S.mails.push({ to: x.userId, subject: x.subject }) };
});
let mailWorks = true;
vi.mock("@/lib/server/email.server", async (orig) => {
  const m = await import("./helpers/server-world");
  return { ...((await orig()) as any), sendEmail: async (x: any) => (mailWorks ? (m.S.mails.push(x), { sent: true, ok: true }) : { sent: false, ok: false, error: "x" }) };
});

const { C, V, H, Y, G } = P;
const ADDR = { address: "Eschholzstraße 5", postalCode: "79102" };
let t: TestDb, day: string;
beforeAll(async () => {
  t = await createTestDb();
  day = await seed(t);
}, 120_000);
beforeEach(() => {
  S.mails.length = 0;
  S.fail = null;
  S.before = null;
  mailWorks = true;
});
const one = async (sql: string, p: any[] = []) => (await t.sys(sql, p))[0] as any;

describe("Hilfen", () => {
  it("lädt lange Listen in Teilen, jede ID einmal", async () => {
    const sizes: number[] = [];
    const ids = Array.from({ length: 250 }, (_, i) => `${i}`);
    expect(await inChunks([...ids, "0"], async (part) => (sizes.push(part.length), part))).toEqual(ids);
    expect(sizes).toEqual([100, 100, 50]);
  });
  it("lädt alle Seiten und verschweigt keinen Fehler", async () => {
    const all = Array.from({ length: 7 }, (_, i) => i);
    expect(await allRows(async (from, to) => ({ data: all.slice(from, to + 1), error: null }), 3)).toEqual(all);
    await expect(rowsOf(Promise.resolve({ data: null, error: new Error("weg") }))).rejects.toThrow("weg");
  });
  it("führt zwei Stände eines Chats zusammen", () => {
    const m = (id: string, createdAt: string) => ({ id, createdAt }) as any;
    const list = mergeMessages([m("b", "2027-01-02T00:00:00Z")], [m("a", "2027-01-01T00:00:00Z"), m("b", "2027-01-02T00:00:00Z")]);
    expect(list.map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("liest Datum und Uhrzeit als deutsche Zeit", () => {
    expect(berlinInputToIso("2027-07-01T10:00")).toBe("2027-07-01T08:00:00.000Z");
    expect(berlinInputToIso("2027-01-01T10:00")).toBe("2027-01-01T09:00:00.000Z");
    expect(berlinInputToIso("T10:00")).toBeNull();
    expect(berlinInputToIso("2027-01-01T")).toBeNull();
  });
  it("nimmt eine USt-ID mit Leerzeichen an und eine falsche nicht", () => {
    expect(vatIdSchema.parse("de 123 456 789")).toBe("DE123456789");
    expect(vatIdSchema.parse("")).toBe("");
    expect(vatIdSchema.safeParse("DE12").success).toBe(false);
  });
  it("zählt bei IPv6 den Anschluss statt der einzelnen Adresse", async () => {
    const { ipSubject } = await import("../server/rate-limit.server");
    expect(ipSubject("2001:db8:1:2:aaaa::1")).toBe(ipSubject("2001:0db8:0001:0002:ffff:1:2:3"));
    expect(ipSubject("2001:db8:1:3::1")).not.toBe(ipSubject("2001:db8:1:2::1"));
    expect(ipSubject("2001:db8::1")).toBe(ipSubject("2001:db8:0:0:5::"));
    expect(ipSubject("203.0.113.7")).toBe("203.0.113.7");
    expect(ipSubject("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });
});

describe("Buchungen", () => {
  const respond = async (gigId: string) => {
    login(H);
    await (await import("../service-listings.functions")).respondToBooking({ data: { gigId, accept: true } } as any);
  };
  const confirmations = () => S.mails.filter((m) => /Auftragsbestätigung/.test(m.subject)).map((m) => m.to).sort();
  it("eine zweite echte Zusage wird wieder bestätigt, ein doppelter Klick nicht", async () => {
    const g = await gig(C, day, { status: "pending_helper", assigned_helper_id: H });
    await respond(g);
    expect(confirmations()).toEqual([C, H].sort());
    S.mails.length = 0;
    await respond(g).catch(() => {});
    expect(confirmations()).toEqual([]);
    // Abgesagt und später neu gebucht
    await t.db.exec(`set session_replication_role=replica; update gigs set status='pending_helper' where id='${g}'; update gig_safety_confirmations set confirmed_at=now()-interval '1 day' where gig_id='${g}'; set session_replication_role=origin`);
    await respond(g);
    expect(confirmations()).toEqual([C, H].sort());
  });
  it("die Direktbuchung eines Jugendlichen fragt sofort die Eltern", async () => {
    await t.sys("update profiles set phone_verified_at=now() where id=$1", [V]).catch(() => {});
    login(V);
    const res = await (await import("../gigs.functions")).createDirectBookingRequest({
      data: { helperId: Y, serviceType: "sonstiges", description: "Laub im Vorgarten harken.", budgetCents: 4000, scheduledAt: new Date(day).toISOString(), district: "Wiehre", ...ADDR },
    } as any);
    expect(res.guardian).not.toBeNull();
    expect(await t.sys("select 1 from verification_requests where kind='job_approval' and gig_id=$1 and status='pending'", [res.gig.id])).toHaveLength(1);
  });
  it("ein Datenbankfehler sieht nicht wie eine leere Liste aus", async () => {
    login(H);
    S.fail = (q) => q.table === "negotiations";
    await expect((await import("../negotiations.functions")).getMyRequests()).rejects.toThrow();
    S.fail = (q) => q.table === "escrow_transactions";
    login(C);
    await expect((await import("../gigs.functions")).getMyGigs()).rejects.toThrow();
  });
});

describe("Auktionen", () => {
  const auction = async (reserve: number | null = null) =>
    (await one(
      "insert into service_listings(helper_id,title,description,service_type,listing_type,status,start_price_cents,current_price_cents,min_bid_increment_cents,reserve_price_cents,auction_end_time) values($1,'Hecke schneiden','Ich schneide Hecken aller Art.','sonstiges','auction','active',3000,3000,100,$2,now()+interval '1 day') returning id",
      [H, reserve],
    )).id as string;
  const bid = (a: string) => t.as(C, "select place_auction_bid($1,5000,$2,$3)", [a, ADDR.address, ADDR.postalCode]);
  it("enden ohne Besuch der Seite und benachrichtigen beide genau einmal", async () => {
    const a = await auction();
    await bid(a);
    await t.sys("update service_listings set auction_end_time=now()-interval '1 minute' where id=$1", [a]);
    const { closeAuction, endDueAuctions } = await import("../server/auctions.server");
    await endDueAuctions();
    expect((await one("select status from service_listings where id=$1", [a])).status).not.toBe("active");
    expect(S.mails.map((m) => m.to).sort()).toEqual([C, H].sort());
    expect((await closeAuction(a)).ended).toBe(false);
    expect(S.mails).toHaveLength(2);
  });
  it("mit Geboten: Löschen meldet, dass nichts gelöscht wurde", async () => {
    const a = await auction();
    await bid(a);
    login(H);
    await expect((await import("../service-listings.functions")).deleteServiceListing({ data: a } as any)).rejects.toThrow(/erst gelöscht/);
  });
  it("den Mindestpreis erfährt nur der Helfer selbst", async () => {
    const a = await auction(8123);
    const { getServiceListingById } = await import("../service-listings.functions");
    login(C);
    expect(JSON.stringify(await getServiceListingById({ data: a } as any))).not.toContain("8123");
    login(H);
    expect(JSON.stringify(await getServiceListingById({ data: a } as any))).toContain("8123");
  });
});

describe("Eltern", () => {
  it("scheitert die E-Mail, erfährt es das Kind", async () => {
    mailWorks = false;
    const g = await gig(V, day, { allowed_age_groups: ["helper_youth"] });
    const { requestBidApproval } = await import("../server/youth-offers.server");
    await expect(requestBidApproval(Y, { gigId: g, bidCents: 4000, message: null })).rejects.toThrow(/nicht verschicken/);
  });
  it("mit dem Ende der Verknüpfung erlöschen offene Freigaben für Angebote", async () => {
    expect(await t.sys("select 1 from youth_offer_approvals where child_id=$1 and status='pending'", [Y])).not.toHaveLength(0);
    await (await import("../server/guardian.server")).endGuardianLink(G, Y);
    expect(await t.sys("select 1 from youth_offer_approvals where child_id=$1 and status in ('pending','approved')", [Y])).toHaveLength(0);
  });
});

describe("Kontolöschung", () => {
  it("nimmt die hochgeladenen Dateien mit, die anderer bleiben", async () => {
    files["listing-photos"].set(`${H}/l1/a.webp`, "x");
    files["verification-docs"].set(`${H}/id.jpg`, "x");
    files["verification-docs"].set(`${C}/id.jpg`, "x");
    await (await import("../server/user-files.server")).removeUserFiles(H);
    expect([...files["listing-photos"].keys(), ...files["verification-docs"].keys()]).toEqual([`${C}/id.jpg`]);
  });
});
