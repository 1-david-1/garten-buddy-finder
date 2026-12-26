import { describe, expect, it } from "vitest";
import { daytimeAt } from "@/lib/daytime";

describe("Tag und Nacht in Freiburg", () => {
  it.each([
    ["2026-12-26T12:00:00+01:00", "day"],
    ["2026-12-26T16:30:00+01:00", "day"],
    ["2026-12-26T17:30:00+01:00", "night"],
    ["2026-12-26T07:15:00+01:00", "night"],
    ["2026-12-26T08:15:00+01:00", "day"],
    ["2026-06-21T21:30:00+02:00", "day"],
    ["2026-06-21T22:40:00+02:00", "night"],
    ["2026-06-21T05:15:00+02:00", "day"],
    ["2026-03-20T00:00:00+01:00", "night"],
  ])("%s ist %s", (time, expected) => {
    expect(daytimeAt(new Date(time))).toBe(expected);
  });
});
