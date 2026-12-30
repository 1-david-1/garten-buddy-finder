import { guardianReturnPath } from "@/lib/guardian-return-path";

/** Wohin es nach der Anmeldung per E-Mail geht. Erlaubt sind nur Eltern-Einladung und Eltern-Dashboard, nie fremde Seiten. */
export function loginNextPath(value: unknown): string | undefined {
  if (typeof value === "string" && /^\/eltern-einladung\/[a-f0-9]{64}$/.test(value)) return value;
  return guardianReturnPath(value);
}
