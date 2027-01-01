import { describe, expect, it } from "vitest";
import type { GuardianApprovalItem, GuardianChildOverview } from "../server/guardian.server";
import type { GuardianOfferItem } from "../server/youth-offers.server";
import { buildGuardianTodos, canWithdraw, childJobs, openDecisions } from "../simple-guardian";

const NOW = new Date("2027-01-10T12:00:00Z");
const approval = (id: string, status: string, gigStatus: string, scheduledAt: string | null, createdAt = "2027-01-09") =>
  ({ requestId: id, status, createdAt, job: { gigStatus, scheduledAt } }) as GuardianApprovalItem;
const offer = (id: string, kind: string, status: string, createdAt: string) =>
  ({ approvalId: id, kind, status, createdAt }) as GuardianOfferItem;
const child = (over: Partial<GuardianChildOverview>) =>
  ({ childId: "kind", childName: "Mia", consentGiven: true, approvals: [], offers: [], ...over }) as GuardianChildOverview;
const t = (key: string, vars?: Record<string, string | number>) => `${key.split(".").pop()}:${vars?.name}`;

describe("einfache Ansicht für Eltern", () => {
  it("legt offene Anfragen vor, die älteste zuerst", () => {
    const kids = [
      child({
        approvals: [approval("neu", "pending", "pending_helper", null, "2027-01-09"), approval("ja", "approved", "assigned", null)],
        offers: [offer("alt", "bid", "pending", "2027-01-07"), offer("weg", "listing", "expired", "2027-01-01")],
      }),
      child({ childId: "b", childName: "Ben", offers: [offer("mitte", "listing", "pending", "2027-01-08")] }),
    ];
    expect(openDecisions(kids).map((d) => d.id)).toEqual(["alt", "mitte", "neu"]);
    expect(buildGuardianTodos(kids, t).map((x) => x.text)).toEqual(["todoBid:Mia", "todoListing:Ben", "todoJob:Mia"]);
    expect(buildGuardianTodos(kids, t)[0].target).toEqual({ seite: "zustimmen", anfrage: "alt" });
  });

  it("erinnert zuerst an die fehlende Einwilligung", () => {
    expect(buildGuardianTodos([child({ consentGiven: false })], t)).toEqual([
      { key: "kind-consent", text: "todoConsent:Mia", target: { seite: "kind" } },
    ]);
  });

  it("trennt kommende und vergangene Termine", () => {
    const { coming, past } = childJobs(
      [
        child({
          approvals: [
            approval("später", "approved", "assigned", "2027-01-20T09:00:00Z"),
            approval("bald", "approved", "pending_helper", "2027-01-11T09:00:00Z"),
            approval("jetzt", "approved", "in_progress", "2027-01-10T11:00:00Z"),
            approval("abgesagt", "approved", "cancelled", "2027-01-15T09:00:00Z"),
            approval("fertig", "approved", "completed", "2027-01-02T09:00:00Z"),
            approval("nein", "declined", "cancelled", "2027-01-15T09:00:00Z"),
          ],
        }),
      ],
      NOW,
    );
    expect(coming.map((x) => x.item.requestId)).toEqual(["jetzt", "bald", "später"]);
    expect(past.map((x) => x.item.requestId)).toEqual(["abgesagt", "fertig"]);
  });

  it("lässt nur zurückziehen, solange die Arbeit nicht begonnen hat", () => {
    expect(canWithdraw(approval("a", "approved", "assigned", null))).toBe(true);
    for (const s of ["in_progress", "completed", "cancelled"]) expect(canWithdraw(approval("a", "approved", s, null))).toBe(false);
    expect(canWithdraw(approval("a", "pending", "pending_helper", null))).toBe(false);
  });
});
