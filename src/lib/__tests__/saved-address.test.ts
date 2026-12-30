/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { oneLineAddress, pickAddress, sameAddress } from "../saved-address";
import { P, S, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
vi.mock("@tanstack/react-start", async () =>
  (await import("./helpers/server-world")).startMock(),
);
vi.mock("@/integrations/supabase/client.server", async () => ({
  supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin,
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: {},
}));
vi.mock("@/lib/server/rate-limit.server", () => ({
  enforceUserRateLimit: async () => undefined,
}));

const HOME = {
  address: "Schwarzwaldstraße 12",
  postalCode: "79102",
  district: "Wiehre" as const,
};
const OTHER = {
  address: "Basler Straße 3",
  postalCode: "79100",
  district: "Haslach" as const,
};
const EMPTY = { address: "", postalCode: "", district: "" as const };

describe("Welche Adresse im Formular steht", () => {
  it("Eingetipptes vor Gespeichertem vor der letzten Adresse", () => {
    expect(pickAddress(OTHER, HOME, EMPTY)).toEqual(OTHER);
    expect(pickAddress(null, HOME, OTHER)).toEqual(HOME);
    expect(pickAddress(null, null, OTHER)).toEqual(OTHER);
  });
  it("wer das Feld leert, bekommt die gespeicherte Adresse nicht wieder hineingeschrieben", () => {
    expect(pickAddress(EMPTY, HOME, OTHER)).toEqual(EMPTY);
  });
  it("für die Terminbuchung in einer Zeile, leer bleibt leer", () => {
    expect(oneLineAddress(HOME)).toBe("Schwarzwaldstraße 12, 79102 Freiburg");
    expect(oneLineAddress(EMPTY)).toBe("");
  });
  it("erkennt dieselbe Adresse trotz anderer Schreibweise", () => {
    expect(
      sameAddress(HOME, {
        ...HOME,
        address: " schwarzwaldstraße 12, 79102 Freiburg ",
      }),
    ).toBe(true);
    expect(sameAddress(HOME, { ...HOME, district: "Haslach" })).toBe(false);
    expect(sameAddress(HOME, OTHER)).toBe(false);
    expect(sameAddress(null, HOME)).toBe(false);
  });
});

describe("Server", () => {
  const { C, V, H, A } = P;
  let t: TestDb;
  const fns = () => import("../saved-address.functions");
  beforeAll(async () => {
    t = await createTestDb();
    await seed(t);
  }, 120_000);
  beforeEach(async () => {
    S.fail = null;
    await t.sys("delete from saved_addresses");
  });

  it("speichert, ändert und löscht die eigene Adresse", async () => {
    const f = await fns();
    login(C);
    expect(await f.getSavedAddress()).toEqual({
      available: true,
      address: null,
    });
    await f.saveAddress({ data: HOME });
    expect(await f.getSavedAddress()).toEqual({
      available: true,
      address: HOME,
    });
    await f.saveAddress({ data: OTHER });
    expect(await f.getSavedAddress()).toEqual({
      available: true,
      address: OTHER,
    });
    login(V);
    expect(await f.getSavedAddress()).toEqual({
      available: true,
      address: null,
    });
    await f.deleteSavedAddress();
    login(C);
    expect((await f.getSavedAddress()).address).toEqual(OTHER);
    await f.deleteSavedAddress();
    expect((await f.getSavedAddress()).address).toBeNull();
  });
  it("prüft wie bei Aufträgen und behält bei Fehlern die alte Adresse", async () => {
    const { saveAddress, getSavedAddress } = await fns();
    login(C);
    await saveAddress({ data: HOME });
    for (const bad of [
      { ...HOME, address: "Schwarzwaldstraße" },
      { ...HOME, postalCode: "10115" },
      { ...HOME, district: "Kreuzberg" },
      { ...HOME, address: "Musterstraße 1" },
    ])
      await expect(saveAddress({ data: bad as any })).rejects.toThrow();
    expect((await getSavedAddress()).address).toEqual(HOME);
  });
  it("nimmt die PLZ aus der Zeile und sonst aus dem Profil", async () => {
    const { saveAddress, getSavedAddress } = await fns();
    login(C);
    await saveAddress({
      data: {
        address: "Schwarzwaldstraße 12, 79102 Freiburg",
        district: "Wiehre",
      },
    });
    expect((await getSavedAddress()).address).toEqual(HOME);
    await t.sys("update profiles set postal_code='79100' where id=$1", [C]);
    await saveAddress({
      data: { address: "Basler Straße 3", district: "Haslach" },
    });
    expect((await getSavedAddress()).address).toEqual(OTHER);
  });
  it("nur für Auftraggeber", async () => {
    const { saveAddress, getSavedAddress } = await fns();
    login(H);
    expect(await getSavedAddress()).toEqual({
      available: false,
      address: null,
    });
    await expect(saveAddress({ data: HOME })).rejects.toThrow(/Auftraggeber/);
  });
  it("fehlt die Tabelle noch, wird nichts angeboten; echte Fehler bleiben Fehler", async () => {
    const { getSavedAddress } = await fns();
    login(C);
    S.fail = (q) => q.table === "saved_addresses";
    await expect(getSavedAddress()).rejects.toThrow();
    S.fail = null;
    await t.db.exec("alter table saved_addresses rename to saved_addresses_x");
    try {
      expect(await getSavedAddress()).toEqual({
        available: false,
        address: null,
      });
    } finally {
      await t.db.exec(
        "alter table saved_addresses_x rename to saved_addresses",
      );
    }
  });
  it("direkt an der Datenbank kommt niemand heran, auch kein Helfer und kein Admin", async () => {
    login(C);
    await (await fns()).saveAddress({ data: HOME });
    for (const who of [null, C, H, A]) {
      await expect(t.as(who, "select * from saved_addresses")).rejects.toThrow(
        /permission denied/,
      );
      await expect(t.as(who, "delete from saved_addresses")).rejects.toThrow(
        /permission denied/,
      );
    }
  });
  it("wird mit dem Konto gelöscht", async () => {
    const id = "c0000000-0000-4000-8000-000000000099";
    await t.sys(
      "insert into auth.users(id,email,email_confirmed_at) values($1,'weg@test.de',now())",
      [id],
    );
    await t.sys(
      "insert into saved_addresses(user_id,address,postal_code,district) values($1,'Talstraße 1','79102','Wiehre')",
      [id],
    );
    await t.sys("delete from auth.users where id=$1", [id]);
    expect(await t.sys("select 1 from saved_addresses")).toHaveLength(0);
  });
});
