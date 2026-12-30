import { describe, expect, it } from "vitest";
import { buttonVariants } from "@/components/ui/button";

/*
 * Auf Touch-Geräten sollen Knöpfe mindestens 44 px hoch sein. Als feste Höhe würde das Knöpfe mit "h-auto"
 * (mehrzeiliger Text) zusammendrücken, deshalb darf es nur eine Mindesthöhe sein.
 */
describe("Knöpfe auf Touch-Geräten", () => {
  it.each(["default", "sm", "icon"] as const)(
    "Größe %s setzt eine Mindesthöhe, keine feste Höhe",
    (size) => {
      const classes = buttonVariants({ size, className: "h-auto" }).split(" ");
      expect(classes).toContain("pointer-coarse:min-h-11");
      expect(classes).not.toContain("pointer-coarse:h-11");
      expect(classes).not.toContain("pointer-coarse:size-11");
    },
  );

  it("Symbol-Knöpfe sind auch mindestens 44 px breit", () => {
    expect(buttonVariants({ size: "icon" }).split(" ")).toContain(
      "pointer-coarse:min-w-11",
    );
  });
});
