import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ADDR, P, err, world } from "./helpers/attack-world";

const { C, V, H, H2, G, Y } = P;
let w: Awaited<ReturnType<typeof world>>;
beforeAll(async () => {
  w = await world(15);
}, 60_000);
beforeEach(async () => {
  for (const t of ["gigs", "service_listings", "conversations", "user_blocks", "booking_addresses"]) await w.sys(`delete from ${t}`);
  await w.sys("delete from account_restrictions where user_id=$1", [H]);
});

const bid = (u: string, a: string, c: number) => w.as(u, "select place_auction_bid($1,$2,$3,$4,$5)", [a, c, ...ADDR]);
const buyNow = (u: string, a: string) =>
  w.as(u, "select * from purchase_service_listing(p_listing_id=>$1,p_buy_now=>true,p_address=>$2,p_postal_code=>$3,p_expected_price_cents=>9000)", [a, ADDR[0], ADDR[1]]);
const expire = (a: string) => w.sys("update service_listings set auction_end_time=now()-interval '1 minute' where id=$1", [a]);

describe("Adresse eines angenommenen Auftrags", () => {
  const sees = async (g: string) => (await w.as(H, "select 1 from gig_locations where gig_id=$1", [g])).length;
  it("verschwindet bei Sperre und bei Blockierung", async () => {
    const g = await w.gig(C, { status: "pending_helper", assigned_helper_id: H });
    await w.as(H, "select respond_to_booking($1,true)", [g]);
    expect(await sees(g)).toBe(1);
    await w.sys("insert into user_blocks(blocker_id,blocked_id) values($1,$2)", [C, H]);
    expect(await sees(g)).toBe(0);
    await w.sys("delete from user_blocks");
    await w.sys("insert into account_restrictions(user_id,kind,reason) values($1,'permanent','x')", [H]);
    expect(await sees(g)).toBe(0);
  });
});

describe("Auktionen", () => {
  it("Sofortkauf geht nicht mehr, sobald ein Gebot so hoch ist", async () => {
    const a = await w.listing(H, "auction");
    await bid(C, a, 9500);
    expect(await err(buyNow(V, a))).toMatch(/buy_now_below_bid/);
  });
  it("ein abgesagter Sofortkauf lässt die bisherigen Gebote gültig", async () => {
    const a = await w.listing(H, "auction");
    await bid(C, a, 2000);
    const [g] = await buyNow(V, a);
    expect(await w.sys("select 1 from booking_addresses where listing_id=$1", [a])).toHaveLength(1);
    await w.as(H, "select respond_to_booking($1,false)", [g.id]);
    await expire(a);
    expect((await w.as(C, "select * from end_auction_listing($1)", [a]))[0].winner_id).toBe(C);
  });
  it("Adressen beendeter Auktionen werden aufgeräumt, laufende bleiben", async () => {
    const a = await w.listing(H, "auction");
    await bid(C, a, 2000);
    await buyNow(V, a);
    await w.sys("select purge_auction_addresses()");
    expect(await w.sys("select 1 from booking_addresses where listing_id=$1", [a])).toHaveLength(1);
    await expire(a);
    await w.sys("select purge_auction_addresses()");
    expect(await w.sys("select 1 from booking_addresses where listing_id=$1", [a])).toHaveLength(0);
  });
  it("mit Geboten lässt sich eine Auktion erst nach dem Ende löschen", async () => {
    const a = await w.listing(H, "auction");
    await bid(C, a, 2000);
    const del = () => w.as(H, "delete from service_listings where id=$1 returning id", [a]);
    expect(await del()).toHaveLength(0);
    await w.sys("update service_listings set status='expired', auction_end_time=now()-interval '1 minute' where id=$1", [a]);
    expect(await del()).toHaveLength(1);
  });
  it("Mindestpreis und PLZ sind für Angemeldete nicht lesbar", async () => {
    await w.listing(H, "auction", { reserve_price_cents: 5000 });
    for (const c of ["reserve_price_cents", "postal_code", "*"])
      expect(await err(w.as(V, `select ${c} from service_listings`))).toMatch(/permission denied/);
    expect(await w.as(V, "select id from service_listings")).toHaveLength(1);
  });
});

describe("Buchen und Absagen", () => {
  it("eine Buchung mit Termin erledigt den eigenen offenen Preisvorschlag", async () => {
    const l = await w.listing(H);
    await w.as(V, "select make_service_offer(p_listing_id=>$1,p_amount_cents=>2500,p_message=>null,p_address=>$2,p_postal_code=>$3)", [l, ADDR[0], ADDR[1]]);
    await w.as(V, "select purchase_with_schedule(p_listing_id=>$1,p_scheduled_at=>$2,p_scheduled_end=>null,p_message=>null,p_address=>$3,p_postal_code=>$4,p_expected_price_cents=>3000)", [l, w.day, ADDR[0], ADDR[1]]);
    expect((await w.sys("select status from offers where listing_id=$1", [l])).map((o) => o.status)).toEqual(["withdrawn"]);
  });
  it("nur die eigene Absage nach einer Zusage wird gezählt", async () => {
    const own = await w.gig(C);
    await w.sys("insert into negotiations(gig_id,helper_id,bid_cents,status) values($1,$2,3000,'accepted')", [own, H]);
    await w.sys("update gigs set status='assigned', assigned_helper_id=$2 where id=$1", [own, H]);
    await w.as(H, "select respond_to_booking($1,false)", [own]);
    expect((await w.gigRow(own)).status).toBe("open");
    expect(await w.sys("select helper_id from gig_withdrawals where gig_id=$1", [own])).toEqual([{ helper_id: H }]);
    const g = await w.gig(C);
    await w.sys("update gigs set status='assigned', assigned_helper_id=$2 where id=$1", [g, H]);
    await w.sys("update gigs set status='open', assigned_helper_id=null where id=$1", [g]);
    expect(await w.sys("select 1 from gig_withdrawals where gig_id=$1", [g])).toHaveLength(0);
  });
});

describe("Kleinere Punkte", () => {
  it("unsichtbare Zeichen verstecken keine Adresse", async () => {
    const hit = async (t: string) => (await w.sys("select contains_street_address($1) v", [t]))[0].v;
    expect(await hit("Schwarzwald\u200Bstraße １２")).toBe(true);
    expect(await hit("Hecke 12 m lang")).toBe(false);
  });
  it("neue Konten zeigen nicht den Anfang der E-Mail-Adresse", async () => {
    const id = crypto.randomUUID();
    await w.sys("insert into auth.users(id,email) values($1,'erika.muster@example.test')", [id]);
    expect((await w.sys("select display_name from profiles where id=$1", [id]))[0].display_name).toBe("Nutzer");
  });
  it("das Admin-Protokoll bleibt nach der Kontolöschung", async () => {
    const id = crypto.randomUUID();
    await w.sys("insert into auth.users(id,email) values($1,'team@example.test')", [id]);
    await w.sys("insert into admin_audit_log(admin_id,action) values($1,'probe')", [id]);
    await w.sys("delete from auth.users where id=$1", [id]);
    expect(await w.sys("select admin_id, admin_ref from admin_audit_log where action='probe'")).toEqual([{ admin_id: null, admin_ref: id }]);
  });
  it("die Einwilligung der Eltern wird beim Löschen des Eltern-Kontos archiviert", async () => {
    const id = crypto.randomUUID();
    await w.sys("insert into auth.users(id,email) values($1,'eltern@example.test')", [id]);
    await w.sys("update guardian_links set guardian_user_id=$1 where child_id=$2", [id, Y]);
    await w.sys("delete from auth.users where id=$1", [id]);
    expect(await w.sys("select 1 from legal_evidence_archive where kind='guardian_consent' and subject_user_id=$1", [id])).toHaveLength(1);
    await w.sys("update guardian_links set guardian_user_id=$1, status='active', ended_at=null where child_id=$2", [G, Y]);
  });
  it("die Chatübersicht liefert letzte Nachricht und ungelesene, nur für Beteiligte", async () => {
    const [a, b] = [C, H].sort();
    const [c] = await w.sys("insert into conversations(participant_a,participant_b) values($1,$2) returning id", [a, b]);
    await w.sys("insert into messages(conversation_id,sender_id,body,created_at) values($1,$2,'eins',now()-interval '2 min'),($1,$2,'zwei',now()-interval '1 min')", [c.id, C]);
    expect((await w.as(H, "select * from my_chat_overview()"))[0]).toMatchObject({ body: "zwei", unread: 2 });
    expect((await w.as(C, "select * from my_chat_overview()"))[0]).toMatchObject({ unread: 0 });
    expect(await w.as(H2, "select * from my_chat_overview()")).toHaveLength(0);
  });
});
