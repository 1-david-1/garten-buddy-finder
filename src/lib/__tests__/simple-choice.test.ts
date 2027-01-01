import { afterEach, describe, expect, it, vi } from "vitest";
import {
  rememberSimpleView,
  simpleRoleOf,
  simpleTargetFor,
  simpleViewOf,
  usesSimpleView,
} from "../simple-choice";

afterEach(() => vi.unstubAllGlobals());

describe("gemerkte einfache Ansicht", () => {
  it("gilt je Person und nur, bis sie abgewählt wird", () => {
    const store = new Map<string, string>();
    const localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    vi.stubGlobal("window", { localStorage });
    vi.stubGlobal("localStorage", localStorage);
    rememberSimpleView("a", "helper");
    expect([simpleViewOf("a"), simpleViewOf("b"), simpleViewOf(undefined)]).toEqual(["helper", null, null]);
    rememberSimpleView("a", null);
    expect(usesSimpleView("a")).toBe(false);
    // Wer die Ansicht schon vorher benutzt hat, behält sie.
    store.set("gm-simple-on:alt", "1");
    expect(simpleViewOf("alt")).toBe("employer");
    store.set("gm-simple-on:alt", "quatsch");
    expect(simpleViewOf("alt")).toBeNull();
  });
  it("gesperrter Speicher stört nicht", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("gesperrt"); }, setItem: () => { throw new Error("gesperrt"); } });
    expect(() => rememberSimpleView("a", "employer")).not.toThrow();
    expect(usesSimpleView("a")).toBe(false);
  });
  it("richtet sich nach der Rolle", () => {
    expect(simpleRoleOf(["customer"], "customer")).toBe("employer");
    expect(simpleRoleOf(["customer", "helper_adult"], "helper")).toBe("helper");
    expect(simpleRoleOf(["helper_youth"], "helper")).toBe("helper");
    expect(simpleRoleOf([], "guardian")).toBe("guardian");
    expect(simpleRoleOf([], "customer")).toBeNull();
    expect(simpleRoleOf(["admin"], "guardian")).toBeNull();
  });
  it("leitet nur Seiten um, die es auch einfach gibt", () => {
    expect(simpleTargetFor("employer", "/dashboard")).toEqual({});
    expect(simpleTargetFor("employer", "/my-gigs/")).toEqual({ seite: "termine" });
    expect(simpleTargetFor("employer", "/messages/123")).toEqual({ seite: "helfer" });
    expect(simpleTargetFor("helper", "/gigs")).toEqual({ seite: "anfragen" });
    expect(simpleTargetFor("helper", "/marketplace")).toEqual({ seite: "arbeit" });
    expect(simpleTargetFor("helper", "/messages/123")).toEqual({ seite: "nachrichten" });
    for (const p of ["/profile", "/einfach", "/eltern", "/helpers", "/messages-alt"]) {
      expect(simpleTargetFor("employer", p)).toBeNull();
      expect(simpleTargetFor("helper", p)).toBeNull();
    }
  });
  it("führt Eltern direkt zur Anfrage aus der E-Mail", () => {
    const to = (search: object) => simpleTargetFor("guardian", "/eltern", search);
    expect(to({})).toEqual({});
    expect(to({ request: "a1", aktion: "freigeben" })).toEqual({ seite: "zustimmen", anfrage: "a1" });
    expect(to({ request: "a1", aktion: "melden" })).toEqual({ seite: "zustimmen", anfrage: "a1", melden: true });
    expect(to({ angebot: "b2" })).toEqual({ seite: "zustimmen", anfrage: "b2" });
    expect(simpleTargetFor("guardian", "/gigs")).toBeNull();
  });
});
