// Simulierter Angriff vom 2.1.2027, kleinere Funde: Nachrichtenflut, gesprengte Auktionen, negativer Mindestschritt, Abschluss ohne Termin.
import { beforeAll, describe, expect, it } from "vitest";
import { rpcError } from "../rpc-errors";
import { ADDR, P, err, world } from "./helpers/attack-world";

let w: Awaited<ReturnType<typeof world>>;
beforeAll(async () => { w = await world(); }, 120_000);

describe("Nachrichten haben ein Tempolimit in der Datenbank", () => {
  const say = (c: string, who: string, body = "Hallo") => err(w.ins(who, "messages", { conversation_id: c, sender_id: who, body }));
  it("nach 30 Nachrichten in einer Minute ist Pause, danach geht es weiter", async () => {
    const [a, b] = [P.C, P.H].sort();
    const c = (await w.ins(P.C, "conversations", { participant_a: a, participant_b: b }))[0].id as string;
    for (let i = 0; i < 30; i++) expect(await say(c, P.C)).toBeNull();
    expect(await say(c, P.C)).toBe("Du sendest sehr schnell. Bitte warte einen Moment.");
    // Die andere Person ist davon nicht betroffen
    expect(await say(c, P.H)).toBeNull();
    await w.sys("update messages set created_at=now()-interval '2 minutes' where sender_id=$1", [P.C]);
    expect(await say(c, P.C)).toBeNull();
  });
});

describe("Blockieren sprengt keine Auktion", () => {
  const bid = (who: string, l: string, cents: number) => err(w.as(who, "select place_auction_bid($1,$2,$3,$4,$5)", [l, cents, ...ADDR]));
  const row = async (l: string) => (await w.sys("select status, current_price_cents price, auction_end_time > now() + interval '23 hours' longer from service_listings where id=$1", [l]))[0];
  const block = (who: string) => w.as(who, "insert into user_blocks(blocker_id,blocked_id) values($1,$2)", [who, P.H]);
  const unblock = (who: string) => w.as(who, "delete from user_blocks where blocker_id=$1 and blocked_id=$2", [who, P.H]);
  const soon = (l: string) => w.sys("update service_listings set auction_end_time=now()+interval '1 minute' where id=$1", [l]);
  const end = (l: string) => w.sys("select * from end_auction_listing($1)", [l]);

  it("das Scheingebot verschwindet, der echte Preis gilt wieder und die Auktion läuft weiter", async () => {
    const l = await w.listing(P.H, "auction");
    await bid(P.C, l, 2000);
    await bid(P.V, l, 500_000);
    await soon(l);
    await block(P.V);
    expect(await row(l)).toEqual({ status: "active", price: 2000, longer: true });
    expect(await err(end(l))).toMatch(/auction_not_ended_yet/); // kein schneller Zuschlag für den Zweiten
    expect(await bid(P.C, l, 2500)).toBeNull();
    expect(await w.sys("select 1 from booking_addresses where listing_id=$1 and user_id=$2", [l, P.V])).toEqual([]);
    expect(await w.sys("select 1 from notifications where user_id=$1 and link=$2", [P.H, `/service-listings/${l}`])).toHaveLength(1);
    await unblock(P.V);
    const again = await bid(P.V, l, 3000);
    expect(again).toMatch(/bid_withdrawn/);
    expect(rpcError({ message: again! }).message).toMatch(/zurückgezogen/);
    await w.sys("update service_listings set auction_end_time=now()-interval '1 minute' where id=$1", [l]);
    expect((await end(l))[0]).toMatchObject({ winner_id: P.C, winning_bid_cents: 2500 });
  });
  it("war es das einzige Gebot, gilt wieder der Startpreis", async () => {
    const l = await w.listing(P.H, "auction");
    await bid(P.V, l, 500_000);
    await block(P.V);
    await unblock(P.V);
    expect(await row(l)).toMatchObject({ status: "active", price: 1000 });
  });
  it("blockiert jemand, der nicht vorn liegt, ändern sich Preis und Ende nicht", async () => {
    const l = await w.listing(P.H, "auction");
    await bid(P.V, l, 2000);
    await bid(P.C, l, 3000);
    await soon(l);
    await block(P.V);
    await unblock(P.V);
    expect(await row(l)).toEqual({ status: "active", price: 3000, longer: false });
    expect(await w.sys("select bidder_id from auction_bids where listing_id=$1", [l])).toEqual([{ bidder_id: P.C }]);
  });
  it("bei der Auktion eines Jugendlichen bleibt die Freigabe der Eltern bestehen", async () => {
    const l = (await w.ins(null, "service_listings", {
      helper_id: P.Y, title: "Laub harken", description: "Ich harke.", service_type: "laub", listing_type: "auction", status: "active",
      start_price_cents: 1000, current_price_cents: 1000, min_bid_increment_cents: 50, auction_end_time: new Date(Date.now() + 60_000).toISOString(),
    }))[0].id as string;
    await w.sys("insert into youth_offer_approvals(child_id,kind,listing_id,status,expires_at) values($1,'listing',$2,'approved',now()+interval '7 days')", [P.Y, l]);
    await bid(P.C, l, 2000);
    await bid(P.V, l, 500_000);
    await w.as(P.V, "insert into user_blocks(blocker_id,blocked_id) values($1,$2)", [P.V, P.Y]);
    expect(await row(l)).toEqual({ status: "active", price: 2000, longer: true });
    expect(await w.sys("select status from youth_offer_approvals where listing_id=$1", [l])).toEqual([{ status: "approved" }]);
  });
  it("die Liste der Rückzüge ist für niemanden direkt zugänglich", async () => {
    expect(await err(w.as(P.V, "select * from auction_withdrawals"))).toMatch(/permission denied/);
    expect(await err(w.as(P.V, "delete from auction_withdrawals"))).toMatch(/permission denied/);
  });
});

describe("Mindestschritt einer Auktion", () => {
  it.each([-100_000, 0, 2_147_483_647])("%s wird abgelehnt", async (inc) => {
    expect(await err(w.listing(P.H, "auction", { min_bid_increment_cents: inc }))).toMatch(/violates check constraint/);
  });
  it("ohne Angabe und mit üblichem Wert geht es", async () => {
    expect(await err(w.listing(P.H, "auction", { min_bid_increment_cents: null }))).toBeNull();
    expect(await err(w.listing(P.H, "auction", { min_bid_increment_cents: 100 }))).toBeNull();
  });
});

describe("Abschließen ohne Termin", () => {
  it("geht erst, wenn ein Termin eingetragen ist und begonnen hat", async () => {
    const g = await w.gig(P.C, { scheduled_at: null, assigned_helper_id: P.H, status: "pending_helper" });
    await w.as(P.H, "select respond_to_booking($1,true)", [g]);
    const finish = () => err(w.as(P.C, "select complete_gig_and_release($1)", [g]));
    expect(await finish()).toBe("Bitte trage zuerst einen Termin ein. Sobald er begonnen hat, kannst du den Auftrag abschließen.");
    expect((await w.gigRow(g)).status).toBe("assigned");
    await w.as(P.C, "select propose_gig_date($1,$2)", [g, w.day]);
    expect(await finish()).toMatch(/noch nicht begonnen/);
    await w.sys("update gigs set scheduled_at=now()-interval '1 hour' where id=$1", [g]);
    expect(await finish()).toBeNull();
  });
});
