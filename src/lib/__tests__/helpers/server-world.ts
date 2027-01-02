/* eslint-disable @typescript-eslint/no-explicit-any */
// Supabase-Ersatz auf der echten Test-Datenbank, mit einstellbaren Fehlern und Zwischenschritten.
import type { TestDb } from "./test-db";
export const S = {
  t: null as unknown as TestDb,
  mails: [] as any[],
  ctx: null as any,
  /** liefert true, wenn diese Abfrage einen Datenbankfehler melden soll */
  fail: null as null | ((q: Q) => boolean),
  /** läuft vor jeder Abfrage (für gleichzeitige Anfragen) */
  before: null as null | ((q: Q) => Promise<void>),
};
const enc = (v: any) => (v !== null && typeof v === "object" && !Array.isArray(v) ? JSON.stringify(v) : v);
export class Q {
  w: any[] = []; p: any[] = []; op = "select"; cols = "*"; body: any; ord = ""; lim = ""; mode = "many"; conflict = "id"; count = false; back = false; ret = "id";
  constructor(public table: string, private run: (sql: string, p: any[]) => Promise<any[]>, public server: boolean) {}
  a(v: any) { this.p.push(enc(v)); return `$${this.p.length}`; }
  select(c = "*", o?: any) { if (this.op === "select") { this.cols = c; if (o?.count) this.count = true; } else { this.back = true; if (c !== "*") this.ret = c; } return this; }
  insert(b: any) { this.op = "insert"; this.body = b; return this; }
  upsert(b: any, o?: any) { this.op = "upsert"; this.body = b; this.conflict = o?.onConflict ?? "id"; return this; }
  update(b: any) { this.op = "update"; this.body = b; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: any) { this.w.push([c, "=", v]); return this; }
  neq(c: string, v: any) { this.w.push([c, "<>", v]); return this; }
  gt(c: string, v: any) { this.w.push([c, ">", v]); return this; }
  gte(c: string, v: any) { this.w.push([c, ">=", v]); return this; }
  lt(c: string, v: any) { this.w.push([c, "<", v]); return this; }
  lte(c: string, v: any) { this.w.push([c, "<=", v]); return this; }
  in(c: string, v: any[]) { this.w.push([c, "in", v]); return this; }
  is(c: string, _v: null) { this.w.push([c, "isnull", 0]); return this; }
  not(c: string, _o: string, _v: null) { this.w.push([c, "notnull", 0]); return this; }
  or(s: string) { this.w.push([s, "or", 0]); return this; }
  order(c: string, o?: any) { this.ord += `${this.ord ? "," : " order by"} ${c} ${o?.ascending === false ? "desc" : "asc"}`; return this; }
  range(from: number, to: number) { this.lim = ` limit ${to - from + 1} offset ${from}`; return this; }
  limit(n: number) { this.lim = ` limit ${n}`; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  single() { this.mode = "one"; return this; }
  where() {
    if (!this.w.length) return "";
    return " where " + this.w.map(([c, o, v]) =>
      o === "in" ? (v.length ? `${c} in (${v.map((x: any) => this.a(x)).join(",")})` : "false")
      : o === "isnull" ? `${c} is null` : o === "notnull" ? `${c} is not null`
      : o === "or" ? "(" + c.split(",").map((x: string) => { const [k, , ...r] = x.split("."); return `${k} = ${this.a(r.join("."))}`; }).join(" or ") + ")"
      : `${c} ${o} ${this.a(v)}`).join(" and ");
  }
  async exec() {
    if (S.before) await S.before(this);
    if (S.fail?.(this)) return { data: null, count: null, error: Object.assign(new Error("connection terminated"), { code: "57P01" }) };
    let sql = "";
    if (this.op === "select") {
      const cols = this.cols.includes("gigs (") ? "t.*, (select row_to_json(g) from gigs g where g.id = t.gig_id) gigs"
        : this.cols.replace("reviews(id, direction)", "(select coalesce(json_agg(r), '[]') from reviews r where r.gig_id = t.id) reviews");
      sql = `select ${cols} from ${this.table} t${this.where()}${this.ord}${this.lim}`;
    } else if (this.op === "delete") sql = `delete from ${this.table}${this.where()}${this.server ? " returning *" : this.back ? ` returning ${this.ret}` : ""}`;
    else if (this.op === "update") {
      const set = Object.entries(this.body).map(([k, v]) => `${k}=${this.a(v)}`).join(",");
      sql = `update ${this.table} set ${set}${this.where()}${this.server ? " returning *" : this.back ? ` returning ${this.ret}` : ""}`;
    } else {
      const k = Object.keys(this.body);
      const up = this.op === "upsert" ? ` on conflict (${this.conflict}) do update set ${k.map((x) => `${x}=excluded.${x}`).join(",")}` : "";
      sql = `insert into ${this.table}(${k.join(",")}) values(${k.map((x) => this.a(this.body[x])).join(",")})${up}${this.server ? " returning *" : this.back ? ` returning ${this.ret}` : ""}`;
    }
    try {
      const rows = JSON.parse(JSON.stringify(await this.run(sql, this.p)));
      for (const r of rows) if (r.birthdate) r.birthdate = r.birthdate.slice(0, 10);
      if (this.mode !== "many" && rows.length > 1) return { data: null, count: null, error: Object.assign(new Error("multiple rows"), { code: "PGRST116" }) };
      return { data: this.mode === "many" ? rows : (rows[0] ?? null), count: rows.length, error: null };
    } catch (e: any) { return { data: null, count: null, error: Object.assign(new Error(e.message), { code: e.code }) }; }
  }
  then(a: any, b: any) { return this.exec().then(a, b); }
}
/** Funktionen mit RETURNS TABLE liefern wie bei Supabase Zeilen als Objekte. */
const TABLES = new Set(["end_auction_listing"]);
const rpcOn = (run: (sql: string, p: any[]) => Promise<any[]>) => async (f: string, args: any = {}) => {
  try {
    const k = Object.keys(args);
    const call = `${f}(${k.map((x, i) => `${x} => $${i + 1}`).join(",")})`;
    if (TABLES.has(f)) return { data: await run(`select * from ${call}`, k.map((x) => enc(args[x]))), error: null };
    const r = await run(`select ${call} v`, k.map((x) => enc(args[x])));
    return { data: r[0]?.v, error: null };
  } catch (e: any) { return { data: null, error: e }; }
};
/** Dateispeicher: Pfad -> Zeitpunkt, je Bucket; list() wie bei Supabase nur eine Ebene. */
export const files: Record<string, Map<string, string>> = { "listing-photos": new Map(), "verification-docs": new Map() };
const bucket = (name: string) => ({
  list: async (prefix: string) => {
    const depth = prefix ? prefix.split("/").length : 0;
    const out = new Map<string, any>();
    for (const [path, created] of files[name]) {
      if (prefix && !path.startsWith(prefix + "/")) continue;
      const parts = path.split("/");
      const isFile = parts.length === depth + 1;
      out.set(parts[depth], { name: parts[depth], id: isFile ? "x" : null, created_at: isFile ? created : null });
    }
    return { data: [...out.values()], error: null };
  },
  createSignedUrl: async (path: string) =>
    files[name].has(path) ? { data: { signedUrl: `https://test/${path}` }, error: null } : { data: null, error: new Error("not found") },
  remove: async (paths: string[]) => { paths.forEach((p) => files[name].delete(p)); return { data: [], error: null }; },
});
const sys = (sql: string, p: any[]) => S.t.sys(sql, p);
export const supabaseAdmin: any = {
  from: (t: string) => new Q(t, sys, true),
  rpc: rpcOn(sys),
  storage: { from: bucket },
  auth: { admin: {
    listUsers: async () => ({ data: { users: [] }, error: null }),
    getUserById: async (id: string) => { const r = await S.t.sys("select * from auth.users where id=$1", [id]); return { data: { user: r[0] ? { ...r[0], user_metadata: {} } : null }, error: null }; },
    deleteUser: async (id: string) => { await S.t.sys("delete from auth.users where id=$1", [id]); return { error: null }; },
  } },
};
/** Client mit den Rechten einer angemeldeten Person (RLS greift). */
export const clientFor = (user: string, aal?: "aal1" | "aal2"): any => {
  const run = (sql: string, p: any[]) => S.t.as(user, sql, p, aal);
  return { from: (t: string) => new Q(t, run, false), rpc: rpcOn(run) };
};
export const login = (user: string, aal: "aal1" | "aal2" = user === P.A || user === P.A2 ? "aal2" : "aal1") => {
  S.ctx = { supabase: clientFor(user, aal), userId: user, claims: { sub: user, aal } };
};
/** createServerFn/createMiddleware so ersetzt, dass der echte Handler mit S.ctx läuft. */
export const startMock = () => ({
  createServerFn: () => {
    let val = (x: unknown) => x;
    const c: any = { middleware: () => c, validator: (f: any) => ((val = f), c), handler: (h: any) => async (a: any = {}) => h({ data: val(a.data), context: S.ctx }) };
    return c;
  },
  createMiddleware: () => { const c: any = { middleware: () => c, client: () => c, validator: () => c, server: (f: any) => ({ run: f }) }; return c; },
});
export const id = (p: string, n: number) => `${p}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const P = { C: id("c", 1), V: id("c", 2), H: id("a", 1), Y: id("b", 1), G: id("f", 1), N: id("d", 1), A: id("e", 1), A2: id("e", 2) };
export async function seed(t: TestDb) {
  S.t = t;
  const { C, V, H, Y, G, N, A, A2 } = P;
  for (const [u, m] of Object.entries({ [C]: "c", [V]: "v", [H]: "h", [Y]: "y", [G]: "g", [N]: "n", [A]: "a", [A2]: "a2" }))
    await t.sys("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [u, `${m}@test.de`]);
  for (const [u, r] of [[C, "customer"], [V, "customer"], [H, "helper_adult"], [Y, "helper_youth"], [A, "admin"], [A2, "admin"]])
    await t.sys("insert into user_roles(user_id,role) values($1,$2::app_role)", [u, r]);
  await t.sys("update profiles set verified_at=now(), verification_method='admin_review' where id=any($1::uuid[])", [[C, V, H, G, A, A2]]);
  await t.sys("update profiles set verified_at=now(), verification_method='guardian_consent' where id=$1", [Y]);
  await t.sys("insert into profile_private(id,birthdate) values($1,(now()-interval '15 years')::date)", [Y]);
  await t.sys("insert into guardian_links(child_id,guardian_user_id,status,consent_given_at,accepted_at) values($1,$2,'active',now(),now())", [Y, G]);
  await t.sys("insert into user_consents(user_id,kind,text_version) values($1,'helper_safety_info','t')", [Y]);
  await t.sys("insert into verification_results(user_id,status,method,live_checked_at) values($1,'verified','x',now())", [V]);
  return (await t.sys("select (((date_trunc('week',now()+interval '16 days'))::date+time '16:00') at time zone 'Europe/Berlin')::text d"))[0].d as string;
}
let n = 1;
export async function gig(owner: string, day: string, extra: any = {}) {
  await S.t.db.exec("set session_replication_role=replica; update gigs set created_at=created_at-interval '3 days'; set session_replication_role=origin");
  const row: any = { customer_id: owner, title: `Rasen harken ${n}`, description: "Vorderen Rasen bitte harken.", service_type: "sonstiges", budget_cents: 4000,
    address: `Teststraße ${n++}`, postal_code: "79102", district: "Wiehre", scheduled_at: day, duration_minutes: 60, allowed_age_groups: ["helper_adult"], status: "open", ...extra };
  const k = Object.keys(row);
  return (await S.t.as(owner, `insert into gigs(${k.join(",")}) values(${k.map((_, i) => `$${i + 1}`).join(",")}) returning id`, Object.values(row)))[0].id as string;
}
