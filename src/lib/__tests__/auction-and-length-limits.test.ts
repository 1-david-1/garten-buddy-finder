// Simulierter Angriff vom 2.1.2027: Auktionen umgingen den Jugendschutz, viele Textfelder hatten keine Längengrenze.
import { beforeAll, describe, expect, it } from "vitest";
import { rpcError } from "../rpc-errors";
import { ADDR, P, err, world } from "./helpers/attack-world";

let w: Awaited<ReturnType<typeof world>>;
beforeAll(async () => {
  w = await world();
  await w.sys("insert into user_roles(user_id,role) values($1,'customer') on conflict do nothing", [P.G]);
  await w.sys("insert into verification_results(user_id,status,method,live_checked_at) values($1,'verified','x',now())", [P.G]);
}, 120_000);

const bid = (who: string, listing: string, cents: number) =>
  w.as(who, "select place_auction_bid($1,$2,$3,$4,$5)", [listing, cents, ...ADDR]);
/** Gebot, das schon vor der Korrektur in der Datenbank stand. */
const oldBid = async (who: string, listing: string, cents: number) => {
  await w.sys("insert into booking_addresses(user_id,listing_id,address,postal_code,district) values($1,$2,$3,$4,$5)", [who, listing, ...ADDR]);
  await w.sys("insert into auction_bids(listing_id,bidder_id,amount_cents) values($1,$2,$3)", [listing, who, cents]);
};
/** Auktion ist abgelaufen und der Server beendet sie (ohne angemeldete Person, wie closeAuction). */
const serverEnds = async (listing: string) => {
  await w.sys("update service_listings set auction_end_time=now()-interval '1 minute' where id=$1", [listing]);
  return (await w.sys("select * from end_auction_listing($1)", [listing]))[0];
};
const childAuction = async () =>
  (await w.ins(null, "service_listings", {
    helper_id: P.Y, title: "Laub harken", description: "Ich harke.", service_type: "laub", listing_type: "auction", status: "active",
    start_price_cents: 1000, current_price_cents: 1000, min_bid_increment_cents: 50, auction_end_time: new Date(Date.now() + 864e5).toISOString(),
  }))[0].id as string;

describe("Auktionen halten den Jugendschutz ein", () => {
  it("ein Jugend-Konto kann nicht bieten", async () => {
    const e = await err(bid(P.Y, await w.listing(P.H, "auction"), 2000));
    expect(e).not.toBeNull();
    expect(rpcError({ message: e! }).message).toBe("Mit einem Jugend-Konto kannst du keine Aufträge vergeben.");
  });
  it("Eltern können nicht auf ihr eigenes Kind bieten", async () => {
    const e = await err(bid(P.G, await childAuction(), 2000));
    expect(e).not.toBeNull();
    expect(rpcError({ message: e! }).message).toBe("Eltern können ihr eigenes Kind nicht über GreenMatch beauftragen.");
  });
  it("ein altes Gebot eines Jugend-Kontos gewinnt nicht, das nächste zulässige schon", async () => {
    const l = await w.listing(P.H, "auction");
    await bid(P.C, l, 2000);
    await oldBid(P.Y, l, 3000);
    expect(await serverEnds(l)).toMatchObject({ ended: true, winner_id: P.C, winning_bid_cents: 2000 });
  });
  it("ein altes Gebot der Eltern auf ihr Kind führt zu keinem Auftrag", async () => {
    const l = await childAuction();
    await oldBid(P.G, l, 2000);
    expect(await serverEnds(l)).toMatchObject({ ended: true, winner_id: null, gig_id: null });
    expect(await w.sys("select 1 from gigs where source_listing_id=$1", [l])).toEqual([]);
  });
  it("andere geprüfte Kunden können weiter auf das Kind bieten und gewinnen", async () => {
    const l = await childAuction();
    await bid(P.C, l, 2000);
    expect(await serverEnds(l)).toMatchObject({ winner_id: P.C });
  });
});

describe("Textfelder haben eine Längengrenze in der Datenbank", () => {
  const LONG = "9".repeat(50_000);
  const set = (table: string, col: string, v: unknown) => err(w.as(P.C, `update ${table} set ${col}=$2 where id=$1`, [P.C, v]));
  beforeAll(() => w.sys("insert into profile_private(id) values($1) on conflict do nothing", [P.C]));

  it.each([
    ["postal_code", LONG], ["ust_id", LONG], ["language", LONG], ["profile_image_url", LONG],
    ["categories", [LONG]], ["categories", Array(5000).fill("a")], ["notification_prefs", JSON.stringify({ a: LONG })],
  ])("profiles.%s", async (col, v) => {
    expect(await set("profiles", col, v)).toMatch(/violates check constraint/);
  });
  it.each(["display_name", "city", "business_name"])("profiles.%s bleibt kurz", async (col) => {
    // Eigenes Konto: Ein neuer Name setzt die Verifizierung zurück.
    await err(w.as(P.V, `update profiles set ${col}=$2 where id=$1`, [P.V, "a".repeat(50_000)]));
    const [r] = await w.sys(`select char_length(coalesce(${col},'')) n from profiles where id=$1`, [P.V]);
    expect(r.n).toBeLessThanOrEqual(200);
  });
  it.each(["tax_id", "guardian_email"])("profile_private.%s", async (col) => {
    expect(await set("profile_private", col, LONG)).toMatch(/violates check constraint/);
  });
  it("Angebote: Postleitzahl und Fotos", async () => {
    expect(await err(w.listing(P.H, "negotiable", { postal_code: LONG }))).toMatch(/violates check constraint/);
    const own = `${P.H}/`;
    expect(await err(w.listing(P.H, "negotiable", { photos: [own + LONG] }))).not.toBeNull();
    expect(await err(w.listing(P.H, "negotiable", { photos: Array(5000).fill(own + "a.jpg") }))).not.toBeNull();
  });
  it("Aufträge: Adresse und Altersgruppen", async () => {
    expect(await err(w.gig(P.C, { address: "Teststraße 1 " + "a".repeat(50_000) }))).toMatch(/violates check constraint/);
    expect(await err(w.gig(P.C, { allowed_age_groups: Array(5000).fill("helper_adult") }))).toMatch(/violates check constraint/);
  });
  it("Meldungen und Zustimmungen", async () => {
    const report = (attachments: string[]) => err(w.ins(P.C, "user_reports", { reporter_id: P.C, reported_user_id: P.H, reason: "other", attachments }));
    expect(await report([LONG])).toMatch(/violates check constraint/);
    expect(await err(w.ins(P.C, "user_consents", { user_id: P.C, kind: "terms_of_use", text_version: "a".repeat(5000) }))).toMatch(/violates check constraint/);
  });
  it("übliche Werte gehen weiter", async () => {
    expect(await set("profiles", "postal_code", "79102")).toBeNull();
    expect(await set("profiles", "ust_id", "DE123456789")).toBeNull();
    expect(await set("profiles", "categories", ["laub", "heckenschnitt"])).toBeNull();
    expect(await set("profiles", "notification_prefs", JSON.stringify({ bid_updates: { email: true } }))).toBeNull();
    expect(await err(w.gig())).toBeNull();
    expect(await err(w.listing())).toBeNull();
  });
});
