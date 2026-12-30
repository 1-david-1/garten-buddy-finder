import { describe, expect, it } from "vitest";
import { jobSigns, sortJobs } from "@/lib/job-overview";

const gig = (
  id: string,
  service_type: string,
  status: string,
  created_at = "2027-01-01T00:00:00Z",
) => ({ id, service_type, status, created_at });

describe("sortJobs", () => {
  it("stellt nach vorn, wo jemand etwas tun muss, danach den nächsten Termin", () => {
    const jobs = [
      { id: "ohne", urgent: false, scheduled_at: null },
      { id: "spaet", urgent: false, scheduled_at: "2027-03-02T00:00:00Z" },
      { id: "frueh", urgent: false, scheduled_at: "2027-03-01T00:00:00Z" },
      { id: "dran", urgent: true, scheduled_at: null },
    ];
    expect(sortJobs(jobs).map((j) => j.id)).toEqual([
      "dran",
      "frueh",
      "spaet",
      "ohne",
    ]);
  });
});

describe("jobSigns: ein Schild je Stelle im Garten", () => {
  it("fasst Aufträge am selben Objekt zusammen", () => {
    const signs = jobSigns([
      gig("a", "unkraut", "open"),
      gig("b", "blumenbeete", "open"),
      gig("c", "heckenschnitt", "open"),
    ]);
    expect(signs.map((s) => [s.job.id, s.more])).toEqual([
      ["a", 1],
      ["c", 0],
    ]);
  });
  it("kommt mit unbekannten Leistungen zurecht", () => {
    expect(jobSigns([gig("a", "etwas ganz anderes", "open")])).toHaveLength(1);
  });
});
