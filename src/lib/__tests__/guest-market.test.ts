import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "./helpers/test-db";
import { P, S, gig, seed } from "./helpers/server-world";

/* Was Gäste vom Server bekommen, gegen die echte Datenbankstruktur (im Test-Prozess, nie die echte Datenbank). */
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/lib/server/ratings.server", () => ({ fetchHelperRatings: async () => new Map() }));

const listing = (helper: string, extra = "") =>
  S.t.sys(
    `insert into service_listings(helper_id,title,description,service_type,listing_type,price_cents,status,location,postal_code)
     values($1,'Geheimtitel ${extra}','Ruf an: 0761 5550100','laub','fixed_price',2500,'active','Geheimgasse','79102')`,
    [helper],
  );

let day = "";
beforeAll(async () => {
  const t = await createTestDb();
  day = await seed(t);
  await t.sys("set session_replication_role=replica");
  await t.sys("update profiles set display_name='Geheimname', city='Freiburg', bio='Geheimbio' where true");
  await listing(P.H);
  await listing(P.Y, "jung");
  await t.sys("set session_replication_role=origin");
  await gig(P.V, day, { title: "Laub harken im Garten", service_type: "laub" });
}, 120_000);

const load = async () => {
  const m = await import("@/lib/server/guest-market.server");
  m.clearGuestMarketCache();
  return m.guestMarket();
};
beforeEach(() => {
  S.fail = null;
});

describe("Marktübersicht für Gäste", () => {
  it("zeigt echte Helfer, Angebote und Aufträge", async () => {
    const m = await load();
    expect(m.helpers).toHaveLength(1);
    expect(m.helpers[0]).toMatchObject({ id: "h1", city: "Freiburg", fromPriceCents: 2500, serviceTypes: ["laub"] });
    expect(m.listings).toHaveLength(1);
    expect(m.jobs).toHaveLength(1);
    expect(m.jobs[0]).toMatchObject({ district: "Wiehre", budgetCents: 4000, serviceType: "laub" });
    expect(m.jobs[0].day).toMatch(/^\d{4}-\d\d-\d\d$/);
  });

  it("verrät keine Namen, Texte, Adressen, Postleitzahlen oder Nutzer-IDs", async () => {
    const out = JSON.stringify(await load());
    expect(out).not.toMatch(/Geheim|0761|Teststra|harken|7910\d/);
    for (const id of Object.values(P)) expect(out).not.toContain(id);
    expect(out).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  it("lässt Gesperrte und Leute im Urlaub weg", async () => {
    const set = async (sql: string) => {
      await S.t.sys("set session_replication_role=replica");
      await S.t.sys(sql, [P.H]);
      await S.t.sys("set session_replication_role=origin");
    };
    await set("update profiles set vacation_mode=true where id=$1");
    expect((await load()).helpers).toEqual([]);
    await set("update profiles set vacation_mode=false, suspended_at=now() where id=$1");
    expect((await load()).listings).toEqual([]);
    await set("update profiles set suspended_at=null where id=$1");
    expect((await load()).helpers).toHaveLength(1);
  });

  it("merkt sich einen Fehler nicht", async () => {
    S.fail = () => true;
    await expect(load()).rejects.toBeTruthy();
    S.fail = null;
    const m = await import("@/lib/server/guest-market.server");
    expect((await m.guestMarket()).helpers).toHaveLength(1);
  });
});
