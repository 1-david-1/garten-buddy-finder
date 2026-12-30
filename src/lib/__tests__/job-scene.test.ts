import { describe, expect, it } from "vitest";
import { isUrgent, jobAction, jobHeadline } from "@/lib/job-scene";

const now = new Date("2027-01-10T12:00:00Z");
const later = "2027-01-12T09:00:00Z";
const earlier = "2027-01-08T09:00:00Z";

describe("jobAction: die eine Hauptaktion", () => {
  const job = {
    status: "assigned",
    paymentState: null,
    scheduledAt: later,
    hasHelper: true,
  };

  it("verlangt zuerst einen Termin, wenn noch keiner steht", () => {
    expect(jobAction({ ...job, scheduledAt: null }, now)).toBe("date");
    expect(
      jobAction({ ...job, status: "pending_helper", scheduledAt: null }, now),
    ).toBe("date");
  });

  it("bietet vor dem Termin die Nachricht an, danach den Abschluss", () => {
    expect(jobAction(job, now)).toBe("message");
    expect(jobAction({ ...job, scheduledAt: earlier }, now)).toBe("complete");
    expect(jobAction({ ...job, status: "in_progress" }, now)).toBe("complete");
  });

  it("führt nach der Arbeit zur Zahlung und dann zur Bewertung", () => {
    expect(
      jobAction({ ...job, status: "completed", paymentState: "pending" }, now),
    ).toBe("complete");
    expect(
      jobAction({ ...job, status: "completed", paymentState: "paid_out" }, now),
    ).toBe("review");
    expect(
      jobAction({ ...job, status: "completed", paymentState: "disputed" }, now),
    ).toBe("message");
  });

  it("lässt erst über einen neuen Terminvorschlag entscheiden", () => {
    expect(jobAction({ ...job, moved: true }, now)).toBeNull();
  });

  it("hat beim Wählen und nach Storno keine eigene Hauptaktion", () => {
    expect(
      jobAction({ ...job, status: "negotiating", hasHelper: false }, now),
    ).toBeNull();
    expect(jobAction({ ...job, status: "cancelled" }, now)).toBeNull();
  });
});

describe("jobHeadline: die Überschrift sagt, was los ist", () => {
  const job = {
    status: "negotiating",
    paymentState: null,
    scheduledAt: later,
    pendingOffers: 0,
  };

  it("unterscheidet zwischen warten und wählen", () => {
    expect(jobHeadline(job, now)).toBe("offers");
    expect(jobHeadline({ ...job, pendingOffers: 2 }, now)).toBe("choose");
    expect(jobHeadline({ ...job, status: "pending_helper" }, now)).toBe(
      "waitAccept",
    );
  });

  it("folgt Termin, Arbeit und Zahlung", () => {
    expect(
      jobHeadline({ ...job, status: "assigned", scheduledAt: null }, now),
    ).toBe("date");
    expect(jobHeadline({ ...job, status: "assigned" }, now)).toBe("ready");
    expect(
      jobHeadline({ ...job, status: "assigned", scheduledAt: earlier }, now),
    ).toBe("check");
    expect(jobHeadline({ ...job, status: "in_progress" }, now)).toBe("working");
    expect(
      jobHeadline({ ...job, status: "completed", paymentState: "held" }, now),
    ).toBe("pay");
    expect(
      jobHeadline(
        { ...job, status: "completed", paymentState: "disputed" },
        now,
      ),
    ).toBe("clarify");
    expect(
      jobHeadline(
        { ...job, status: "completed", paymentState: "paid_out" },
        now,
      ),
    ).toBe("done");
    expect(jobHeadline({ ...job, status: "cancelled" }, now)).toBe("cancelled");
  });

  it("stellt einen neuen Terminvorschlag des Helfers voran", () => {
    expect(jobHeadline({ ...job, status: "assigned", moved: true }, now)).toBe(
      "moved",
    );
    expect(isUrgent("moved")).toBe(true);
    expect(isUrgent("ready")).toBe(false);
  });
});
