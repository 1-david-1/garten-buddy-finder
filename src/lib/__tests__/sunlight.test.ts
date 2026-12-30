import { describe, expect, it } from "vitest";
import { berlinParts, berlinWallTimeToDate } from "@/lib/berlin-time";
import { lightAt, sunset, timeHints } from "@/lib/sunlight";

const at = (y: number, m: number, d: number, h: number, min = 0) =>
  berlinWallTimeToDate(y, m, d, h, min);

describe("lightAt: Licht wie zum Termin", () => {
  it("mittags hell, bei tiefer Sonne warm, nach der Dämmerung Nacht", () => {
    expect(lightAt(at(2027, 6, 15, 13)).phase).toBe("day");
    expect(lightAt(at(2027, 6, 15, 20, 45)).phase).toBe("low");
    expect(lightAt(at(2027, 6, 15, 21, 50)).phase).toBe("dusk");
    expect(lightAt(at(2027, 6, 16, 1)).phase).toBe("night");
  });

  it("derselbe Nachmittag ist im Winter dunkel und im Sommer hell", () => {
    expect(lightAt(at(2027, 1, 15, 18)).phase).toBe("night");
    expect(lightAt(at(2027, 7, 15, 18)).phase).toBe("day");
  });

  it("tiefe Sonne ist wärmer als hohe", () => {
    const [r, , b] = lightAt(at(2027, 6, 15, 20, 45)).tint;
    const noon = lightAt(at(2027, 6, 15, 13)).tint;
    expect(r / b).toBeGreaterThan(noon[0] / noon[2]);
  });
});

describe("sunset: auf ein paar Minuten genau", () => {
  // Freiburg, laut amtlichen Tabellen etwa 21:33 und 16:37 Uhr
  it.each([
    [at(2027, 6, 21, 9), 21, 33],
    [at(2027, 12, 21, 9), 16, 37],
  ])("%s", (day, hour, minute) => {
    const { hour: h, minute: m } = berlinParts(sunset(day));
    expect(Math.abs(h * 60 + m - (hour * 60 + minute))).toBeLessThan(8);
  });
});

describe("timeHints: was an dieser Uhrzeit zu bedenken ist", () => {
  const hints = (service: string, date: Date, minutes = 60) =>
    timeHints(service, date, minutes);

  it("ein normaler Werktag braucht keinen Hinweis", () => {
    expect(hints("rasenmähen", at(2027, 6, 15, 10))).toEqual([]);
  });
  it("Dunkelheit zählt auch, wenn sie erst während der Arbeit kommt", () => {
    expect(hints("blumenbeete", at(2027, 12, 14, 16), 60)).toEqual([]);
    expect(hints("blumenbeete", at(2027, 12, 14, 16), 120)).toEqual(["dark"]);
  });
  it("Sonntag, Feiertag und Abend: nur bei Arbeiten mit Motorgerät", () => {
    expect(hints("rasenmähen", at(2027, 6, 13, 11))).toEqual(["quiet"]);
    expect(hints("blumenbeete", at(2027, 6, 13, 11))).toEqual([]);
    // Fronleichnam, in Baden-Württemberg ein Feiertag
    expect(hints("heckenschnitt", at(2027, 5, 27, 11))).toEqual(["quiet"]);
    expect(hints("rasenmähen", at(2027, 6, 15, 19, 30), 60)).toEqual(["quiet"]);
    expect(hints("rasenmähen", at(2027, 6, 15, 6, 30))).toEqual(["quiet"]);
  });
});
