import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { rpcError } from "@/lib/rpc-errors";

const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/20261225000000_security_lockdown.sql"), "utf-8");
const codes = [...new Set([...sql.matchAll(/RAISE EXCEPTION '([a-z_]+)(?::%)?'/g)].map((m) => m[1]))];

describe("rpcError", () => {
  it("übersetzt jeden Fehlercode der Datenbank in einen deutschen Satz", () => {
    expect(codes.length).toBeGreaterThan(20);
    expect(codes.filter((c) => /^[a-z_]+$/.test(rpcError({ message: c }).message))).toEqual([]);
  });
  it("nennt bei zu niedrigem Gebot den Mindestbetrag", () => {
    expect(rpcError({ message: "bid_too_low:1550" }).message).toMatch(/15,50/);
  });
  it("verwechselt ähnliche Codes nicht", () => {
    expect(rpcError({ message: "auction_not_ended_yet" }).message).not.toBe(rpcError({ message: "auction_ended" }).message);
  });
  it("reicht deutsche Meldungen aus Datenbank-Regeln durch, technische Meldungen nicht", () => {
    expect(rpcError({ message: "Der Betrag darf höchstens 500 € sein." }).message).toBe("Der Betrag darf höchstens 500 € sein.");
    expect(rpcError({ message: 'new row violates row-level security policy for table "gigs"' }).message).not.toMatch(/row-level/);
    expect(rpcError({ message: "permission denied for table gigs" }).message).not.toMatch(/permission/);
  });
});
