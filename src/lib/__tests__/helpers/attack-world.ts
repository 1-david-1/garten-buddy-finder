// Testwelt für nachgestellte Angriffe: geprüfte Kunden, Helfer, ein Kind mit Eltern-Konto, gesperrte und ungeprüfte Konten.
import { createTestDb, type Row, type TestDb } from "./test-db";
export const id = (p: string, n: number) => `${p}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const P = {
  C: id("c", 1), V: id("c", 2), H: id("a", 1), H2: id("a", 2), Y: id("b", 1), G: id("f", 1), N: id("d", 1), A: id("e", 1),
  S: id("d", 2) /* gesperrter Kunde */, B: id("d", 3) /* gesperrter Helfer */, U: id("d", 4) /* ungeprüfter Helfer */,
};
export type Who = keyof typeof P;
export const ADDR = ["Schwarzwaldstraße 12", "79102", "Wiehre"];
export async function world(youthAge = 15) {
  const t: TestDb = await createTestDb();
  const { as, sys } = t;
  for (const [k, u] of Object.entries(P)) await sys("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [u, `${k.toLowerCase()}@test.de`]);
  for (const [u, r] of [[P.C, "customer"], [P.V, "customer"], [P.S, "customer"], [P.H, "helper_adult"], [P.H2, "helper_adult"], [P.B, "helper_adult"], [P.U, "helper_adult"], [P.Y, "helper_youth"], [P.A, "admin"]])
    await sys("insert into user_roles(user_id,role) values($1,$2::app_role)", [u, r]);
  await sys("update profiles set verified_at=now(), verification_method='admin_review', postal_code='79102' where id=any($1::uuid[])", [[P.C, P.V, P.H, P.H2, P.G, P.A, P.S, P.B]]);
  await sys("update profiles set verified_at=now(), verification_method='guardian_consent', postal_code='79104' where id=$1", [P.Y]);
  await sys(`insert into profile_private(id,birthdate) values($1,(now()-interval '${youthAge} years 30 days')::date)`, [P.Y]);
  await sys("insert into guardian_links(child_id,guardian_user_id,status,consent_given_at,accepted_at) values($1,$2,'active',now(),now())", [P.Y, P.G]);
  await sys("insert into user_consents(user_id,kind,text_version) values($1,'helper_safety_info','t')", [P.Y]);
  await sys("insert into verification_results(user_id,status,method,live_checked_at) values($1,'verified','x',now()),($2,'verified','x',now()),($3,'verified','x',now())", [P.V, P.C, P.S]);
  await sys("update profiles set suspended_at=now() where id=$1", [P.S]);
  await sys("insert into account_restrictions(user_id,kind,reason) values($1,'permanent','x')", [P.B]);
  const day = (await sys("select (((date_trunc('week',now()+interval '16 days'))::date+time '10:00') at time zone 'Europe/Berlin')::text d"))[0].d as string;
  const later = (h: number, d = 0) => new Date(new Date(day).getTime() + h * 3600e3 + d * 864e5).toISOString();
  let street = 1;
  const ins = (who: string | null, table: string, row: Row) => {
    const k = Object.keys(row);
    const sql = `insert into ${table}(${k.join(",")}) values(${k.map((_, i) => `$${i + 1}`).join(",")}) returning ${["user_reports", "service_listings"].includes(table) ? "id" : "*"}`;
    return who ? as(who, sql, Object.values(row)) : sys(sql, Object.values(row));
  };
  const gig = async (who = P.C, extra: Row = {}) => (await ins(who, "gigs", {
    customer_id: who, title: "Laub harken", description: "Bitte vorne.", service_type: "sonstiges", budget_cents: 4000,
    address: `Teststraße ${street++ % 200 + 1}`, postal_code: "79102", district: "Wiehre", scheduled_at: day, duration_minutes: 60,
    allowed_age_groups: ["helper_adult"], status: "open", ...extra }))[0].id as string;
  const listing = async (who = P.H, type = "negotiable", extra: Row = {}) => (await ins(who, "service_listings", {
    helper_id: who, title: "Laub harken", description: "Ich harke.", service_type: "sonstiges", listing_type: type,
    price_cents: type === "auction" ? null : 3000, start_price_cents: type === "auction" ? 1000 : null,
    buy_now_price_cents: type === "auction" ? 9000 : null, auction_end_time: type === "auction" ? new Date(Date.now() + 864e5).toISOString() : null,
    min_bid_increment_cents: 50, location: "Freiburg", postal_code: "79110", status: "active", ...extra }))[0].id as string;
  const approve = (g: string) => sys("insert into verification_requests(user_id,gig_id,kind,status,expires_at) values($1,$2,'job_approval','approved',now()+interval '7 days')", [P.Y, g]);
  const gigRow = async (g: string) => (await sys("select * from gigs where id=$1", [g]))[0];
  return { ...t, day, later, ins, gig, listing, approve, gigRow };
}
export const err = (p: Promise<unknown>) => p.then(() => null, (e: Error) => e.message);
