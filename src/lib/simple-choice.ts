import type { SimpleTarget } from "@/lib/simple-view";

/** Wer die einfache Ansicht benutzt. Jede Rolle hat dort eigene Seiten. */
export const SIMPLE_ROLES = ["employer", "helper", "guardian"] as const;
export type SimpleRole = (typeof SIMPLE_ROLES)[number];

/** Gleiche Regel wie im Dashboard: Wer eine Helfer-Rolle hat, sieht die Helfer-Seiten. Eltern-Konten haben keine Rolle. */
export function simpleRoleOf(roles: string[], signupRole: unknown): SimpleRole | null {
  if (roles.some((r) => r.startsWith("helper_"))) return "helper";
  if (roles.includes("customer")) return "employer";
  return roles.length === 0 && signupRole === "guardian" ? "guardian" : null;
}

/**
 * Merkt sich je Person auf diesem Gerät, dass sie die einfache Ansicht benutzt, und in welcher Rolle. Anmeldung und Links aus
 * E-Mails führen dann gleich dorthin, bis jemand „Zur normalen Ansicht“ drückt.
 */
const storageKey = (userId: string) => `gm-simple-on:${userId}`;

export function simpleViewOf(userId: string | undefined): SimpleRole | null {
  if (!userId || typeof window === "undefined") return null;
  try {
    const saved = localStorage.getItem(storageKey(userId));
    // „1“ stammt aus der Zeit, als es die Ansicht nur für Auftraggeber gab.
    return saved === "1" ? "employer" : (SIMPLE_ROLES.find((r) => r === saved) ?? null);
  } catch {
    return null;
  }
}

export const usesSimpleView = (userId: string | undefined): boolean => simpleViewOf(userId) !== null;

/** role null: wieder die normale Ansicht */
export function rememberSimpleView(userId: string | undefined, role: SimpleRole | null): void {
  if (!userId) return;
  try {
    if (role) localStorage.setItem(storageKey(userId), role);
    else localStorage.removeItem(storageKey(userId));
  } catch {
    // Speicher gesperrt: Dann gilt die Wahl nur für diesen Besuch.
  }
}

/** Seiten der normalen Ansicht und ihre Stelle in der einfachen */
const PLACES: Record<SimpleRole, Record<string, SimpleTarget>> = {
  employer: {
    "/dashboard": {},
    "/my-gigs": { seite: "termine" },
    "/messages": { seite: "helfer" },
  },
  helper: {
    "/dashboard": {},
    "/gigs": { seite: "anfragen" },
    "/marketplace": { seite: "arbeit" },
    "/messages": { seite: "nachrichten" },
  },
  guardian: { "/dashboard": {}, "/eltern": {} },
};

/** Die passende Stelle in der einfachen Ansicht. null: Diese Seite gibt es nur in der normalen. */
export function simpleTargetFor(
  role: SimpleRole,
  pathname: string,
  search: { request?: unknown; angebot?: unknown; aktion?: unknown } = {},
): SimpleTarget | null {
  const path = pathname.replace(/\/+$/, "");
  const place = PLACES[role][path.startsWith("/messages/") ? "/messages" : path] ?? null;
  if (role !== "guardian" || path !== "/eltern") return place;
  // Links aus den Eltern-Mails nennen die Anfrage, um die es geht.
  const id = [search.request, search.angebot].find((v) => typeof v === "string");
  if (typeof id !== "string") return place;
  return { seite: "zustimmen", anfrage: id, ...(search.aktion === "melden" ? { melden: true } : {}) };
}
