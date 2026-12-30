/* eslint-disable @typescript-eslint/no-explicit-any */
// Fehler vom 30.12.2026: Eltern öffneten den Link aus der Mail, während im selben Browser noch das Kind angemeldet war.
// Das Eltern-Dashboard zeigte dann „kein Kind verknüpft“, obwohl die Verknüpfung bestand.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { P, S, login, seed } from "./helpers/server-world";
import { createTestDb } from "./helpers/test-db";
import { guardianReturnPath } from "../guardian-return-path";
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));

const { G, Y, H, C, V } = P;
beforeAll(async () => { await seed(await createTestDb()); }, 120_000);
beforeEach(() => { S.fail = null; });

describe("Eltern-Dashboard", () => {
  const overview = async (user: string) => (await import("../server/guardian.server")).getGuardianOverview(user);

  it("zeigt den Eltern das verknüpfte Kind", async () => {
    const res = await overview(G);
    expect(res.children.map((c) => c.childId)).toEqual([Y]);
    expect(res.isChildAccount).toBe(false);
  });
  it("erkennt, dass das Konto des Kindes angemeldet ist", async () => {
    const res = await overview(Y);
    expect(res.children).toEqual([]);
    expect(res.isChildAccount).toBe(true);
  });
  it("andere Konten ohne Kind gelten nicht als Kinderkonto", async () => {
    expect((await overview(C)).isChildAccount).toBe(false);
  });
  it.each(["guardian_links", "user_roles"])("meldet einen Datenbankfehler (%s), statt „kein Kind“ zu behaupten", async (table) => {
    S.fail = (q) => q.table === table;
    await expect(overview(G)).rejects.toThrow();
  });
});

describe("Rückweg zum Eltern-Dashboard nach der Anmeldung", () => {
  const id = "10000000-0000-4000-8000-000000000001";
  it("behält das Ziel aus der Mail", () => {
    for (const p of ["/eltern", `/eltern?angebot=${id}`, `/eltern?request=${id}&aktion=freigeben`]) expect(guardianReturnPath(p)).toBe(p);
  });
  it("lässt keine fremden Ziele zu", () => {
    for (const p of ["https://boese.de", "//boese.de/eltern", "/eltern.boese.de", "/eltern/../admin", "/\\boese.de", "/admin", "", undefined, 5])
      expect(guardianReturnPath(p)).toBeUndefined();
  });
});

describe("Helfer-Angebote", () => {
  it("zeigen dem Helfer nicht seine eigenen, anderen aber schon", async () => {
    for (const [who, title] of [[H, "Eigenes"], [G, "Fremdes"]])
      await S.t.sys("insert into service_listings(helper_id,title,service_type,listing_type,price_cents,status) values($1,$2,'sonstiges','fixed_price',2000,'active')", [who, title]);
    const { getServiceListings, getMyServiceListings } = await import("../service-listings.functions");
    const titles = async (user: string) => { login(user); return (await (getServiceListings as any)({ data: {} })).map((l: any) => l.title).sort(); };
    expect(await titles(H)).toEqual(["Fremdes"]);
    expect(await titles(V)).toEqual(["Eigenes", "Fremdes"]);
    login(H);
    expect((await (getMyServiceListings as any)()).map((l: any) => l.title)).toEqual(["Eigenes"]);
  });
});
