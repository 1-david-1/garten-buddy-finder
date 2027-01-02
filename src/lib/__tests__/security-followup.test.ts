// Lücken aus dem Sicherheits-Durchgang vom 26.12.2026: jeder Angriff wird nachgestellt und muss scheitern,
// die normalen Abläufe daneben müssen weiter gehen. Migration: 20261226180321_security_followup.sql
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
  day = (await sys("select (((date_trunc('week',now()+interval '16 days'))::date+time '16:00') at time zone 'Europe/Berlin')::text d"))[0].d;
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
const later = (hours: number, days = 0) => new Date(new Date(day).getTime() + hours * 3600e3 + days * 864e5).toISOString();
const request = (extra: Row = {}, who = V, helper = H) =>
  postGig(who, "Anfrage", { status: "pending_helper", assigned_helper_id: helper, ...extra });
const listingStatus = async (l: string) => (await sys("select status from service_listings where id=$1", [l]))[0].status;
const cancel = (who: string, g: string, reason = "Keine Zeit") => as(who, "select * from cancel_gig($1,$2)", [g, reason]);

describe("Aufträge direkt anlegen", () => {
  it("normale Anfrage und normale Ausschreibung gehen", async () => {
    await postGig();
    await request();
  });

  it("Dauer nur zwischen 1 und 720 Minuten", async () => {
    await blocked(postGig(C, "Rasen", { duration_minutes: -600 }), /gigs_duration_range/);
    await blocked(postGig(C, "Rasen", { duration_minutes: 500_000 }), /gigs_duration_range/);
  });

  it("Jugendliche ohne aktives Eltern-Konto sind auch direkt nicht buchbar", async () => {
    await request({ allowed_age_groups: ["helper_youth"] }, V, Y);
    await sys("delete from gigs");
    await sys("update guardian_links set paused_at=now() where child_id=$1", [Y]);
    await blocked(request({}, V, Y), /youth_booking_not_possible|helper_not_bookable/);
    await sys("update guardian_links set paused_at=null, status='revoked' where child_id=$1", [Y]);
    await blocked(request({}, V, Y), /youth_booking_not_possible|helper_not_bookable/);
    await sys("update guardian_links set status='active' where child_id=$1", [Y]);
  });

  it("Eltern beauftragen nicht das eigene Kind, Jugendliche vergeben keine Aufträge", async () => {
    await sys("insert into user_roles(user_id,role) values($1,'customer')", [G]);
    await sys("insert into verification_results(user_id,status,method,live_checked_at) values($1,'verified','x',now())", [G]);
    await blocked(request({}, G, Y), /guardian_cannot_book_own_child/);
    await sys("delete from verification_results where user_id=$1", [G]);
    await sys("delete from user_roles where user_id=$1", [G]);
    await blocked(postGig(Y), /Jugend-Konto/);
  });

  it("nur Helfer, nur ihr eigenes Angebot, kein HTML, kein Kontakt im Stadtteil, Termin im Rahmen", async () => {
    const foreign = await listing("negotiable", {}, H2);
    await blocked(request({}, V, C), /helper_not_bookable/);
    await blocked(request({ source_listing_id: foreign }), /listing_not_found/);
    await blocked(postGig(C, "<a href=x>Rasen</a>"), /spitzen Klammern/);
    await blocked(postGig(C, "Rasen", { district: "0761 123456" }), /Stadtteil/);
    await blocked(request({ description: "Bitte zu Schwarzwaldstraße 12 kommen" }), /genaue Adresse/);
    await blocked(postGig(C, "Rasen", { scheduled_at: later(0, 500) }), /date_too_far/);
  });

  it("höchstens 20 Anfragen je Stunde", async () => {
    for (let i = 0; i < 20; i++) await request({ scheduled_at: later(0, i) }, V, i % 2 ? H : H2);
    await blocked(request({ scheduled_at: later(0, 30) }), /too_many_requests/);
  });

  it("ein Konto hat höchstens eine Rolle neben Admin", async () => {
    await blocked(sys("insert into user_roles(user_id,role) values($1,'helper_adult')", [C]), /user_roles_one_app_role/);
    await sys("insert into user_roles(user_id,role) values($1,'admin')", [H2]);
    await sys("delete from user_roles where user_id=$1 and role='admin'", [H2]);
  });
});

describe("Termine", () => {
  const accept = (g: string, expected?: string | null, who = H) =>
    expected === undefined
      ? as(who, "select * from respond_to_booking($1,true)", [g])
      : as(who, "select * from respond_to_booking($1,true,$2)", [g, expected]);

  it("keine zweite Buchung zur selben Zeit, mit Puffer", async () => {
    await assignedGig();
    await blocked(request(), /helper_not_available/);
    await blocked(request({ scheduled_at: later(1.25) }), /helper_not_available/);
    await request({ scheduled_at: later(2) });
  });

  it("auch nicht, wenn zwei vereinbarte Aufträge nacheinander zugesagt werden", async () => {
    // Der Server trägt nach einem angenommenen Gebot ein, zugesagt wird danach vom Helfer.
    const first = await assignedGig(H, "pending_helper");
    const second = await assignedGig(H, "pending_helper", V);
    await accept(first);
    await blocked(accept(second), /helper_not_available/);
    expect((await gigRow(second)).status).toBe("pending_helper");
  });

  it("Zusagen gilt nur für den angezeigten Termin", async () => {
    const g = await request();
    await as(V, "select propose_gig_date($1,$2)", [g, later(3)]);
    await blocked(accept(g, day), /date_changed/);
    await accept(g, later(3));
    expect((await gigRow(g)).status).toBe("assigned");
  });

  it("die bisherige App (ohne Termin) kann weiter zusagen", async () => {
    const g = await request();
    await accept(g);
    expect((await gigRow(g)).status).toBe("assigned");
  });

  it("kein Termin in der nächsten Stunde und keiner nach einer Blockierung", async () => {
    const g = await request();
    await blocked(as(V, "select propose_gig_date($1,$2)", [g, new Date(Date.now() + 3600e3).toISOString()]), /scheduled_too_soon/);
    await as(H, "insert into user_blocks(blocker_id,blocked_id) values($1,$2)", [H, V]);
    await blocked(as(V, "select propose_gig_date($1,$2)", [g, later(3)]), /reschedule_not_possible|gig_already_accepted/);
    await sys("delete from user_blocks");
  });
});

describe("Freigabe der Eltern", () => {
  it("erlischt, sobald der Auftrag nicht mehr beim Kind liegt", async () => {
    const g = await request({ allowed_age_groups: ["helper_youth"] }, V, Y);
    await sys("insert into verification_requests(user_id,gig_id,kind,status,expires_at) values($1,$2,'job_approval','approved',now()+interval '7 days')", [Y, g]);
    await sys("update gigs set status='open', assigned_helper_id=null where id=$1", [g]);
    expect((await sys("select status from verification_requests where gig_id=$1", [g]))[0].status).toBe("cancelled");
  });
});

describe("Stornieren und Abschließen", () => {
  const buy = async (l: string, who = V) =>
    (await as(who, "select * from purchase_service_listing($1,false,$2,$3,$4)", [l, ...ADDR]))[0].id as string;

  it("ein verkauftes Angebot wird nur durch den eigenen Auftrag wieder frei", async () => {
    const l = await listing("negotiable");
    const sold = await buy(l);
    await as(H, "select respond_to_booking($1,true)", [sold]);
    // Fremder Auftrag mit demselben Angebot oder demselben Titel
    const other = await request({ source_listing_id: l, scheduled_at: later(5) }, C);
    await cancel(C, other);
    expect(await listingStatus(l)).toBe("sold");
    const sameTitle = await postGig(C, "Laub harken", { status: "pending_helper", assigned_helper_id: H, scheduled_at: later(5) });
    await cancel(C, sameTitle);
    expect(await listingStatus(l)).toBe("sold");
    await cancel(V, sold);
    expect(await listingStatus(l)).toBe("active");
  });

  it("nicht vor dem Termin abschließen", async () => {
    const g = await assignedGig();
    await blocked(as(C, "select complete_gig_and_release($1)", [g]), /noch nicht begonnen/);
    await sys("update gigs set scheduled_at=now()-interval '2 hours' where id=$1", [g]);
    await as(C, "select complete_gig_and_release($1)", [g]);
    expect((await gigRow(g)).status).toBe("completed");
  });

  it("Kontaktdaten im Grund werden entfernt, die Absage selbst klappt", async () => {
    const g = await assignedGig();
    await cancel(C, g, "Ruf mich an: 0761 1234567");
    expect(await gigRow(g)).toMatchObject({ status: "cancelled", cancellation_reason: "Text entfernt, weil er Kontaktdaten enthielt." });
  });
});

describe("Texte und Bilder", () => {
  it("keine Kontaktdaten im Profil", async () => {
    await blocked(as(H, "update profiles set bio='Ruf an: 0761 1234567' where id=$1", [H]), /Telefonnummern/);
    await blocked(as(H, "update profiles set business_name='info@firma.de' where id=$1", [H]), /Telefonnummern/);
    expect(await as(H, "update profiles set bio='Ich mähe gern Rasen.' where id=$1", [H])).toHaveLength(1);
  });

  it("keine Kontaktdaten in der Nachricht zum Gebot", async () => {
    const g = await postGig();
    await blocked(bid(g, H, { message: "Schreib an max@web.de" }), /Kontaktdaten/);
    await bid(g, H, { message: "Ich habe Samstag Zeit." });
  });

  it("Angebotsfotos nur aus dem eigenen Ordner", async () => {
    const base = "https://ntmxryfntvobwtjvwysg.supabase.co/storage/v1/object/public/listing-photos";
    await blocked(listing("negotiable", { photos: ["https://boese.example/x.jpg"] }), /anderen Seiten/);
    await blocked(listing("negotiable", { photos: [`${base}/${H2}/abc/x.jpg`] }), /anderen Seiten/);
    await blocked(listing("negotiable", { photos: [`${base}/${H}/../${H2}/x.jpg`] }), /anderen Seiten/);
    const own = `${base}/${H}/0b0e6f0e-1111-4222-8333-444455556666/0b0e6f0e-1111-4222-8333-444455556666.jpg`;
    const l = await listing("negotiable", { photos: [own] });
    await blocked(as(H, "update service_listings set photos=$2 where id=$1", [l, ["https://boese.example/x.jpg"]]), /anderen Seiten/);
    expect(await as(H, "update service_listings set title='Laub weg' where id=$1", [l])).toHaveLength(1);
  });

  it("der Betreff eines Chats ist gesperrt", async () => {
    const g = await assignedGig();
    await blocked(
      as(C, "insert into conversations(participant_a,participant_b,gig_id,subject) values(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid),$3,'0761 1234567')", [C, H, g]),
      /permission denied/,
    );
    expect(await as(C, "insert into conversations(participant_a,participant_b,gig_id) values(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid),$3) returning id", [C, H, g])).toHaveLength(1);
  });
});

describe("Blockierungen und Einblick", () => {
  it("von den Eltern gesetzte Blockierungen hebt das Kind nicht auf", async () => {
    await sys("insert into user_blocks(blocker_id,blocked_id,locked) values($1,$2,true)", [Y, C]);
    await noEffect(as(Y, "delete from user_blocks where blocker_id=$1", [Y]));
    await blocked(as(Y, "update user_blocks set locked=false where blocker_id=$1", [Y]));
    await blocked(as(Y, "insert into user_blocks(blocker_id,blocked_id,locked) values($1,$2,true)", [Y, V]), /permission denied/);
    await sys("delete from user_blocks");
    await as(Y, "insert into user_blocks(blocker_id,blocked_id) values($1,$2)", [Y, V]);
    expect(await as(Y, "delete from user_blocks where blocker_id=$1", [Y])).toHaveLength(1);
  });

  it("interne Notizen und Zeitpunkte von Einwilligungen", async () => {
    await sys("insert into account_restrictions(user_id,kind,reason) values($1,'job_ban','interne Notiz')", [H]);
    await blocked(as(H, "select reason from account_restrictions"), /permission denied/);
    expect(await as(H, "select id, kind, created_at, lifted_at from account_restrictions")).toHaveLength(1);
    await blocked(as(C, "insert into user_consents(user_id,kind,text_version,accepted_at) values($1,'customer_child_protection_rules','1','2020-01-01')", [C]), /permission denied/);
    expect(await as(C, "insert into user_consents(user_id,kind,text_version) values($1,'customer_child_protection_rules','1')", [C])).toHaveLength(1);
  });

  it("fremde Rollen verrät has_role nicht, die eigene schon", async () => {
    const role = async (who: string, target: string, r: string) => (await as(who, "select has_role($1,$2::app_role) v", [target, r]))[0].v;
    expect(await role(C, Y, "helper_youth")).toBe(false);
    expect(await role(C, A, "admin")).toBe(false);
    expect(await role(C, C, "customer")).toBe(true);
    expect((await sys("select has_role($1,'helper_youth') v", [Y]))[0].v).toBe(true);
    // Regeln der Datenbank fragen weiter für alle
    expect((await as(A, "select id from profiles where id=$1", [Y]))).toHaveLength(1);
  });

  it("Jugendliche ohne gültige Zustimmung sind für fremde Kunden unsichtbar", async () => {
    const seen = () => as(V, "select id from profiles where id=$1", [Y]);
    expect(await seen()).toHaveLength(1);
    await sys("update guardian_links set status='revoked' where child_id=$1", [Y]);
    expect(await seen()).toHaveLength(0);
    await sys("update guardian_links set status='active' where child_id=$1", [Y]);
  });

  it("Speicher: niemand listet fremde Fotoordner auf", async () => {
    const [p] = await sys("select roles::text r, qual from pg_policies where schemaname='storage' and tablename='objects' and cmd='SELECT' and qual like '%listing-photos%'");
    expect(p.r).toContain("authenticated");
    expect(p.qual).toContain("auth.uid()");
  });
});
