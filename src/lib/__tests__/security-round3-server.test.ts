/* eslint-disable @typescript-eslint/no-explicit-any */
// Sicherheitsprüfung 3 vom 26.12.2026: nachgestellte Angriffe auf den Server-Teil, mit echter Test-Datenbank. Grün = der Angriff scheitert.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { P, S, files, gig, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/server/rate-limit.server", () => ({ enforceUserRateLimit: async () => {}, enforceIpRateLimit: async () => {} }));
vi.mock("@/lib/server/notifications.server", async () => {
  const m = await import("./helpers/server-world");
  return { notifyUserByEmail: async (x: any) => void m.S.mails.push({ to: x.userId, subject: x.subject }) };
});
vi.mock("@/lib/server/email.server", async (orig) => {
  const m = await import("./helpers/server-world");
  return { ...((await orig()) as any), sendEmail: async (x: any) => (m.S.mails.push(x), { ok: true }) };
});

const { C, V, Y, G, N, A, A2 } = P;
let t: TestDb, day: string;
// Jeder Bereich bekommt seine eigene Datenbank, sonst hängt ein Ergebnis vom Test davor ab.
const fresh = () => beforeAll(async () => { t = await createTestDb(); day = await seed(t); }, 120_000);
beforeEach(() => { S.mails.length = 0; S.fail = null; S.before = null; });

const offers = () => import("../server/youth-offers.server");
const createBid = async (data: any) => (await import("../negotiations.functions")).createBid({ data } as any);
const youthGig = (extra: any = {}, who = V) => gig(who, day, { allowed_age_groups: ["helper_youth"], ...extra });
const pendingBid = async (g: string) => {
  await (await offers()).requestBidApproval(Y, { gigId: g, bidCents: 4000, message: null }).catch(() => {});
  return (await t.sys("select id from youth_offer_approvals where gig_id=$1", [g]))[0]?.id as string;
};

describe("Gebote Jugendlicher", () => {
  fresh();
  it("nicht auf Aufträge für Erwachsene und nicht an Kunden ohne persönlichen Abgleich", async () => {
    login(Y);
    for (const g of [await gig(V, day), await youthGig({}, C)]) {
      await createBid({ gigId: g, bidCents: 4000, message: "Ich habe Zeit." }).catch(() => {});
      expect(await t.sys("select 1 from youth_offer_approvals where gig_id=$1", [g])).toHaveLength(0);
      expect(await t.sys("select 1 from negotiations where gig_id=$1", [g])).toHaveLength(0);
    }
  });
  it("Gegenprobe: ein erlaubtes Gebot geht nach dem Ja der Eltern raus", async () => {
    const g = await youthGig();
    expect(await (await offers()).decideOfferAsGuardian(G, await pendingBid(g), "approve")).toEqual({ state: "approved" });
    expect(await t.sys("select 1 from negotiations where gig_id=$1 and helper_id=$2", [g, Y])).toHaveLength(1);
  });
  it("mit Auftragssperre geht kein Gebot raus", async () => {
    await t.sys("insert into guardian_standing_approvals(guardian_user_id,child_id,scope,customer_id,acknowledges_risky) values($1,$2,'customer',$3,false)", [G, Y, V]);
    await t.sys("insert into account_restrictions(user_id,kind,source) values($1,'job_ban','team')", [Y]);
    const g = await youthGig();
    login(Y);
    await createBid({ gigId: g, bidCents: 4000 }).catch(() => {});
    expect(await t.sys("select 1 from negotiations where gig_id=$1", [g])).toHaveLength(0);
    await t.sys("delete from account_restrictions");
  });
  it("blockieren die Eltern einen Kunden, endet auch „immer erlauben“", async () => {
    login(G);
    await (await import("../safety.functions")).blockUser({ data: { userId: V, block: true, onBehalfOfChildId: Y } } as any);
    expect(await t.sys("select 1 from guardian_standing_approvals where customer_id=$1 and revoked_at is null", [V])).toHaveLength(0);
    const g = await youthGig();
    login(Y);
    await createBid({ gigId: g, bidCents: 4000, message: "Treffen wir uns?" }).catch(() => {});
    expect(await t.sys("select 1 from negotiations where gig_id=$1", [g])).toHaveLength(0);
    expect(S.mails.some((m) => m.to === V)).toBe(false);
  });
  it("wird der Kunde nach der Anfrage blockiert, geht das Gebot nicht mehr raus und die Anfrage bleibt offen", async () => {
    await t.sys("delete from user_blocks");
    const g = await youthGig();
    const a = await pendingBid(g);
    await t.sys("insert into user_blocks(blocker_id,blocked_id,locked) values($1,$2,true)", [Y, V]);
    await expect((await offers()).decideOfferAsGuardian(G, a, "approve")).rejects.toThrow(/bid_not_allowed/);
    expect((await t.sys("select status from youth_offer_approvals where id=$1", [a]))[0].status).toBe("pending");
    expect(await t.sys("select 1 from negotiations where gig_id=$1", [g])).toHaveLength(0);
    await t.sys("delete from user_blocks");
  });
});

describe("Freigabe von Angeboten", () => {
  fresh();
  const draft = async () => {
    const [l] = await t.sys("insert into service_listings(helper_id,title,description,service_type,listing_type,price_cents,status,location,postal_code,photos) values($1,'Laub harken','Ich harke','sonstiges','fixed_price',1500,'draft','Freiburg','79104','{}') returning id", [Y]);
    await (await offers()).ensureListingApproval(Y, l.id).catch(() => {});
    return { l: l.id as string, a: (await t.sys("select id from youth_offer_approvals where listing_id=$1", [l.id]))[0].id as string };
  };
  it("ein unverändertes Angebot lässt sich freigeben, ein geändertes nicht", async () => {
    const same = await draft();
    expect(await (await offers()).decideOfferAsGuardian(G, same.a, "approve")).toEqual({ state: "approved" });
    const changed = await draft();
    // Trigger umgangen: geprüft wird der Vergleich im Server
    await t.db.exec(`set session_replication_role=replica; update service_listings set price_cents=9900 where id='${changed.l}'; set session_replication_role=origin`);
    await expect((await offers()).decideOfferAsGuardian(G, changed.a, "approve")).rejects.toThrow(/offer_changed/);
  });
});

describe("Gleichzeitige Anfragen", () => {
  fresh();
  it("Nein des einen und Ja des anderen Elternteils: Ein bestätigtes Nein bleibt ein Nein", async () => {
    const yo = await offers();
    const g = await youthGig();
    const a = await pendingBid(g);
    let answer: any = null;
    S.before = async (q) => {
      if (answer || q.table !== "youth_offer_approvals" || q.op !== "update") return;
      answer = "läuft";
      answer = await yo.decideOfferAsGuardian(G, a, "decline");
    };
    await expect(yo.decideOfferAsGuardian(G, a, "approve")).rejects.toThrow(/already_decided/);
    expect(answer).toEqual({ state: "declined" });
    expect(await t.sys("select 1 from negotiations where gig_id=$1", [g])).toHaveLength(0);
  });
  it("ziehen die Eltern zurück, während der Kunde abschließt, bleibt der Auftrag abgeschlossen", async () => {
    const g = await youthGig();
    await t.sys("insert into negotiations(gig_id,helper_id,bid_cents,status) values($1,$2,4000,'accepted')", [g, Y]);
    await t.sys("update gigs set assigned_helper_id=$2, status='assigned' where id=$1", [g, Y]);
    await t.db.exec(`set session_replication_role=replica; update gigs set scheduled_at=now()-interval '2 hours' where id='${g}'; set session_replication_role=origin`);
    const [r] = await t.sys("insert into verification_requests(user_id,gig_id,kind,status) values($1,$2,'job_approval','approved') returning id", [Y, g]);
    let done = false;
    S.before = async (q) => {
      if (done || q.table !== "gigs" || q.op !== "update") return;
      done = true;
      await t.as(V, "select complete_gig_and_release($1)", [g]);
    };
    await (await import("../server/verification.server")).decideJobApprovalAsGuardian(G, r.id, "revoke");
    expect(done).toBe(true);
    expect((await t.sys("select status, assigned_helper_id from gigs where id=$1", [g]))[0]).toEqual({ status: "completed", assigned_helper_id: Y });
  });
  it("wurde der Termin nach der Freigabe geändert, fragt der Server die Eltern neu", async () => {
    const { ensureJobApproval } = await import("../server/verification.server");
    const later = new Date(new Date(day).getTime() + 3 * 864e5).toISOString();
    const g = await youthGig({ status: "pending_helper", assigned_helper_id: Y, scheduled_at: later });
    await ensureJobApproval(Y, g).catch(() => {});
    await t.sys("update verification_requests set status='approved', documents=jsonb_set(documents,'{snapshot,scheduledAt}',to_jsonb($2::text)) where gig_id=$1", [g, day]);
    await expect(ensureJobApproval(Y, g)).rejects.toThrow();
    expect((await t.sys("select status from verification_requests where gig_id=$1", [g])).map((r) => r.status).sort()).toEqual(["cancelled", "pending"]);
  });
  it("zwei Entscheidungen über dieselbe Ausweisprüfung: Nur die erste zählt", async () => {
    const { claimRequest } = await import("../server/id-check.server");
    const [r] = await t.sys("insert into verification_requests(user_id,kind,status) values($1,'identity','pending') returning id", [C]);
    const undo = await claimRequest(r.id, "declined", new Date().toISOString());
    await expect(claimRequest(r.id, "approved", new Date().toISOString())).rejects.toThrow(/already_decided/);
    await undo();
    expect((await t.sys("select status from verification_requests where id=$1", [r.id]))[0].status).toBe("pending");
  });
});

describe("Sperren und Löschen", () => {
  fresh();
  it("den Kalender eines Kindes sehen nur berechtigte Personen", async () => {
    await youthGig({ status: "pending_helper", assigned_helper_id: Y });
    const { getHelperBookingInfo } = await import("../booking.functions");
    login(N);
    expect(await getHelperBookingInfo({ data: { helperId: Y } } as any)).toMatchObject({ isYouth: false, bookable: false, helperName: "Helfer", busy: [], blocked: [] });
    login(V);
    expect(((await getHelperBookingInfo({ data: { helperId: Y } } as any)) as any).busy).toHaveLength(1);
  });
  it("ein gesperrter Admin kommt nicht mehr in die Verwaltung und niemand sperrt sich selbst aus", async () => {
    const safety = await import("../safety.functions");
    const { requireAdminAuth } = (await import("../admin-middleware")) as any;
    const enter = () => requireAdminAuth.run({ context: S.ctx, next: () => "drin" });
    login(A2);
    expect(await enter()).toBe("drin");
    login(A);
    await expect(safety.setUserSuspended({ data: { userId: A, suspended: true } } as any)).rejects.toThrow(/eigenes Konto/);
    await safety.setUserSuspended({ data: { userId: A2, suspended: true } } as any);
    login(A2);
    await expect(Promise.resolve().then(enter)).rejects.toThrow(/Forbidden/);
  });
  it.each(["job_ban", "communication_ban", "permanent"])("%s: Löschen und neu anmelden hilft nicht", async (kind) => {
    process.env.ID_FINGERPRINT_SECRET = "x".repeat(40);
    const [old, next] = [crypto.randomUUID(), crypto.randomUUID()];
    await t.sys("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [old, `${old}@test.de`]);
    const facts = { name: `Karl Kunde ${kind.replace("_", "")}`, birthdate: "1980-01-01", expires: "2035-01-01" };
    const { assertUniqueIdentity, saveFingerprint } = await import("../server/id-check.server");
    await saveFingerprint(old, await assertUniqueIdentity(old, facts, false));
    login(A);
    await (await import("../safety.functions")).setRestriction({ data: { userId: old, kind, publicReason: "Verstoß gegen den Jugendschutz" } } as any);
    login(old);
    await (await import("../profile.functions")).deleteMyAccount({ data: { reason: "Neuanfang", confirmation: "LÖSCHEN", confirm: true } } as any);
    await expect(assertUniqueIdentity(next, facts, false)).rejects.toThrow(/identity_blocked/);
  });
  it("löschen Eltern ihr Konto, enden Verknüpfung und Zusagen, und das Kind kann neue Eltern einladen", async () => {
    const g = await youthGig({ status: "pending_helper", assigned_helper_id: Y, scheduled_at: new Date(new Date(day).getTime() + 2 * 864e5).toISOString() });
    const { ensureJobApproval, decideJobApprovalAsGuardian } = await import("../server/verification.server");
    await ensureJobApproval(Y, g).catch(() => {});
    await decideJobApprovalAsGuardian(G, (await t.sys("select id from verification_requests where gig_id=$1", [g]))[0].id, "approve");
    await t.as(Y, "select respond_to_booking($1,true)", [g]);
    login(G);
    await (await import("../profile.functions")).deleteMyAccount({ data: { reason: "Ich möchte nicht mehr", confirmation: "LÖSCHEN", confirm: true } } as any);
    expect(await t.sys("select 1 from auth.users where id=$1", [G])).toHaveLength(0);
    expect(await t.sys("select 1 from guardian_links where child_id=$1 and status='active'", [Y])).toHaveLength(0);
    expect((await t.sys("select status from gigs where id=$1", [g]))[0].status).not.toBe("assigned");
    await expect((await import("../server/guardian.server")).createGuardianInvite(Y, "neu@test.de")).resolves.toBeTruthy();
  });
});

describe("Datenbankfehler heißen nicht „alles in Ordnung“", () => {
  fresh();
  it("beim Aufräumen bleiben Ausweiskopien offener Prüfungen liegen", async () => {
    const path = `${C}/s1/identity_id.jpg`;
    files["verification-docs"].set(path, new Date(Date.now() - 3 * 864e5).toISOString());
    await t.sys("insert into verification_requests(user_id,kind,status,documents,created_at) values($1,'identity','pending',$2,now()-interval '3 days')", [C, JSON.stringify({ files: { identity_id: path } })]);
    S.fail = (q) => q.table === "verification_requests" && q.op === "select";
    await (await import("../server/retention.server")).runRetentionIfDue();
    expect(files["verification-docs"].size).toBe(1);
  });
  it("ein neues Gebot überspringt die Eltern nicht", async () => {
    const g = await youthGig();
    const [n] = await t.sys("insert into negotiations(gig_id,helper_id,bid_cents,counter_bid_cents,status) values($1,$2,4000,3000,'countered') returning id", [g, Y]);
    login(Y);
    S.fail = (q) => q.server && q.table === "user_roles" && q.op === "select";
    await expect((await import("../negotiations.functions")).rebid({ data: { negotiationId: n.id, bidCents: 3500 } } as any)).rejects.toThrow();
    expect((await t.sys("select bid_cents,status from negotiations where id=$1", [n.id]))[0]).toEqual({ bid_cents: 4000, status: "countered" });
  });
  it("misslingt die vorsorgliche Pause, steht das nicht als erledigt in der Mail", async () => {
    login(G);
    S.fail = (q) => q.table === "guardian_links" && q.op === "update";
    await (await import("../safety.functions")).reportUser({ data: { reportedUserId: V, reason: "sexualized_contact", onBehalfOfChildId: Y } } as any).catch(() => {});
    expect(S.mails.some((m) => /vorsorglich pausiert/.test(m.subject))).toBe(false);
  });
  it("ein Admin löscht keinen anderen Admin", async () => {
    login(A);
    S.fail = (q) => q.table === "user_roles" && q.op === "select" && q.cols === "role";
    await expect((await import("../admin.functions")).deleteAdminUser({ data: { userId: A2, reason: "Test" } } as any)).rejects.toThrow();
    expect(await t.sys("select 1 from auth.users where id=$1", [A2])).toHaveLength(1);
  });
});
