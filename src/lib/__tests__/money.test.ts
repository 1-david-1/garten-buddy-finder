import { describe, expect, it } from "vitest";
import { parseEuroToCents } from "@/lib/money";

describe("parseEuroToCents", () => {
  it.each([
    ["30", 3000],
    ["30,5", 3050],
    ["30.50", 3050],
    ["1.200,50", 120050],
    ["1.200", 120000],
    [" 45 € ", 4500],
  ])("liest %s", (text, cents) => expect(parseEuroToCents(text)).toBe(cents));
  it.each(["", "abc", "0", "-5", "12abc", "1,2,3", "3,999", "1e9"])("lehnt „%s“ ab", (text) =>
    expect(parseEuroToCents(text)).toBeNull(),
  );
});
