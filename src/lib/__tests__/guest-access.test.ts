import { existsSync, readFileSync, readdirSync } from "node:fs";
import { QueryObserver, MutationObserver } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACCOUNT_AREAS, GUEST_START, alsoPossible, guestLocked, guestMayOpen, readGuest, rememberGuest, wishFor, type GuestWish } from "@/lib/guest";
import { guestDe, guestEn } from "@/lib/i18n-guest";
import { GuestClient, asHelpers, asJobs, asListings } from "@/lib/guest-client";
import type { GuestMarket } from "@/lib/guest.functions";

/* Umsehen ohne Konto: echte Seiten, aber keine Rechte. */

const getUser = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser } } }));

const store = new Map<string, string>();
vi.stubGlobal("sessionStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
});
beforeEach(() => store.clear());

const texts = { t: (k: string) => k, service: (s: string) => (s === "laub" ? "Laub entfernen" : s) };
const market: GuestMarket = {
  helpers: [{ id: "h1", pro: false, city: "Freiburg", rating: null, reviewCount: 0, availableToday: true, serviceTypes: ["laub"], fromPriceCents: 1500, trustLevel: "new" }],
  listings: [{ id: "l1", pro: true, serviceType: "laub", listingType: "fixed_price", priceCents: 4000, auctionEndTime: null, city: "Freiburg", createdAt: "2026-12-01T08:00:00Z", trustLevel: null }],
  jobs: [{ id: "a1", serviceType: "laub", budgetCents: 3000, district: "Wiehre", day: "2027-01-10", durationMinutes: 60, negotiating: false, createdAt: "2026-12-01T08:00:00Z" }],
};

describe("Schranke vor dem angemeldeten Bereich", () => {
  type Guard = (o: { location: { href: string } }) => Promise<unknown>;
  const open = async (href: string) => {
    const { Route } = await import("@/routes/_authenticated/route");
    return (Route.options.beforeLoad as unknown as Guard)({ location: { href } });
  };
  const nobody = { data: { user: null }, error: null };
  beforeEach(() => getUser.mockReset().mockResolvedValue(nobody));

  it.each(["/dashboard", "/helpers", "/my-gigs", "/marketplace"])("%s bleibt ohne Umsehen zu", async (href) => {
    await expect(open(href)).rejects.toMatchObject({ options: { to: "/auth" } });
  }, 20_000);

  it.each([
    "/admin", "/profile", "/inbox", "/messages", "/messages/1", "/helpers/1", "/service-listings/1", "/partner/1",
    "/onboarding", "/eltern", "/einfach", "/create-gig?service=laub", "/sell/new", "/helpers/../admin", "/marketplace",
  ])("%s bleibt auch Gästen (Kundenseite) zu", async (href) => {
    rememberGuest("customer");
    await expect(open(href)).rejects.toMatchObject({ options: { to: "/auth" } });
  });

  it("lässt Gäste ohne Nutzer auf die offenen Seiten", async () => {
    rememberGuest("customer");
    await expect(open("/helpers")).resolves.toEqual({ user: null, guest: "customer" });
    await expect(open("/my-gigs")).resolves.toEqual({ user: null, guest: "customer" });
    rememberGuest("helper");
    await expect(open("/marketplace")).resolves.toEqual({ user: null, guest: "helper" });
  });

  it("macht aus Angemeldeten nie Gäste", async () => {
    rememberGuest("customer");
    getUser.mockResolvedValue({ data: { user: { id: "x" } }, error: null });
    await expect(open("/helpers")).resolves.toEqual({ user: { id: "x" }, guest: null });
    expect(readGuest()).toBeNull();
  });

  it("glaubt nur sauber gemerkten Angaben", () => {
    store.set("gm-gast", JSON.stringify({ role: "admin", page: "/admin" }));
    expect(readGuest()).toBeNull();
    store.set("gm-gast", JSON.stringify({ role: "helper", page: "//boese.example" }));
    expect(readGuest()).toEqual({ role: "helper", page: GUEST_START.helper });
  });
});

describe("Seiten", () => {
  it("kennt jeden Bereich, der ein Konto braucht", () => {
    const areas = readdirSync("src/routes/_authenticated")
      .map((f) => f.replace(/\.tsx$/, "").split(".")[0])
      .filter((f) => f !== "route" && !f.startsWith("-"));
    expect([...new Set(areas)].sort()).toEqual([...ACCOUNT_AREAS].sort());
  });
  it("sagt je nach Link, wofür das Konto da ist", () => {
    expect(guestLocked("/helpers/h1", "customer")).toBe(true);
    expect(guestLocked("/auth?mode=signup", "customer")).toBe(false);
    expect(guestLocked("/datenschutz", "helper")).toBe(false);
    expect(guestMayOpen("/sell", "customer")).toBe(false);
    expect([wishFor("/helpers/h1", "customer"), wishFor("/create-gig", "customer"), wishFor("/messages", "helper"), wishFor("/profile", "helper"), wishFor("/eltern", "helper")]).toEqual(["person", "post", "message", "profile", "account"]);
  });
  it("nennt im Fenster das Gewünschte und darunter nur, was sonst noch geht", () => {
    const wishes: GuestWish[] = ["person", "offer", "customer", "post", "message", "listing", "availability", "nearby", "inbox", "profile", "account"];
    for (const role of ["customer", "helper"] as const)
      for (const wish of wishes) {
        const also = alsoPossible(wish, role);
        expect(also).not.toContain(wish);
        expect(also).toHaveLength(4);
        for (const texts of [guestDe, guestEn]) {
          expect(texts[`guest.gate.${wish}`], wish).toBeTruthy();
          for (const w of also) expect(texts[`guest.can.${w}`], w).toBeTruthy();
        }
      }
  });
});

describe("Datenzugang für Gäste", () => {
  it("beantwortet Abfragen selbst und ruft die Serverfunktion der Seite nie auf", async () => {
    const load = vi.fn(async () => market);
    const client = new GuestClient("customer", texts, vi.fn(), load);
    const server = vi.fn();
    for (const key of ["my-roles", "my-gigs", "marketplace-helpers", "service-listings", "available-gigs", "unbekannt"]) {
      const o = new QueryObserver(client, { queryKey: [key], queryFn: server });
      const r = await o.refetch();
      expect(r.isError, key).toBe(key === "unbekannt");
    }
    expect(server).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("öffnet bei jeder Aktion das Fenster, statt etwas abzuschicken", async () => {
    const ask = vi.fn();
    const send = vi.fn();
    const done = vi.fn();
    const client = new GuestClient("customer", texts, ask, async () => market);
    const o = new MutationObserver(client, { mutationFn: send, onSuccess: done, onError: done });
    await o.mutate(undefined as never).catch(() => {});
    expect(ask).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    expect(done).not.toHaveBeenCalled();
  });

  it("hat für jede Abfrage der offenen Seiten eine Antwort", () => {
    const pages = ["earnings", "gigs", "helpers/index", "marketplace", "my-gigs", "partner/index", "sell/index", "sell/route", "service-listings/index", "dashboard"]
      .map((p) => `src/routes/_authenticated/${p}.tsx`)
      .concat(["customer-dashboard", "helper-dashboard", "helper-requests", "helper-widgets", "job-reminders"].map((p) => `src/components/dashboard/${p}.tsx`), "src/components/my-offers-card.tsx", "src/lib/use-app-nav.tsx", "src/lib/use-reschedule.ts", "src/hooks/use-is-employer.ts");
    // Erst nach einem Klick, den Gäste nicht haben (eigener Auftrag, gewählter Helfer)
    const later = ["negotiations", "helper-booking-info", "gig-review-of-customer"];
    const answers = readFileSync("src/lib/guest-client.ts", "utf-8");
    for (const page of pages.filter((p) => existsSync(p)))
      for (const [, key] of readFileSync(page, "utf-8").matchAll(/useQuery\((?:[^;]*?)queryKey: \[\s*"([^"]+)"/g))
        if (!later.includes(key)) expect(answers, `${page}: ${key}`).toContain(`"${key}":`);
  });

  it("zeigt echte Einträge ohne Namen und filtert Angebote", () => {
    expect(asHelpers(market, texts).helpers[0]).toMatchObject({ displayName: "guest.kind.adult", postalCode: null, bio: null, businessName: null });
    expect(asJobs(market, texts).gigs[0]).toMatchObject({ title: "Laub entfernen", customer_id: "", description: null, profiles: null });
    expect(asListings(market, ["service-listings", "laub", "all", "all"], texts)).toHaveLength(1);
    expect(asListings(market, ["service-listings", "", "rasenmähen", "all"], texts)).toHaveLength(0);
  });
});
