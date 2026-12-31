// Angriffe direkt auf die Datenbank (öffentlicher Schlüssel + eigenes Konto, an der App vorbei)
// und die normalen Abläufe, die trotz der Sperren funktionieren müssen.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Row, type TestDb } from "./helpers/test-db";

const id = (p: string, n: number) => `${p}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const C = id("c", 1); // Kundin, geprüft
const V = id("c", 2); // Kunde, geprüft und persönlich abgeglichen
const H = id("a", 1); // Helfer, geprüft
const H2 = id("a", 2); // Helfer, geprüft
const Y = id("b", 1); // Jugendlicher mit Eltern
const G = id("f", 1); // Elternteil
const N = id("d", 1); // ungeprüftes Konto
const A = id("e", 1); // Admin

let t: TestDb;
let as: TestDb["as"];
let sys: TestDb["sys"];
let day: string;
let street = 1;

beforeAll(async () => {
  t = await createTestDb();
  ({ as, sys } = t);
  for (const [u, mail] of [[C, "c"], [V, "v"], [H, "h"], [H2, "h2"], [Y, "y"], [G, "g"], [N, "n"], [A, "adm"]]) {
    await sys("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [u, `${mail}@test.de`]);
  }
  for (const [u, r] of [[C, "customer"], [V, "customer"], [H, "helper_adult"], [H2, "helper_adult"], [Y, "helper_youth"], [A, "admin"]]) {
    await sys("insert into user_roles(user_id,role) values($1,$2::app_role)", [u, r]);
  }
  await sys("update profiles set verified_at=now(), verification_method='admin_review', postal_code='79102' where id=any($1::uuid[])", [[C, V, H, H2, G, A]]);
  await sys("update profiles set verified_at=now(), verification_method='guardian_consent', postal_code='79104' where id=$1", [Y]);
  await sys("insert into profile_private(id,birthdate) values($1,(now()-interval '15 years')::date)", [Y]);
  await sys("insert into guardian_links(child_id,guardian_user_id,status,consent_given_at,accepted_at) values($1,$2,'active',now(),now())", [Y, G]);
  await sys("insert into user_consents(user_id,kind,text_version) values($1,'helper_safety_info','t')", [Y]);
  await sys("insert into verification_results(user_id,status,method,live_checked_at) values($1,'verified','x',now())", [V]);
  day = (await sys("select (((date_trunc('week',now()+interval '16 days'))::date+time '10:00') at time zone 'Europe/Berlin')::text d"))[0].d;
}, 120_000);

beforeEach(async () => {
  await sys("delete from gigs");
  await sys("delete from service_listings");
  await sys("delete from conversations");
  await sys("delete from user_reports");
  await sys("delete from account_restrictions");
});

const blocked = (p: Promise<unknown>, pattern: RegExp = /./) => expect(p).rejects.toThrow(pattern);
/** RLS meldet verbotene Änderungen nicht als Fehler, sondern trifft null Zeilen: beides gilt als gesperrt. */
async function noEffect(p: Promise<Row[]>) {
  const rows = await p.catch(() => [] as Row[]);
  expect(rows).toHaveLength(0);
}

async function postGig(owner = C, title = "Rasen harken", extra: Row = {}) {
  const row = {
    customer_id: owner, title, description: "Vorderen Rasen bitte harken.", service_type: "sonstiges", budget_cents: 4000,
    address: `Teststraße ${street++ % 200 + 1}`, postal_code: "79102", district: "Wiehre", scheduled_at: day,
    duration_minutes: 60, allowed_age_groups: ["helper_adult"], status: "open", ...extra,
  };
  const keys = Object.keys(row);
  const rows = await as(owner, `insert into gigs(${keys.join(",")}) values(${keys.map((_, i) => `$${i + 1}`).join(",")}) returning id`, Object.values(row));
  return rows[0].id as string;
}
const bid = (gig: string, helper = H, extra: Row = {}) => {
  const row = { gig_id: gig, helper_id: helper, bid_cents: 4000, status: "pending", ...extra };
  const keys = Object.keys(row);
  return as(helper, `insert into negotiations(${keys.join(",")}) values(${keys.map((_, i) => `$${i + 1}`).join(",")}) returning id`, Object.values(row));
};
const gigRow = async (g: string) => (await sys("select * from gigs where id=$1", [g]))[0];
async function assignedGig(helper = H, status = "assigned", customer = C) {
  const [g] = await sys(
    "insert into gigs(customer_id,assigned_helper_id,title,description,service_type,budget_cents,address,postal_code,status,scheduled_at,duration_minutes) values($1,$2,'Laub','x','sonstiges',4000,'Teststraße 5','79102',$3::gig_status,$4,60) returning id",
    [customer, helper, status, day],
  );
  return g.id as string;
}
async function listing(type = "negotiable", extra: Row = {}, helper = H) {
  const row = {
    helper_id: helper, title: "Laub harken", description: "Ich harke dein Laub.", service_type: "sonstiges", listing_type: type,
    price_cents: type === "auction" ? null : 3000, start_price_cents: type === "auction" ? 1000 : null,
    current_price_cents: type === "auction" ? 1000 : null, buy_now_price_cents: type === "auction" ? 9000 : null,
    auction_end_time: type === "auction" ? new Date(Date.now() + 864e5).toISOString() : null,
    min_bid_increment_cents: 50, location: "Freiburg und Umgebung", postal_code: "79110", status: "active", ...extra,
  };
  const keys = Object.keys(row);
  const rows = await as(helper, `insert into service_listings(${keys.join(",")}) values(${keys.map((_, i) => `$${i + 1}`).join(",")}) returning id`, Object.values(row));
  return rows[0].id as string;
}
const ADDR = ["Schwarzwaldstraße 12", "79102", "Wiehre"];
const offer = (l: string, cents = 2500, who = C) =>
  as(who, "select * from make_service_offer($1,$2,$3,$4,$5,$6)", [l, cents, "Hallo", ...ADDR]);
const addressOf = async (g: string) => (await sys("select address,postal_code from gig_locations where gig_id=$1", [g]))[0];

describe("Aufträge (gigs)", () => {
  it("eine bietende Person kann den Auftrag nicht übernehmen oder verändern", async () => {
    const g = await postGig();
    await bid(g);
    expect((await gigRow(g)).status).toBe("negotiating");
    await noEffect(as(H, "update gigs set assigned_helper_id=$2,status='assigned' where id=$1", [g, H]));
    await noEffect(as(H, "update gigs set customer_id=$2,status='negotiating' where id=$1", [g, H]));
    await noEffect(as(H, "update gigs set budget_cents=999900,status='negotiating' where id=$1", [g]));
    expect(await as(H, "select * from gig_locations")).toHaveLength(0);
    expect(await gigRow(g)).toMatchObject({ customer_id: C, assigned_helper_id: null, budget_cents: 4000 });
  });

  it("niemand kann einen erfundenen abgeschlossenen oder zugewiesenen Auftrag anlegen", async () => {
    await blocked(postGig(C, "Alter Job", { status: "completed", assigned_helper_id: H }));
    await blocked(postGig(C, "Alter Job", { status: "assigned", assigned_helper_id: Y }));
    await blocked(postGig(C, "Entwurf", { status: "draft" }));
    await blocked(postGig(C, "Zurückdatiert", { created_at: "2020-01-01" }));
  });

  it("der Inhalt lässt sich nicht nachträglich ändern (Kontaktdaten, fremde Stadt, Preis, Löschen)", async () => {
    const g = await postGig();
    await noEffect(as(C, "update gigs set description='Ruf an 0176 12345678' where id=$1", [g]));
    await noEffect(as(C, "update gigs set address='Allee 1',postal_code='10115' where id=$1", [g]));
    await noEffect(as(C, "update gigs set status='completed',assigned_helper_id=$2 where id=$1", [g, H]));
    const done = await assignedGig(H, "completed");
    await noEffect(as(C, "delete from gigs where id=$1", [done]));
  });

  it("Budget über dem Höchstbetrag aus den Einstellungen wird abgelehnt", async () => {
    await blocked(postGig(C, "Teuer", { budget_cents: 500001 }), /höchstens/);
  });

  it("Termin vorschlagen: nur der Auftraggeber und nur vor der Annahme", async () => {
    const g = await postGig();
    const later = new Date(new Date(day).getTime() + 3600e3).toISOString();
    await as(C, "select propose_gig_date($1,$2)", [g, later]);
    expect(new Date((await gigRow(g)).scheduled_at).toISOString()).toBe(later);
    await blocked(as(H, "select propose_gig_date($1,$2)", [g, later]), /not_authorized/);
    const fixed = await assignedGig();
    await blocked(as(C, "select propose_gig_date($1,$2)", [fixed, later]), /gig_already_accepted/);
  });

  it("stornieren: Auftraggeber und zugewiesener Helfer, sonst niemand; Zahlung wird mit storniert", async () => {
    const g = await assignedGig();
    await sys("insert into escrow_transactions(gig_id,customer_id,helper_id,bid_cents,customer_fee_cents,helper_fee_cents,state) values($1,$2,$3,4000,0,0,'held')", [g, C, H]);
    await blocked(as(H2, "select cancel_gig($1,'Grund')", [g]), /not_authorized/);
    await blocked(as(H, "select cancel_gig($1,'  ')", [g]), /reason_required/);
    await as(H, "select cancel_gig($1,'Krank')", [g]);
    expect(await gigRow(g)).toMatchObject({ status: "cancelled", cancelled_by: H, cancellation_reason: "Krank" });
    expect((await sys("select state from escrow_transactions where gig_id=$1", [g]))[0].state).toBe("cancelled");
    await blocked(as(H, "select cancel_gig($1,'Nochmal')", [g]), /gig_not_cancellable/);
    const open = await postGig();
    await as(C, "select cancel_gig($1,'Doch nicht')", [open]);
    expect((await gigRow(open)).status).toBe("cancelled");
  });

  it("Helfer sehen nur offene Aufträge und eigene, nicht die laufenden anderer Helfer", async () => {
    const other = await assignedGig(H, "assigned");
    expect(await as(H2, "select id from gigs where id=$1", [other])).toHaveLength(0);
    expect(await as(H, "select id from gigs where id=$1", [other])).toHaveLength(1);
  });
});

describe("Gebote (negotiations)", () => {
  it("niemand kann sein eigenes Gebot annehmen oder nachträglich ändern", async () => {
    const g = await postGig();
    const [n] = await bid(g);
    await noEffect(as(H, "update negotiations set status='accepted' where id=$1", [n.id]));
    await noEffect(as(H, "update negotiations set bid_cents=1 where id=$1", [n.id]));
    await noEffect(as(C, "update negotiations set bid_cents=1 where id=$1", [n.id]));
    await blocked(bid(g, H2, { status: "accepted" }));
  });
  it("Gebote nur auf offene, passende, fremde Aufträge und nur eines gleichzeitig", async () => {
    const pro = await postGig(C, "Nur Profis", { allowed_age_groups: ["helper_pro"] });
    await blocked(bid(pro));
    await blocked(bid(await assignedGig(), H2));
    const g = await postGig(C, "Beet pflegen");
    await bid(g);
    await blocked(bid(g));
    await blocked(bid(g, N));
    await blocked(bid(await postGig(V, "Laub fegen"), H, { bid_cents: 999999999 }));
  });
});

describe("Zahlungen und Bewertungen", () => {
  it("Zahlungen, Rechnungen und Verdienste sind für Nutzer nicht beschreibbar", async () => {
    const g = await assignedGig(H, "completed");
    await blocked(as(H, "insert into escrow_transactions(gig_id,customer_id,helper_id,bid_cents,customer_fee_cents,helper_fee_cents,state) values($1,$2,$3,100000,0,0,'paid_out')", [g, C, H]));
    await blocked(as(H, "insert into earnings_tracker(helper_id,year,tx_count,gross_cents) values($1,2026,0,0)", [H]));
    await blocked(as(H, "update earnings_tracker set gross_cents=0"));
    await blocked(as(H, "update escrow_transactions set state='paid_out'"));
  });
  it("Bewertungen: nur zum eigenen Auftrag, nur über Beteiligte, nur selbst änderbar", async () => {
    const g = await assignedGig(H, "completed");
    const ins = "insert into reviews(gig_id,customer_id,helper_id,rating,comment,direction) values($1,$2,$3,$4,$5,$6) returning id";
    await blocked(as(H, ins, [g, V, H, 1, "Betrüger", "helper_to_customer"]));
    const [mine] = await as(C, ins, [g, C, H, 2, "Naja", "customer_to_helper"]);
    await as(H, ins, [g, C, H, 5, "Gern wieder", "helper_to_customer"]);
    await noEffect(as(H, "update reviews set rating=5 where id=$1 returning id", [mine.id]));
    await noEffect(as(C, "update reviews set helper_id=$2 where id=$1", [mine.id, H2]));
    expect(await as(C, "update reviews set rating=4,comment='Besser' where id=$1 returning id", [mine.id])).toHaveLength(1);
    await blocked(as(C, "update reviews set comment='Ruf an 0176 12345678' where id=$1", [mine.id]), /Kontaktdaten|Telefonnummern/);
  });
});

describe("Angebote (service_listings) und Preisvorschläge (offers)", () => {
  it("ein Preisvorschlag kann nicht direkt geschrieben oder hochgesetzt werden", async () => {
    const l = await listing();
    await blocked(as(C, "insert into offers(listing_id,offerer_id,amount_cents) values($1,$2,1000)", [l, C]));
    const [o] = await offer(l, 1000);
    await noEffect(as(H, "update offers set amount_cents=4999900 where id=$1", [o.id]));
    expect((await as(C, "select amount_cents from offers"))[0].amount_cents).toBe(1000);
  });
  it("angenommener Vorschlag wird ein Auftrag an der Adresse des Käufers", async () => {
    const l = await listing();
    const [o] = await offer(l, 2500);
    await blocked(offer(l, 2600), /offer_already_open/);
    const [g] = await as(H, "select * from accept_service_offer($1)", [o.id]);
    expect(g).toMatchObject({ customer_id: C, assigned_helper_id: H, budget_cents: 2500, status: "pending_helper" });
    expect(await addressOf(g.id)).toEqual({ address: ADDR[0], postal_code: ADDR[1] });
    expect(await sys("select * from booking_addresses where listing_id=$1", [l])).toHaveLength(0);
  });
  it("Gegenangebot: nur der Verkäufer darf es machen, nur der Käufer kann es annehmen", async () => {
    const l = await listing();
    const [o] = await offer(l, 2500);
    await blocked(as(C, "select counter_service_offer($1,100)", [o.id]), /not_authorized/);
    await as(H, "select counter_service_offer($1,2800)", [o.id]);
    expect((await sys("select amount_cents,counter_amount_cents,status from offers"))[0]).toEqual({ amount_cents: 2500, counter_amount_cents: 2800, status: "countered" });
    await blocked(as(H, "select accept_service_offer($1)", [o.id]), /offer_not_pending/);
    const [g] = await as(C, "select * from accept_service_offer($1)", [o.id]);
    expect(g).toMatchObject({ customer_id: C, budget_cents: 2800 });
  });
  it("ablehnen und zurückziehen geht nur für die jeweilige Seite", async () => {
    const l = await listing();
    const [o] = await offer(l);
    await blocked(as(H2, "select close_service_offer($1)", [o.id]), /not_authorized/);
    expect((await as(H, "select * from close_service_offer($1)", [o.id]))[0].status).toBe("rejected");
    const [o2] = await offer(l);
    expect((await as(C, "select * from close_service_offer($1)", [o2.id]))[0].status).toBe("withdrawn");
  });
  it("die Adresse des Käufers sieht der Verkäufer vor der Annahme nicht", async () => {
    const l = await listing();
    await offer(l);
    expect(await as(H, "select * from booking_addresses")).toHaveLength(0);
    expect(await as(C, "select * from booking_addresses")).toHaveLength(1);
  });
  it("ungeprüfte oder gesperrte Käufer und ungültige Adressen werden abgelehnt", async () => {
    const l = await listing();
    await blocked(offer(l, 2500, N), /buyer_not_verified/);
    await blocked(as(C, "select make_service_offer($1,2500,null,'irgendwo','10115',null)", [l]), /Freiburg/);
    await sys("insert into account_restrictions(user_id,kind) values($1,'job_ban')", [C]);
    await blocked(offer(l), /account_restricted/);
  });
  it("Buchung mit Termin nutzt die Adresse der Kundin, auch wenn das Angebot nur ein Gebiet nennt", async () => {
    const l = await listing("fixed_price");
    const [g] = await as(C, "select * from purchase_with_schedule($1,$2,null,null,$3,$4,$5)", [l, day, ...ADDR]);
    expect(g).toMatchObject({ customer_id: C, status: "pending_helper", district: "Wiehre", source_listing_id: l });
    expect(await addressOf(g.id)).toEqual({ address: ADDR[0], postal_code: ADDR[1] });
  });
  it("Ablehnen durch den Helfer gibt genau das gebuchte Angebot wieder frei", async () => {
    const l = await listing("negotiable");
    const [g] = await as(C, "select * from purchase_service_listing($1,false,$2,$3,$4)", [l, ...ADDR]);
    expect((await sys("select status from service_listings where id=$1", [l]))[0].status).toBe("sold");
    await as(H, "select respond_to_booking($1,false)", [g.id]);
    expect((await sys("select status from service_listings where id=$1", [l]))[0].status).toBe("active");
  });
  it("Auktion: Mindestgebot, Adresse und nächster gültiger Bieter, wenn der Höchstbietende gesperrt ist", async () => {
    const l = await listing("auction");
    const place = (who: string, cents: number) => as(who, "select * from place_auction_bid($1,$2,$3,$4,$5)", [l, cents, ...ADDR]);
    await blocked(place(C, 1000), /bid_too_low:1050/);
    await blocked(place(N, 5000), /buyer_not_verified/);
    await place(C, 1500);
    await place(V, 2000);
    await blocked(as(C, "select * from end_auction_listing($1)", [l]), /auction_not_ended_yet/);
    await sys("update service_listings set auction_end_time=now()-interval '1 minute' where id=$1", [l]);
    await sys("insert into account_restrictions(user_id,kind) values($1,'job_ban')", [V]);
    await blocked(as(null, "select * from end_auction_listing($1)", [l]), /permission denied/);
    const [r] = await as(H2, "select * from end_auction_listing($1)", [l]);
    expect(r).toMatchObject({ ended: true, winner_id: C, winning_bid_cents: 1500, reserve_not_met: false });
    expect((await gigRow(r.gig_id)).customer_id).toBe(C);
  });
  it("Verkäufer können Gebote, Status und Regeln ihrer Angebote nicht direkt manipulieren", async () => {
    const l = await listing("auction");
    await as(C, "select place_auction_bid($1,1500,$2,$3,$4)", [l, ...ADDR]);
    await noEffect(as(H, "update service_listings set current_price_cents=90000 where id=$1", [l]));
    await noEffect(as(H, "update service_listings set auction_end_time=now() where id=$1", [l]));
    await noEffect(as(H, "update service_listings set status='draft' where id=$1", [l]));
    await noEffect(as(H, "delete from service_listings where id=$1", [l]));
    await blocked(as(N, "insert into service_listings(helper_id,title,service_type,listing_type,price_cents,status) values($1,'x','sonstiges','fixed_price',100,'active')", [N]));
  });
  it("Angebote dürfen keine Adresse und keine Kontaktdaten enthalten", async () => {
    await blocked(listing("fixed_price", { location: "Schwarzwaldstraße 12" }), /Adresse/);
    await blocked(listing("fixed_price", { description: "Ruf an: 0176 12345678" }), /Telefonnummern/);
    await listing("fixed_price", { description: "Rasen bis 200 m², Gartenweg 20 m lang" });
  });
});

describe("Schutz von Jugendlichen", () => {
  const chat = (who: string, a: string, b: string, gig: string | null = null) =>
    as(who, "insert into conversations(participant_a,participant_b,gig_id) values(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid),$3) returning id", [a, b, gig]);
  const say = (who: string, c: string, body: string) =>
    as(who, "insert into messages(conversation_id,sender_id,body) values($1,$2,$3) returning id", [c, who, body]);

  it("Erwachsene ohne gemeinsamen Auftrag können keinen Chat mit Jugendlichen öffnen", async () => {
    await blocked(chat(V, V, Y), /gemeinsamen Auftrag/);
    await blocked(chat(H, H, Y), /gemeinsamen Auftrag/);
    await blocked(chat(Y, V, Y), /gemeinsamen Auftrag/);
    expect(await chat(C, C, H)).toHaveLength(1);
  });
  it("mit gemeinsamem Auftrag geht der Chat, aber eine Adresse erst nach der Annahme", async () => {
    const g = await assignedGig(Y, "pending_helper", V);
    const [c] = await chat(V, V, Y, g);
    expect(await say(V, c.id, "Hallo, passt Samstag?")).toHaveLength(1);
    await blocked(say(V, c.id, "Komm in die Schwarzwaldstraße 12"), /Adresse/);
    expect(await say(V, c.id, "ruf mich an 0176 12345678")).toHaveLength(0);
    await sys("delete from gigs where id=$1", [g]);
    await blocked(say(V, c.id, "Hallo?"), /gemeinsamen Auftrag/);
  });
  it("Profile und Rollen von Jugendlichen sieht nur, wer sie sehen darf", async () => {
    const sees = async (u: string) => (await as(u, "select id from profiles where id=$1", [Y])).length + (await as(u, "select id from user_roles where user_id=$1", [Y])).length;
    expect(await sees(N)).toBe(0);
    expect(await sees(H)).toBe(0);
    for (const u of [C, V, Y, G, A]) expect(await sees(u)).toBe(2);
    expect(await as(N, "select id from profiles where id=$1", [H])).toHaveLength(1);
    await sys("insert into account_restrictions(user_id,kind) values($1,'review_hold')", [C]);
    expect(await sees(C)).toBe(0);
  });
  it("Angebote von Jugendlichen sieht ein ungeprüftes Konto nicht", async () => {
    await sys("insert into service_listings(helper_id,title,service_type,listing_type,price_cents,status) values($1,'Laub','sonstiges','fixed_price',1000,'active')", [Y]);
    expect(await as(N, "select id from service_listings")).toHaveLength(0);
    expect(await as(V, "select id from service_listings")).toHaveLength(1);
  });
  it("Preisvorschlag an Jugendliche nur nach persönlichem Abgleich", async () => {
    const [l] = await sys("insert into service_listings(helper_id,title,service_type,listing_type,price_cents,status) values($1,'Laub','sonstiges','negotiable',1000,'active') returning id", [Y]);
    await blocked(offer(l.id, 900, C), /live_check_required/);
    expect(await offer(l.id, 900, V)).toHaveLength(1);
  });
});

describe("Profile", () => {
  it("PLZ, Steuernummer und Einstellungen anderer sind nicht lesbar", async () => {
    for (const col of ["postal_code", "ust_id", "notification_prefs", "suspended_at"]) {
      await blocked(as(C, `select ${col} from profiles where id=$1`, [H]), /permission denied/);
    }
    await blocked(as(C, "select * from profile_private where id=$1", [H]).then((r) => { if (r.length === 0) throw new Error("leer"); }));
  });
  it("eine Sperre lässt sich nicht durch Löschen und Neuanlegen des Profils aufheben", async () => {
    await sys("update profiles set suspended_at=now() where id=$1", [H2]);
    await noEffect(as(H2, "delete from profiles where id=$1", [H2]));
    await blocked(as(H2, "insert into profiles(id,display_name) values($1,'Neu')", [H2]));
    await noEffect(as(H2, "update profiles set suspended_at=null where id=$1", [H2]));
    expect((await sys("select suspended_at from profiles where id=$1", [H2]))[0].suspended_at).not.toBeNull();
    await sys("update profiles set suspended_at=null where id=$1", [H2]);
  });
  it("das eigene Profil bleibt bearbeitbar", async () => {
    await as(C, "update profiles set bio='Hallo',postal_code='79104',vacation_mode=false where id=$1", [C]);
    expect((await sys("select bio,postal_code,verified_at is not null v from profiles where id=$1", [C]))[0]).toEqual({ bio: "Hallo", postal_code: "79104", v: true });
    await noEffect(as(N, "update profiles set verified_at=now() where id=$1", [N]));
    await blocked(as(N, "insert into user_roles(user_id,role) values($1,'admin')", [N]));
  });
});

describe("Meldungen und Nachweise", () => {
  const report = (who: string, whom: string, extra: Row = {}) => {
    const row = { reporter_id: who, reported_user_id: whom, reason: "sexualized_contact", details: "x", ...extra };
    const keys = Object.keys(row);
    return as(who, `insert into user_reports(${keys.join(",")}) values(${keys.map((_, i) => `$${i + 1}`).join(",")}) returning id`, Object.values(row));
  };
  const hold = async (u: string) => (await sys("select has_open_severe_report($1) h", [u]))[0].h;

  it("eine schwere Meldung ohne gemeinsamen Auftrag geht ans Team, sperrt aber niemanden automatisch", async () => {
    const [r] = await report(H2, V);
    expect((await sys("select severity,status from user_reports where id=$1", [r.id]))[0]).toEqual({ severity: "severe", status: "open" });
    expect(await hold(V)).toBe(false);
  });
  it("Beteiligte und Eltern lösen den Schutz sofort aus", async () => {
    await assignedGig(H, "assigned", C);
    await report(H, C);
    expect(await hold(C)).toBe(true);
    await assignedGig(Y, "completed", V);
    await report(G, V, { context_child_id: Y });
    expect(await hold(V)).toBe(true);
  });
  it("der Schweregrad kommt vom Grund, nicht vom Absender, und es gibt ein Tageslimit", async () => {
    const [r] = await report(H, C, { reason: "other", severity: "severe" });
    expect((await sys("select severity from user_reports where id=$1", [r.id]))[0].severity).toBe("normal");
    for (let i = 0; i < 9; i++) await report(H, C, { reason: "other" });
    await blocked(report(H, C, { reason: "other" }), /Meldungen/);
  });
  it("Meldungen überleben die Löschung beider Konten", async () => {
    const [u1, u2] = [id("9", 1), id("9", 2)];
    for (const u of [u1, u2]) await sys("insert into auth.users(id,email) values($1,$2)", [u, `${u}@test.de`]);
    await sys("insert into user_reports(reporter_id,reported_user_id,reason,severity,details) values($1,$2,'sexualized_contact','severe','Beweis')", [u1, u2]);
    await sys("delete from auth.users where id=$1", [u1]);
    expect((await sys("select reporter_id,status from user_reports where reported_user_id=$1", [u2]))[0]).toEqual({ reporter_id: null, status: "open" });
    expect(await hold(u2)).toBe(true);
    await sys("insert into account_restrictions(user_id,kind,reason) values($1,'job_ban','Test')", [u2]);
    await sys("delete from auth.users where id=$1", [u2]);
    const kinds = (await sys("select kind from legal_evidence_archive where subject_user_id=$1 order by kind", [u2])).map((k) => k.kind);
    expect(kinds).toEqual(["account_restriction", "user_report"]);
  });
  it("ein Konto, das einen Auftrag storniert hat, lässt sich löschen", async () => {
    const u = id("9", 3);
    await sys("insert into auth.users(id,email) values($1,'del@test.de')", [u]);
    const g = await postGig();
    await sys("update gigs set status='cancelled',cancelled_by=$2 where id=$1", [g, u]);
    await sys("delete from auth.users where id=$1", [u]);
    expect((await gigRow(g)).cancelled_by).toBeNull();
  });
});

describe("Rechte allgemein", () => {
  it("ohne Anmeldung ist keine Tabelle lesbar und nur get_public_settings aufrufbar", async () => {
    const tables = await sys("select table_name, privilege_type from information_schema.role_table_grants where grantee='anon' and table_schema='public'");
    expect(tables).toEqual([]);
    const fns = await sys(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace
      and has_function_privilege('anon',p.oid,'execute')
      and not exists(select 1 from pg_depend d where d.objid=p.oid and d.deptype='e') order by 1`);
    expect(fns.map((f) => f.proname)).toEqual(["get_public_settings"]);
  });
  it("angemeldete Nutzer dürfen nur die vorgesehenen Funktionen aufrufen", async () => {
    const fns = await sys(`select distinct p.proname from pg_proc p where p.pronamespace='public'::regnamespace
      and has_function_privilege('authenticated',p.oid,'execute')
      and not exists(select 1 from pg_depend d where d.objid=p.oid and d.deptype='e') order by 1`);
    expect(fns.map((f) => f.proname)).toEqual([
      "accept_negotiation", "accept_service_offer", "can_place_bid", "can_publish_listing", "can_view_gig_location", "can_view_person", "cancel_gig", "close_service_offer",
      "complete_gig_and_release", "counter_service_offer", "end_auction_listing", "get_public_settings", "has_role", "is_helper",
      "log_admin_action", "make_service_offer", "my_chat_contact_state", "my_chat_overview", "place_auction_bid", "propose_gig_date", "propose_reschedule",
      "purchase_service_listing", "purchase_with_schedule", "respond_reschedule", "respond_to_booking", "strip_unsafe_chars",
      "withdraw_reschedule",
    ]);
  });
  it("alle Tabellen haben Zeilenschutz (RLS)", async () => {
    expect(await sys("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity")).toEqual([]);
  });
  it("Registrierung geschlossen: nur noch eingeladene Eltern können ein Konto anlegen", async () => {
    await sys("update admin_settings set value='false' where key='registration_enabled'");
    try {
      expect((await as(null, "select get_public_settings() s"))[0].s).toMatchObject({ registrationEnabled: false, maintenanceMode: false });
      await blocked(sys("insert into auth.users(email) values('neu@test.de')"), /registration_closed/);
      await sys("update guardian_links set status='revoked' where child_id=$1", [Y]);
      await sys("insert into guardian_links(child_id,status,invited_email) values($1,'invited','Mama@test.de')", [Y]);
      await sys("insert into auth.users(email) values('mama@test.de')");
    } finally {
      await sys("update admin_settings set value='true' where key='registration_enabled'");
      await sys("delete from guardian_links where child_id=$1 and status='invited'", [Y]);
      await sys("update guardian_links set status='active' where child_id=$1", [Y]);
    }
  });
});
