// Eltern-Freigaben am echten Server-Code und einer echten Test-Datenbank (Sicherheits-Durchgang 26.12.2026).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb, type Row, type TestDb } from "./helpers/test-db";

const h = vi.hoisted(() => ({ t: null as any, mails: [] as any[] }));
// Kleiner Ersatz für den Supabase-Client: übersetzt die Aufrufe des Servers in SQL auf der Test-Datenbank.
vi.mock("@/integrations/supabase/client.server", () => {
  const enc = (v: any) => (v !== null && typeof v === "object" && !Array.isArray(v) ? JSON.stringify(v) : v);
  class Q {
    w: string[] = []; p: any[] = []; op = "select"; cols = "*"; body: any; ret = false; ord = ""; lim = ""; mode = "many"; conflict = "id";
    constructor(public table: string) {}
    a(v: any) { this.p.push(enc(v)); return `$${this.p.length}`; }
    select(c = "*") { if (this.op === "select") this.cols = c; else { this.ret = true; this.cols = c; } return this; }
    insert(b: any) { this.op = "insert"; this.body = b; return this; }
    upsert(b: any, o?: any) { this.op = "upsert"; this.body = b; this.conflict = o?.onConflict ?? "id"; return this; }
    update(b: any) { this.op = "update"; this.body = b; return this; }
    delete() { this.op = "delete"; return this; }
    eq(c: string, v: any) { this.w.push([c, "=", v] as any); return this; }
    neq(c: string, v: any) { this.w.push([c, "<>", v] as any); return this; }
    gt(c: string, v: any) { this.w.push([c, ">", v] as any); return this; }
    gte(c: string, v: any) { this.w.push([c, ">=", v] as any); return this; }
    lt(c: string, v: any) { this.w.push([c, "<", v] as any); return this; }
    in(c: string, v: any[]) { this.w.push([c, "in", v] as any); return this; }
    is(c: string, _v: null) { this.w.push([c, "isnull", 0] as any); return this; }
    not(c: string, _o: string, _v: null) { this.w.push([c, "notnull", 0] as any); return this; }
    or(s: string) { this.w.push([s, "or", 0] as any); return this; }
    order(c: string, o?: any) { this.ord = ` order by ${c} ${o?.ascending === false ? "desc" : "asc"}`; return this; }
    limit(n: number) { this.lim = ` limit ${n}`; return this; }
    maybeSingle() { this.mode = "maybe"; return this; }
    single() { this.mode = "one"; return this; }
    where() {
      if (!this.w.length) return "";
      return " where " + (this.w as any[]).map(([c, o, v]) =>
        o === "in" ? (v.length ? `${c} in (${v.map((x: any) => this.a(x)).join(",")})` : "false")
        : o === "isnull" ? `${c} is null` : o === "notnull" ? `${c} is not null`
        : o === "or" ? "(" + c.split(",").map((x: string) => { const [k, , ...r] = x.split("."); return `${k} = ${this.a(r.join("."))}`; }).join(" or ") + ")"
        : `${c} ${o} ${this.a(v)}`).join(" and ");
    }
    async run() {
      let sql = "";
      if (this.op === "select") sql = `select ${this.cols} from ${this.table}${this.where()}${this.ord}${this.lim}`;
      else if (this.op === "delete") sql = `delete from ${this.table}${this.where()} returning *`;
      else if (this.op === "update") {
        const set = Object.entries(this.body).map(([k, v]) => `${k}=${this.a(v)}`).join(",");
        sql = `update ${this.table} set ${set}${this.where()} returning *`;
      } else {
        const k = Object.keys(this.body);
        const vals = k.map((x) => this.a(this.body[x])).join(",");
        const up = this.op === "upsert" ? ` on conflict (${this.conflict}) do update set ${k.map((x) => `${x}=excluded.${x}`).join(",")}` : "";
        sql = `insert into ${this.table}(${k.join(",")}) values(${vals})${up} returning *`;
      }
      try {
        const rows = JSON.parse(JSON.stringify(await h.t.sys(sql, this.p)));
        for (const r of rows) if (r.birthdate) r.birthdate = r.birthdate.slice(0, 10);
        return { data: this.mode === "many" ? rows : (rows[0] ?? null), error: null };
      } catch (e: any) { return { data: null, error: Object.assign(new Error(e.message + " :: " + sql), { code: e.code }) }; }
    }
    then(a: any, b: any) { return this.run().then(a, b); }
  }
  return { supabaseAdmin: {
    from: (t: string) => new Q(t),
    rpc: async (f: string, args: Row = {}) => {
      try {
        const k = Object.keys(args);
        const r = await h.t.sys(`select ${f}(${k.map((x, i) => `${x} => $${i + 1}`).join(",")}) v`, Object.values(args));
        return { data: r[0]?.v, error: null };
      } catch (e: any) { return { data: null, error: e }; }
    },
    auth: { admin: {
      listUsers: async () => ({ data: { users: [] }, error: null }),
      getUserById: async (id: string) => { const r = await h.t.sys("select * from auth.users where id=$1", [id]); return { data: { user: r[0] ? { ...r[0], user_metadata: {} } : null }, error: null }; },
    } },
  } };
});
vi.mock("@/lib/server/notifications.server", () => ({ notifyUserByEmail: async (m: any) => { h.mails.push({ to: m.userId, subject: m.subject, html: m.html }); } }));
vi.mock("@/lib/server/email.server", async (orig) => ({ ...((await orig()) as any), sendEmail: async (m: any) => { h.mails.push(m); return { ok: true, sent: true, success: true }; } }));


const offers = () => import("../server/youth-offers.server");
const verification = () => import("../server/verification.server");
const guardian = () => import("../server/guardian.server");
const standing = () => import("../server/standing-approvals.server");

const id = (p: string, n: number) => `${p}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const V = id("c", 2), Y = id("b", 1), G = id("f", 1), F = id("f", 9);
let t: TestDb, day: string;

beforeAll(async () => {
  t = h.t = await createTestDb();
  for (const [u, m] of [[V, "v"], [Y, "y"], [G, "g"], [F, "friend"]]) await t.sys("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [u, `${m}@test.de`]);
  for (const [u, r] of [[V, "customer"], [Y, "helper_youth"]]) await t.sys("insert into user_roles(user_id,role) values($1,$2::app_role)", [u, r]);
  await t.sys("update profiles set verified_at=now(), verification_method='admin_review', postal_code='79102' where id=any($1::uuid[])", [[V, G, F]]);
  await t.sys("update profiles set verified_at=now(), verification_method='guardian_consent', postal_code='79104' where id=$1", [Y]);
  await t.sys("insert into profile_private(id,birthdate,guardian_email) values($1,(now()-interval '15 years')::date,'g@test.de')", [Y]);
  await t.sys("insert into guardian_links(child_id,guardian_user_id,status,consent_given_at,accepted_at) values($1,$2,'active',now(),now())", [Y, G]);
  await t.sys("insert into user_consents(user_id,kind,text_version) values($1,'helper_safety_info','t')", [Y]);
  await t.sys("insert into verification_results(user_id,status,method,live_checked_at) values($1,'verified','x',now())", [V]);
  day = (await t.sys("select (((date_trunc('week',now()+interval '16 days'))::date+time '10:00') at time zone 'Europe/Berlin')::text d"))[0].d;
}, 120_000);

const gig = async (extra: Row = {}) => {
  await t.db.exec("set session_replication_role=replica; update gigs set created_at=created_at-interval '3 days'; set session_replication_role=origin");
  const row: Row = { customer_id: V, title: "Rasen harken", description: "Vorderen Rasen bitte harken.", service_type: "sonstiges", budget_cents: 4000,
    address: "Teststraße " + Math.ceil(Math.random() * 900), postal_code: "79102", district: "Wiehre", scheduled_at: day, duration_minutes: 60, allowed_age_groups: ["helper_youth"], status: "open", ...extra };
  const k = Object.keys(row);
  return (await t.as(V, `insert into gigs(${k.join(",")}) values(${k.map((_, i) => `$${i + 1}`).join(",")}) returning id`, Object.values(row)))[0].id as string;
};
const reqs = (g: string) => t.sys("select id,status,documents from verification_requests where gig_id=$1 and kind='job_approval' order by created_at", [g]);
const accept = async (g: string) => {
  await t.sys("update negotiations set status='accepted' where gig_id=$1 and helper_id=$2 and status='pending'", [g, Y]);
  await t.sys("update gigs set status='pending_helper', assigned_helper_id=$2 where id=$1", [g, Y]);
};
const has = async () => (await t.sys("select has_guardian_consent($1) v", [Y]))[0].v;

const lastRequest = async (g: string) => (await reqs(g)).at(-1);
async function approvedBid(extra: Row = {}) {
  const yo = await offers();
  const g = await gig(extra);
  await yo.requestBidApproval(Y, { gigId: g, bidCents: 4000, message: null }).catch(() => {});
  const [a] = await t.sys("select * from youth_offer_approvals where gig_id=$1", [g]);
  return { g, a };
}

describe("Freigaben der Eltern", () => {
  it("nach einem Nein der Eltern wird derselbe Auftrag nicht von selbst wieder freigegeben", async () => {
    const yo = await offers();
    const ve = await verification();
    const { g, a } = await approvedBid();
    await yo.decideOfferAsGuardian(G, a.id, "approve");
    await accept(g);
    await ve.requestJobApprovalIfNeeded(g);
    await ve.decideJobApprovalAsGuardian(G, (await lastRequest(g))!.id, "revoke");
    const again = await yo.tryAutoApproveBid(Y, { gigId: g, bidCents: 4000, message: null }).catch(() => false);
    expect(again).toBeFalsy();
    await t.sys("update gigs set status='pending_helper', assigned_helper_id=$2 where id=$1", [g, Y]);
    await ve.requestJobApprovalIfNeeded(g);
    expect((await lastRequest(g))?.status).not.toBe("approved");
    await expect(t.as(Y, "select respond_to_booking($1,true)", [g])).rejects.toThrow();
  });

  it("nach einer Terminänderung zählt die alte Freigabe nicht für den neuen Termin", async () => {
    const yo = await offers();
    const ve = await verification();
    const { g, a } = await approvedBid({ scheduled_at: null, title: "Beet jäten", description: "Beet vorne." });
    await yo.decideOfferAsGuardian(G, a.id, "approve");
    await t.sys("update gigs set scheduled_at=$2 where id=$1", [g, day]);
    await accept(g);
    await ve.requestJobApprovalIfNeeded(g);
    const first = await lastRequest(g);
    if (first?.status === "pending") await ve.decideJobApprovalAsGuardian(G, first.id, "approve");
    await t.sys("update gigs set scheduled_at=scheduled_at+interval '1 day 4 hours' where id=$1", [g]);
    await ve.requestJobApprovalIfNeeded(g);
    expect((await lastRequest(g))?.status).toBe("pending");
  });

  it("wer den Auftrag vergibt, entscheidet nicht als Elternteil und bekommt keine Dauerfreigabe", async () => {
    const yo = await offers();
    const { a } = await approvedBid({ title: "Hecke gießen", description: "Bitte gießen." });
    await t.sys("update guardian_links set guardian_user_id=$2 where child_id=$1 and status='active'", [Y, V]);
    await expect(yo.decideOfferAsGuardian(V, a.id, "approve")).rejects.toThrow(/forbidden/);
    await expect(
      (await standing()).setCustomerStanding({ guardianUserId: V, childId: Y, customerId: V, acknowledgesRisky: false }),
    ).rejects.toThrow(/invalid_request/);
    await t.sys("update guardian_links set guardian_user_id=$2 where child_id=$1 and status='active'", [Y, G]);
  });

  it("eine Anfrage wird nur einmal entschieden", async () => {
    const yo = await offers();
    const { a } = await approvedBid({ title: "Laub fegen", description: "Vor dem Haus." });
    const results = await Promise.allSettled([
      yo.decideOfferAsGuardian(G, a.id, "decline"),
      yo.decideOfferAsGuardian(G, a.id, "decline"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("bei aktivem Eltern-Konto kann das Kind die Adresse für Freigaben nicht umleiten", async () => {
    const gu = await guardian();
    const ve = await verification();
    await expect(gu.changeGuardianEmail(Y, "freund@test.de")).rejects.toThrow(/already_linked/);
    const recipients = await ve.guardianRecipients(G, "freund@test.de");
    expect(recipients).toContain("g@test.de");
    expect(recipients).not.toContain("freund@test.de");
  });

  it("endet das Eltern-Konto, muss neu geprüft werden; der Einladungslink geht nicht ans Kind", async () => {
    const gu = await guardian();
    await gu.endGuardianLink(G, Y);
    expect((await t.sys("select reverification_required_at from profiles where id=$1", [Y]))[0].reverification_required_at).not.toBeNull();
    expect((await gu.createGuardianInvite(Y, "mama@test.de")).link).toBeNull();
    const own = await gu.createGuardianInvite(Y, null);
    expect(own.link).toMatch(/eltern-einladung/);
    // Ein Freund mit geprüftem Konto nimmt an: reicht allein nicht, das Team muss die Unterlagen wieder prüfen.
    await gu.acceptGuardianInvite(F, own.link!.split("/").pop()!);
    await gu.confirmGuardianConsent(F, Y);
    expect(await has()).toBe(false);
  });
});
