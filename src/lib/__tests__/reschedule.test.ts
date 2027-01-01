// Termin verschieben: Eine Seite schlägt vor, die andere nimmt an oder lehnt ab.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./helpers/test-db";

const id = (p: string, n: number) => `${p}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const C = id("c", 1); // Kundin
const H = id("a", 1); // Helfer
const H2 = id("a", 2); // unbeteiligt
const Y = id("b", 1); // Jugendlicher mit Eltern
const G = id("f", 1); // Elternteil

let t: TestDb;
let as: TestDb["as"];
let sys: TestDb["sys"];
/** Montag in gut zwei Wochen, Ortszeit; plus Tage/Stunden */
let at: (days: number, hour: number) => Promise<string>;

beforeAll(async () => {
  t = await createTestDb();
  ({ as, sys } = t);
  for (const [u, mail] of [[C, "c"], [H, "h"], [H2, "h2"], [Y, "y"], [G, "g"]]) {
    await sys("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [u, `${mail}@test.de`]);
  }
  for (const [u, r] of [[C, "customer"], [H, "helper_adult"], [H2, "helper_adult"], [Y, "helper_youth"]]) {
    await sys("insert into user_roles(user_id,role) values($1,$2::app_role)", [u, r]);
  }
  await sys("update profiles set verified_at=now(), verification_method='admin_review', postal_code='79102' where id=any($1::uuid[])", [[C, H, H2, G]]);
  await sys("update profiles set verified_at=now(), verification_method='guardian_consent', postal_code='79104' where id=$1", [Y]);
  await sys("insert into profile_private(id,birthdate) values($1,(now()-interval '17 years')::date)", [Y]);
  await sys("insert into guardian_links(child_id,guardian_user_id,status,consent_given_at,accepted_at) values($1,$2,'active',now(),now())", [Y, G]);
  await sys("insert into verification_results(user_id,status,method,live_checked_at) values($1,'verified','x',now())", [C]);
  at = async (days, hour) =>
    new Date(
      (await sys("select (((date_trunc('week',now()+interval '16 days'))::date + $1::int + make_time($2::int,0,0)) at time zone 'Europe/Berlin')::text d", [days, hour]))[0].d,
    ).toISOString();
}, 120_000);

beforeEach(async () => {
  await sys("delete from gigs");
  await sys("delete from helper_recurring_blocks");
});

async function makeGig(helper: string | null = H, status = "assigned", hour = 10, days = 0): Promise<string> {
  if (helper === Y && status === "assigned") {
    const g = await makeGig(Y, "pending_helper", hour, days);
    await sys("insert into verification_requests(user_id,gig_id,kind,status,expires_at) values($1,$2,'job_approval','approved',now()+interval '7 days')", [Y, g]);
    await sys("update gigs set status='assigned' where id=$1", [g]);
    return g;
  }
  const [g] = await sys(
    "insert into gigs(customer_id,assigned_helper_id,title,description,service_type,budget_cents,address,postal_code,status,scheduled_at,duration_minutes) values($1,$2,'Laub harken','Laub harken','sonstiges',4000,'Teststraße 5','79102',$3::gig_status,$4,60) returning id",
    [C, helper, status, await at(days, hour)],
  );
  return g.id as string;
}
const propose = async (who: string, gig: string, when: string) =>
  (await as(who, "select * from propose_reschedule($1,$2)", [gig, when]))[0];
const respond = (who: string, proposal: string, accept: boolean) =>
  as(who, "select * from respond_reschedule($1,$2)", [proposal, accept]);
const gigRow = async (g: string) => (await sys("select * from gigs where id=$1", [g]))[0];
const iso = (v: unknown) => new Date(v as string).toISOString();
const statusOf = async (p: string) => (await sys("select status from gig_reschedule_proposals where id=$1", [p]))[0].status;
const blocked = (p: Promise<unknown>, pattern: RegExp) => expect(p).rejects.toThrow(pattern);

describe("Termin verschieben", () => {
  it("Auftraggeber schlägt vor, Helfer nimmt an: neuer Termin, Zusage bleibt", async () => {
    const g = await makeGig();
    const p = await propose(C, g, await at(1, 14));
    expect(iso((await gigRow(g)).scheduled_at)).toBe(await at(0, 10));
    await respond(H, p.id, true);
    expect(await gigRow(g)).toMatchObject({ status: "assigned" });
    expect(iso((await gigRow(g)).scheduled_at)).toBe(await at(1, 14));
    expect(await statusOf(p.id)).toBe("accepted");
  });

  it("geht auch andersherum, und Ablehnen lässt den alten Termin stehen", async () => {
    const g = await makeGig();
    const p = await propose(H, g, await at(1, 14));
    await respond(C, p.id, false);
    expect(iso((await gigRow(g)).scheduled_at)).toBe(await at(0, 10));
    expect(await statusOf(p.id)).toBe("declined");
    await blocked(respond(C, p.id, true), /proposal_outdated/);
  });

  it("niemand antwortet auf den eigenen Vorschlag, Unbeteiligte gar nicht", async () => {
    const g = await makeGig();
    const p = await propose(C, g, await at(1, 14));
    await blocked(respond(C, p.id, true), /not_authorized/);
    await blocked(respond(H2, p.id, true), /not_authorized/);
    await blocked(propose(H2, g, await at(2, 14)), /not_authorized/);
    expect(await as(H2, "select * from gig_reschedule_proposals")).toHaveLength(0);
    expect(await as(H, "select * from gig_reschedule_proposals")).toHaveLength(1);
    await blocked(as(C, "update gig_reschedule_proposals set status='accepted'"), /permission denied/);
    await blocked(as(C, "insert into gig_reschedule_proposals(gig_id,proposed_by,recipient_id,new_scheduled_at) values($1,$2,$3,now())", [g, H, C]), /permission denied/);
  });

  it("ein Gegenvorschlag ersetzt den offenen Vorschlag", async () => {
    const g = await makeGig();
    const first = await propose(C, g, await at(1, 14));
    const second = await propose(H, g, await at(2, 15));
    expect(await statusOf(first.id)).toBe("declined");
    const third = await propose(H, g, await at(3, 15));
    expect(await statusOf(second.id)).toBe("withdrawn");
    expect(await statusOf(third.id)).toBe("pending");
  });

  it("nur wer vorgeschlagen hat, kann zurückziehen", async () => {
    const g = await makeGig();
    const p = await propose(C, g, await at(1, 14));
    await blocked(as(H, "select withdraw_reschedule($1)", [p.id]), /not_authorized/);
    await as(C, "select withdraw_reschedule($1)", [p.id]);
    await blocked(respond(H, p.id, true), /proposal_outdated/);
  });

  it("keine Vorschläge für die Vergangenheit, denselben Termin, offene oder abgesagte Aufträge", async () => {
    const g = await makeGig();
    await blocked(propose(C, g, new Date(Date.now() + 3600_000).toISOString()), /scheduled_too_soon/);
    await blocked(propose(C, g, await at(0, 10)), /same_date/);
    const open = await makeGig(null, "open", 10, 1);
    await blocked(propose(C, open, await at(1, 14)), /reschedule_not_possible/);
    const gone = await makeGig(H, "cancelled", 10, 2);
    await blocked(propose(C, gone, await at(1, 14)), /reschedule_not_possible/);
  });

  it("der Helfer darf zur neuen Zeit nichts anderes vorhaben", async () => {
    const g = await makeGig();
    await makeGig(H, "assigned", 14, 1);
    await blocked(propose(C, g, await at(1, 14)), /helper_not_available/);
    const p = await propose(C, g, await at(2, 14));
    await makeGig(H, "assigned", 14, 2); // inzwischen vergeben
    await blocked(respond(H, p.id, true), /helper_not_available/);
  });

  it("die Sperrzeiten des Helfers gelten", async () => {
    const g = await makeGig();
    await sys("insert into helper_recurring_blocks(helper_id,weekday,start_time,end_time) values($1,2,'13:00','17:00')", [H]);
    await blocked(propose(C, g, await at(1, 14)), /nicht verfügbar/);
  });

  it("Jugendschutz gilt schon beim Vorschlagen; nach der Annahme müssen die Eltern neu freigeben", async () => {
    const g = await makeGig(Y, "assigned", 15);
    await blocked(propose(C, g, await at(1, 20)), /zwischen 08:00 und 18:00/);
    await blocked(propose(C, g, await at(6, 10)), /sonntags/);
    const p = await propose(C, g, await at(1, 14));
    expect((await gigRow(g)).status).toBe("assigned"); // der Vorschlag allein ändert nichts
    await respond(Y, p.id, true);
    expect((await gigRow(g)).status).toBe("pending_helper");
    expect((await sys("select status from verification_requests where gig_id=$1", [g]))[0].status).toBe("cancelled");
  });

  it("Gegenvorschlag auf eine Buchungsanfrage: mit der Annahme steht der Auftrag", async () => {
    const g = await makeGig(H, "pending_helper");
    const p = await propose(H, g, await at(1, 14));
    await respond(C, p.id, true);
    expect((await gigRow(g)).status).toBe("assigned");
  });

  it("Absagen oder ein anderer Termin erledigen den offenen Vorschlag", async () => {
    const g = await makeGig();
    const p = await propose(C, g, await at(1, 14));
    await as(H, "select cancel_gig($1,'krank')", [g]);
    expect(await statusOf(p.id)).toBe("withdrawn");
  });

  it("nach einer Blockierung geht nichts mehr", async () => {
    const g = await makeGig();
    const p = await propose(C, g, await at(1, 14));
    await sys("insert into user_blocks(blocker_id,blocked_id) values($1,$2)", [H, C]);
    await blocked(respond(H, p.id, true), /reschedule_not_possible/);
    await sys("delete from user_blocks");
  });
});
