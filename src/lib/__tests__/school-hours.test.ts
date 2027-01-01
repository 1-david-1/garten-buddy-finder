import { describe, expect, it } from "vitest";
import { bidCoverageReason, coverageReason, type FinalTerms, type FirstApproval, type StandingApproval } from "@/lib/approval-coverage";
import { berlinWallTimeToDate } from "@/lib/berlin-time";
import { inPossibleSchoolTime, isSchoolDay, schoolMorningProblem } from "@/lib/school-hours";

// Dienstag 12.01.2027 ist Schultag, Freitag 15.01.2027 auch, Dienstag 05.01.2027 liegt in den Weihnachtsferien.
const at = (day: number, h: number, m = 0) => berlinWallTimeToDate(2027, 1, day, h, m);
const YOUNG = "2012-05-01"; // 14
const OLDER = "2010-05-01"; // 16

describe("Schultage", () => {
  it("Werktage ja, Wochenende, Feiertage und Ferien nein", () => {
    expect(isSchoolDay("2027-01-12")).toBe(true);
    for (const d of ["2027-01-16", "2027-01-17", "2027-01-05", "2027-05-06", "2027-03-25", "2027-09-10"]) expect(isSchoolDay(d)).toBe(false);
    expect(isSchoolDay("2027-09-13")).toBe(true); // erster Schultag nach den Sommerferien
  });
});

describe("Vormittag", () => {
  it("bis 13:00 Uhr gesperrt, auch freitags, aber nicht samstags und in den Ferien", () => {
    expect(schoolMorningProblem(at(12, 12, 59))).not.toBeNull();
    expect(schoolMorningProblem(at(15, 9))).not.toBeNull();
    expect(schoolMorningProblem(at(12, 13))).toBeNull();
    expect(schoolMorningProblem(at(16, 9))).toBeNull();
    expect(schoolMorningProblem(at(5, 9))).toBeNull();
  });
  it("gilt in deutscher Ortszeit, auch im Sommer", () => {
    expect(schoolMorningProblem(berlinWallTimeToDate(2027, 6, 8, 12, 30))).not.toBeNull();
    expect(schoolMorningProblem(berlinWallTimeToDate(2027, 6, 8, 13, 0))).toBeNull();
  });
});

describe("Mögliche Schulzeit am Nachmittag", () => {
  it("unter 16 bis 16:00, ab 16 bis 17:40, freitags nie", () => {
    expect(inPossibleSchoolTime(at(12, 15, 30), YOUNG)).toBe(true);
    expect(inPossibleSchoolTime(at(12, 16), YOUNG)).toBe(false);
    expect(inPossibleSchoolTime(at(12, 17, 39), OLDER)).toBe(true);
    expect(inPossibleSchoolTime(at(12, 17, 40), OLDER)).toBe(false);
    expect(inPossibleSchoolTime(at(15, 14), OLDER)).toBe(false);
    expect(inPossibleSchoolTime(at(5, 14), OLDER)).toBe(false);
  });
  it("es zählt das Alter am Einsatztag, ohne Geburtsdatum das längere Fenster", () => {
    expect(inPossibleSchoolTime(at(12, 16, 30), "2011-01-12")).toBe(true); // wird an dem Tag 16
    expect(inPossibleSchoolTime(at(12, 16, 30), "2011-01-13")).toBe(false);
    expect(inPossibleSchoolTime(at(12, 16, 30), null)).toBe(true);
  });
});

describe("Dauerfreigabe und mögliche Schulzeit", () => {
  const final: FinalTerms = { gigId: "g", customerId: "c", priceCents: 3000, serviceType: "laub", location: "Ort", description: null, when: "Di 14:00" };
  const standing = (askSchoolTime?: boolean): StandingApproval => ({ scope: "customer", customerId: "c", gigId: null, acknowledgesRisky: false, askSchoolTime });
  const first = (when: string): FirstApproval => ({ bidCents: 3000, serviceType: "laub", location: "Ort", description: null, when });
  const reason = (s: StandingApproval | null, f: FirstApproval | null, inSchoolTime = true) => coverageReason({ standing: s, first: f, final, inSchoolTime });

  it("fragt trotz Dauerfreigabe nach, außer die Eltern haben es abgestellt", () => {
    expect(reason(standing(true), null)).toBeNull();
    expect(reason(standing(), null)).toBeNull();
    expect(reason(standing(false), null)).toBe("standing_customer");
    expect(reason(standing(true), null, false)).toBe("standing_customer");
    expect(bidCoverageReason({ standing: standing(true), first: null, job: final, inSchoolTime: true })).toBeNull();
  });
  it("fragt nicht doppelt, wenn die Eltern genau diesen Termin schon freigegeben haben", () => {
    expect(reason(standing(true), first("Di 14:00"))).toBe("standing_customer");
    expect(reason(null, first("Di 14:00"))).toBe("unchanged_since_first_approval");
  });
  it("war der Termin bei der ersten Freigabe noch offen oder ein anderer, wird gefragt", () => {
    expect(reason(null, first("Termin wird noch abgestimmt"))).toBeNull();
    expect(reason(standing(true), first("Di 17:00"))).toBeNull();
  });
  it("die abgestellte Nachfrage eines anderen Auftraggebers zählt nicht", () => {
    expect(reason({ ...standing(false), customerId: "x" }, first("Termin wird noch abgestimmt"))).toBeNull();
  });
});
