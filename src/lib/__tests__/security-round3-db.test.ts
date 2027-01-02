// Sicherheitsprüfung 3 vom 26.12.2026: nachgestellte Angriffe auf die Datenbank. Grün = der Angriff scheitert.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { containsPrivateContact } from "../contact-detection";
import { mentionsDangerousEquipment, requiresParentAcknowledgement, youthActivityProblem } from "../hedge-rules";
import { checkName } from "../sanitize";
import { ADDR, P, err, world } from "./helpers/attack-world";

const { C, V, H, H2, Y, G, N, A, B, S } = P;
let w: Awaited<ReturnType<typeof world>>;
beforeAll(async () => {
  w = await world(15);
  await w.sys("grant select, insert, update, delete on storage.objects to authenticated");
}, 120_000);
beforeEach(async () => {
  for (const t of ["gigs", "service_listings", "conversations", "user_reports", "user_blocks", "storage.objects"]) await w.sys(`delete from ${t}`);
});

const youthReq = (extra = {}, who = V) => w.gig(who, { status: "pending_helper", assigned_helper_id: Y, allowed_age_groups: ["helper_youth"], ...extra });
const accepted = async (extra = {}) => {
  const g = await youthReq(extra);
  await w.approve(g);
  await w.as(Y, "select respond_to_booking($1,true)", [g]);
  return g;
};
const viaBid = async (helper: string, owner = V) => {
  const g = await w.gig(owner, { allowed_age_groups: helper === Y ? ["helper_youth"] : ["helper_adult"] });
  await w.ins(null, "negotiations", { gig_id: g, helper_id: helper, bid_cents: 4000, status: "accepted" });
  await w.sys("update gigs set status='pending_helper', assigned_helper_id=$2 where id=$1", [g, helper]);
  if (helper === Y) await w.approve(g);
  await w.as(helper, "select respond_to_booking($1,true)", [g]);
  return g;
};
const report = (who: string, whom: string, extra = {}) => w.ins(who, "user_reports", { reporter_id: who, reported_user_id: whom, reason: "sexualized_contact", details: "x", ...extra });
const hold = async (u: string) => (await w.sys("select has_open_severe_report($1) h", [u]))[0].h;
const val = async (sql: string, p: unknown[] = []) => (await w.sys(sql, p))[0]?.v;
const chatWith = async (gig: string) => {
  const [a, b] = [V, Y].sort();
  return (await w.ins(V, "conversations", { participant_a: a, participant_b: b, gig_id: gig }))[0].id as string;
};
const say = (c: string, who: string, body: string) => err(w.ins(who, "messages", { conversation_id: c, sender_id: who, body }));

describe("Tätigkeiten für Jugendliche", () => {
  it("eine andere Schreibweise umgeht kein Verbot", async () => {
    for (const type of ["Baumpflege", "baumpflege ", "Rasenmähen", "Ruf an 0761 1234567"]) expect(await err(youthReq({ service_type: type }))).toBeTruthy();
    expect(await err(w.listing(H, "fixed_price", { service_type: "Ruf an 0761 1234567" }))).toBeTruthy();
    expect(youthActivityProblem("Baumpflege ", 17)).toBeTruthy();
    expect(youthActivityProblem("Rasenmähen", 15)).toBeTruthy();
    expect(requiresParentAcknowledgement("Heckenschnitt")).toBe(true);
  });
  it.each([
    ["Apfelbaum fällen", "Der alte Baum muss weg, bitte fällen und zersägen."],
    ["Dachrinne reinigen", "Stehleiter ist vorhanden."],
    ["Kirschen pflücken", "Leitern stehen in der Garage."],
    ["Holz schneiden", "Kreissäge steht bereit."],
    ["Unkraut", "Mit Unkrautvernichtungsmittel spritzen."],
    ["Rasen mähen", "Mäher steht im Schuppen."],
    ["Holz", "Bitte mit der Kettensäge arbeiten".normalize("NFD")],
  ])("Umschreibung wird erkannt: %s", async (title, description) => {
    expect(youthActivityProblem("sonstiges", 15, title, description)).toBeTruthy();
    expect(await err(youthReq({ title, description }))).toBeTruthy();
  });
  it.each(["Begleiter gesucht", "Laub unter der Dachrinne harken", "nach dem Rasenmähen harken", "Der Baum ist gefällt, bitte Äste sammeln", "Unkraut jäten"])(
    "bleibt erlaubt: %s",
    async (title) => {
      expect(mentionsDangerousEquipment(title)).toBe(false);
      expect(await err(youthReq({ title }))).toBeNull();
    },
  );
});

describe("Kontaktdaten", () => {
  it.each([
    "0176 12 34 56 78", "(0176) 12345678", "0176/12 34 56 78", "0176.12.34.56.78", "Ruf an: 0761 12 34 56", "0️⃣1️⃣7️⃣6️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣8️⃣",
    "null eins sieben sechs 12345678", "max at gmail punkt com", "max bei gmx.de", "Telegramm: @max", "IG: max_m", "t.me/maxm", "hast du Threema",
    "Schreib mir auf Signal", "Hast du Signal?", "Signal: max", "s i g n a l", "s1gnal", "Signal-Gruppe", "schau auf max-garten.de", "176 1234 5678", "Whats App",
  ])("App und Datenbank erkennen: %s", async (text) => {
    expect(containsPrivateContact(text)).toBe(true);
    expect(await val("select contains_private_contact($1) v", [text])).toBe(true);
  });
  it.each([
    "Ich komme am 12.10.2026 um 14:00 Uhr.", "08:00 - 10:00 Uhr", "0800-1000", "79102 und 79104", "Hecke 12 m lang, 1,50 m hoch", "Das Telegramm kam gestern.",
    "Wir haben null Probleme, zwei Beete und drei Büsche", "Budget 45 € oder 50,00 €",
    "Gib mir ein Signal, wenn du da bist", "Das Signal kam an.", "What appointment works for you?", "What apples do you have?", "Rasen mähen.dann harken", "Danke.Bis morgen", "1500 bis 1700 Euro",
  ])("kein Fehlalarm: %s", async (text) => {
    expect(containsPrivateContact(text)).toBe(false);
    expect(await val("select contains_private_contact($1) v", [text])).toBe(false);
  });
  it("Name und Ort im Profil nehmen keine Telefonnummer an", async () => {
    expect(await err(w.as(H, "update profiles set city='Freiburg (0176 12345678)' where id=$1", [H]))).toMatch(/Telefonnummern/);
    expect(await err(w.as(H, "update profiles set display_name='Max 0176 12345678' where id=$1", [H]))).toMatch(/Telefonnummern/);
    expect(checkName("Freiburg (0176 12345678)", "city").ok).toBe(false);
    expect(checkName("Freiburg", "city").ok).toBe(true);
  });
  it("ein Preisvorschlag bringt keine genaue Adresse zum Kind", async () => {
    const [l] = await w.ins(null, "service_listings", { helper_id: Y, title: "Harken", service_type: "sonstiges", listing_type: "negotiable", price_cents: 1000, status: "active" });
    expect(await err(w.as(V, "select make_service_offer($1,900,'Komm in die Hauptstraße 12',$2,$3,$4)", [l.id, ...ADDR]))).toMatch(/genaue Adresse/);
  });
});

describe("Meldungen und Sperren", () => {
  it("das Kind sagt erst ab und meldet dann: Der Kunde wird trotzdem angehalten", async () => {
    const g = await viaBid(Y);
    await w.as(Y, "select respond_to_booking($1,false)", [g]);
    await report(Y, V, { gig_id: g });
    expect(await hold(V)).toBe(true);
    expect(await err(youthReq())).toBeTruthy();
  });
  it("wer nie etwas miteinander zu tun hatte oder ungeprüft ist, kann niemanden anhalten", async () => {
    await report(N, V);
    await report(H2, V);
    expect(await hold(V)).toBe(false);
  });
  it("ein gesperrtes Elternteil gibt keine gültige Zustimmung mehr", async () => {
    await w.ins(null, "account_restrictions", { user_id: G, kind: "permanent" });
    expect(await val("select has_guardian_consent($1) v", [Y])).toBe(false);
    await w.sys("delete from account_restrictions where user_id=$1", [G]);
    expect(await val("select has_guardian_consent($1) v", [Y])).toBe(true);
  });
  it("der Kunde wird gesperrt: Der Helfer kann trotzdem ablehnen", async () => {
    const g = await w.gig(C);
    await w.ins(null, "negotiations", { gig_id: g, helper_id: H, bid_cents: 4000, status: "accepted" });
    await w.sys("update gigs set status='pending_helper', assigned_helper_id=$2 where id=$1", [g, H]);
    await w.sys("update profiles set suspended_at=now() where id=$1", [C]);
    expect(await err(w.as(H, "select respond_to_booking($1,false)", [g]))).toBeNull();
    await w.sys("update profiles set suspended_at=null where id=$1", [C]);
  });
  it("gesperrte Personen lesen keine Aufträge und schreiben keine Bewertungen", async () => {
    await w.gig(C);
    expect(await w.as(B, "select id from gigs")).toHaveLength(0);
    expect(await w.as(H, "select id from gigs")).toHaveLength(1);
    const g = await accepted();
    await w.sys("update gigs set status='completed', scheduled_at=now()-interval '1 day' where id=$1", [g]);
    await w.ins(null, "account_restrictions", { user_id: V, kind: "permanent" });
    expect(await err(w.ins(V, "reviews", { gig_id: g, customer_id: V, helper_id: Y, rating: 5, comment: "Ich warte vor der Schule", direction: "customer_to_helper" }))).toMatch(/eingeschränkt/);
    await w.sys("delete from account_restrictions where user_id=$1", [V]);
  });
  it("ein blockierter Kunde schreibt dem Kind nicht über den Bewertungstext, Sterne bleiben möglich", async () => {
    const g = await accepted();
    await w.sys("update gigs set status='completed', scheduled_at=now()-interval '1 day' where id=$1", [g]);
    await w.ins(null, "user_blocks", { blocker_id: Y, blocked_id: V, locked: true });
    const row = { gig_id: g, customer_id: V, helper_id: Y, rating: 4, direction: "customer_to_helper" };
    expect(await err(w.ins(V, "reviews", { ...row, comment: "Warum antwortest du nicht?" }))).toMatch(/nur eine Bewertung mit Sternen/);
    expect(await err(w.ins(V, "reviews", row))).toBeNull();
  });
  it("ein gesperrter Admin verliert seine Rechte", async () => {
    expect((await w.as(A, "select has_role($1,'admin') v", [A]))[0].v).toBe(true);
    await w.sys("update profiles set suspended_at=now() where id=$1", [A]);
    expect((await w.as(A, "select has_role($1,'admin') v", [A]))[0].v).toBe(false);
    expect(await w.as(A, "select id from profile_private where id=$1", [Y])).toHaveLength(0);
    await w.sys("update profiles set suspended_at=null where id=$1", [A]);
  });
});

describe("Eltern-Konto", () => {
  it("ohne Eltern-Konto kein Chat, eine Pause hält laufende Absprachen nicht an", async () => {
    const c = await chatWith(await youthReq());
    await w.sys("update guardian_links set paused_at=now() where child_id=$1", [Y]);
    expect(await say(c, V, "Passt 10 Uhr noch?")).toBeNull();
    await w.sys("update guardian_links set paused_at=null, status='revoked' where child_id=$1", [Y]);
    expect(await say(c, V, "Sag deinen Eltern nichts")).toMatch(/Eltern-Konto/);
    await w.sys("update guardian_links set status='active' where child_id=$1", [Y]);
  });
  it("mit 18 endet die Verknüpfung", async () => {
    const u = crypto.randomUUID();
    await w.sys("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [u, `${u}@test.de`]);
    await w.sys("insert into user_roles(user_id,role) values($1,'helper_youth')", [u]);
    await w.sys("insert into profile_private(id,birthdate) values($1,(current_date-interval '18 years')::date)", [u]);
    await w.sys("insert into guardian_links(child_id,guardian_user_id,status,consent_given_at,accepted_at) values($1,$2,'active',now(),now())", [u, G]);
    await w.sys("select sync_youth_to_adult($1)", [u]);
    expect(await val("select status v from guardian_links where child_id=$1", [u])).toBe("revoked");
  });
});

describe("Wer sieht was", () => {
  it("ein unterlegener Bieter erfährt nicht, welches Kind wann wo arbeitet", async () => {
    const g = await w.gig(V, { allowed_age_groups: ["helper_youth", "helper_adult"] });
    await w.ins(H, "negotiations", { gig_id: g, helper_id: H, bid_cents: 4000, status: "pending" });
    await w.sys("update negotiations set status='declined' where gig_id=$1", [g]);
    await w.sys("update gigs set status='pending_helper', assigned_helper_id=$2 where id=$1", [g, Y]);
    await w.approve(g);
    await w.as(Y, "select respond_to_booking($1,true)", [g]);
    expect(await w.as(H, "select id from gigs where id=$1", [g])).toHaveLength(0);
  });
  it("ein von den Eltern blockierter Kunde sieht Profil und Angebote des Kindes nicht mehr", async () => {
    await w.ins(null, "service_listings", { helper_id: Y, title: "Neu", service_type: "sonstiges", listing_type: "fixed_price", price_cents: 1000, status: "active" });
    expect(await w.as(V, "select id from profiles where id=$1", [Y])).toHaveLength(1);
    await w.ins(null, "user_blocks", { blocker_id: Y, blocked_id: V, locked: true });
    expect(await w.as(V, "select id from profiles where id=$1", [Y])).toHaveLength(0);
    expect(await w.as(V, "select id from service_listings where helper_id=$1", [Y])).toHaveLength(0);
  });
  it("niemand kann Admins auflisten oder an der Antwort erkennen, ob es ein Konto gibt", async () => {
    expect(await w.as(N, "select user_id from user_roles where role='admin'")).toHaveLength(0);
    expect((await w.as(S, "select can_view_person($1) v", [crypto.randomUUID()]))[0].v).toBe(false);
  });
});

describe("Preise, Absagen, Auktionen", () => {
  it("ein heimlich geänderter Preis wird nicht gebucht", async () => {
    const l = await w.listing(H, "fixed_price");
    const buy = (price: number) =>
      w.as(V, "select * from purchase_service_listing(p_listing_id=>$1,p_buy_now=>false,p_address=>$2,p_postal_code=>$3,p_expected_price_cents=>$4)", [l, ADDR[0], ADDR[1], price]);
    await w.as(H, "update service_listings set price_cents=490000 where id=$1", [l]);
    expect(await err(buy(3000))).toMatch(/price_changed/);
    expect(await w.sys("select 1 from gigs")).toHaveLength(0);
    expect((await buy(490000))[0].budget_cents).toBe(490000);
  });
  it("Sofortkauf und Buchung mit Termin ebenso", async () => {
    const a = await w.listing(H, "auction");
    await w.as(H, "update service_listings set buy_now_price_cents=490000 where id=$1", [a]);
    expect(await err(w.as(V, "select purchase_service_listing(p_listing_id=>$1,p_buy_now=>true,p_address=>$2,p_postal_code=>$3,p_expected_price_cents=>9000)", [a, ADDR[0], ADDR[1]]))).toMatch(/price_changed/);
    const l = await w.listing(H);
    await w.as(H, "update service_listings set price_cents=490000 where id=$1", [l]);
    const plan = (price: number) => w.as(V, "select purchase_with_schedule(p_listing_id=>$1,p_scheduled_at=>$2,p_scheduled_end=>null,p_message=>null,p_address=>$3,p_postal_code=>$4,p_expected_price_cents=>$5)", [l, w.day, ADDR[0], ADDR[1], price]);
    expect(await err(plan(3000))).toMatch(/price_changed/);
    expect(await err(plan(490000))).toBeNull();
  });
  it("nach dem Termin macht niemand eine Zusage rückgängig, davor steht die Person dabei", async () => {
    const booked = async () => {
      const g = await w.gig(C, { status: "pending_helper", assigned_helper_id: H });
      await w.as(H, "select respond_to_booking($1,true)", [g]);
      return g;
    };
    const late = await booked();
    await w.sys("update gigs set scheduled_at=now()-interval '1 day' where id=$1", [late]);
    expect(await err(w.as(H, "select respond_to_booking($1,false)", [late]))).toMatch(/appointment_started/);
    await w.sys("delete from gigs");
    const early = await booked();
    await w.as(H, "select respond_to_booking($1,false)", [early]);
    const row = await w.gigRow(early);
    expect(row).toMatchObject({ status: "cancelled", cancelled_by: H });
    expect(row.cancelled_at).toBeTruthy();
  });
  it("ein Scheingebot mit anschließender Blockierung verschafft dem Zweiten keinen Zuschlag", async () => {
    const a = await w.listing(H, "auction");
    const bid = (u: string, c: number) => w.as(u, "select place_auction_bid($1,$2,$3,$4,$5)", [a, c, ...ADDR]);
    await bid(C, 1100);
    await bid(V, 500000);
    await w.sys("update service_listings set auction_end_time=now()+interval '1 second' where id=$1", [a]);
    await w.as(V, "insert into user_blocks(blocker_id,blocked_id) values($1,$2)", [V, H]);
    // Die Auktion läuft nach dem Rückzug weiter, damit andere mitbieten können (siehe small-abuse-fixes.test.ts).
    expect(await err(w.as(C, "select * from end_auction_listing($1)", [a]))).toMatch(/auction_not_ended_yet/);
  });
  it("Texte haben eine Obergrenze", async () => {
    expect(await err(w.listing(H, "fixed_price", { description: "Garten ".repeat(800) }))).toMatch(/text_length/);
    expect(await err(w.as(H, "update profiles set bio=$2 where id=$1", [H, "Garten ".repeat(800)]))).toMatch(/bio_length/);
  });
});

describe("Fotos", () => {
  // ohne RETURNING: Ausweiskopien darf man hochladen, aber nicht lesen
  const put = (name: string, bucket = "listing-photos") => w.as(Y, "insert into storage.objects(bucket_id,name) values($1,$2)", [bucket, name]);
  const url = (name: string) => `https://ntmxryfntvobwtjvwysg.supabase.co/storage/v1/object/public/listing-photos/${name}`;
  it("ein Foto in einem Angebot lässt sich weder löschen noch austauschen oder nachreichen", async () => {
    const used = `${Y}/a/bild.jpg`;
    await put(used);
    await w.listing(Y, "fixed_price", { status: "draft", photos: [url(used), url(`${Y}/a/spaeter.jpg`)] });
    await w.as(Y, "delete from storage.objects where name=$1", [used]);
    expect(await w.sys("select 1 from storage.objects where name=$1", [used])).toHaveLength(1);
    expect(await err(put(`${Y}/a/spaeter.jpg`))).toMatch(/row-level/);
    await put(`${Y}/a/frei.jpg`);
    expect(await w.as(Y, "delete from storage.objects where name=$1 returning id", [`${Y}/a/frei.jpg`])).toHaveLength(1);
  });
  it("nur der vorgesehene Ordner, fremde Ordner und tiefe Pfade gehen nicht", async () => {
    for (const bucket of ["listing-photos", "verification-docs"]) {
      expect(await err(put(`${Y}/a/b/c.jpg`, bucket))).toMatch(/row-level/);
      expect(await err(put(`${H}/a/c.jpg`, bucket))).toMatch(/row-level/);
      expect(await err(put(`${Y}/a/c.jpg`, bucket))).toBeNull();
    }
  });
});
