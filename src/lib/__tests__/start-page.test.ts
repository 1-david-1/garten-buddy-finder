import type { User } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { startPage } from "../start-page";

const user = (fields: object) => fields as User;

describe("Startseite nach der Anmeldung", () => {
  it("folgt der Einstellung am Konto", () => {
    expect(startPage(user({ app_metadata: { start_page: "admin" } }))).toBe("/admin");
  });
  it("alle anderen landen auf der Übersicht, fremde Ziele zählen nicht", () => {
    for (const app_metadata of [undefined, {}, { start_page: "https://fremd.example" }, { start_page: "/admin" }])
      expect(startPage(user({ app_metadata }))).toBe("/dashboard");
    expect(startPage(null)).toBe("/dashboard");
  });
  it("was jemand selbst am Konto ändern kann, zählt nicht", () => {
    expect(startPage(user({ app_metadata: {}, user_metadata: { start_page: "admin" } }))).toBe("/dashboard");
  });
});
