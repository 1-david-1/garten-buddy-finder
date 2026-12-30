import { describe, expect, it } from "vitest";
import { jobStage } from "@/lib/job-stage";

describe("jobStage", () => {
  it("folgt dem Status des Auftrags", () => {
    expect(jobStage("open")).toBe(0);
    expect(jobStage("negotiating")).toBe(0);
    expect(jobStage("pending_helper")).toBe(1);
    expect(jobStage("assigned")).toBe(2);
    expect(jobStage("in_progress")).toBe(2);
  });

  it("bleibt beim letzten Schritt, solange die Zahlung offen ist oder geklärt wird", () => {
    for (const state of ["pending", "held", "releasing", "disputed"]) {
      expect(jobStage("completed", state)).toBe(3);
    }
    expect(jobStage("completed", "paid_out")).toBe(4);
    expect(jobStage("completed", null)).toBe(4);
  });

  it("zeigt keinen Fortschritt für stornierte Aufträge und Entwürfe", () => {
    expect(jobStage("cancelled")).toBeNull();
    expect(jobStage("draft")).toBeNull();
  });
});
