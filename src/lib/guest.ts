/**
 * Umsehen ohne Konto: Gäste bekommen die echten Seiten der App, aber keine Rechte. Was sie sehen, kommt aus lib/guest-client.ts,
 * alles Weitere öffnet das Fenster zum Registrieren. Hier steht, wer Gast ist und welche Seiten offen sind.
 */
export type GuestRole = "customer" | "helper";

/** Was jemand gerade tun wollte. Steht im Titel des Fensters, das übrige Können eines Kontos darunter. */
export type GuestWish =
  | "person" // Helfer kennenlernen und buchen
  | "offer" // fertiges Angebot eines Helfers
  | "customer" // Auftrag eines Kunden
  | "post"
  | "message"
  | "listing" // selbst Leistungen anbieten
  | "availability"
  | "nearby"
  | "inbox"
  | "profile"
  | "account"; // alles, was keinen eigenen Namen hat

const CAN: Record<GuestRole, readonly GuestWish[]> = {
  customer: ["person", "post", "message", "inbox", "profile"],
  helper: ["customer", "listing", "message", "availability", "profile"],
};

/** Was ein Konto außer dem Gewünschten noch bringt. Höchstens vier Punkte, damit die Knöpfe am Handy im Bild bleiben. */
export function alsoPossible(wish: GuestWish, role: GuestRole): GuestWish[] {
  // Wer ein Angebot buchen wollte, braucht "Helfer buchen" nicht noch einmal.
  const same = wish === "offer" ? "person" : wish;
  return CAN[role].filter((w) => w !== same).slice(0, 4);
}

/** Hier fängt das Umsehen an: gleich bei den Leuten bzw. bei der Arbeit. */
export const GUEST_START = { customer: "/helpers", helper: "/marketplace" } as const;

const OPEN: Record<GuestRole, readonly string[]> = {
  customer: ["/dashboard", "/helpers", "/my-gigs", "/partner", "/service-listings"],
  helper: ["/dashboard", "/marketplace", "/gigs", "/partner", "/earnings", "/sell", "/service-listings"],
};

/** Alle Bereiche, die sonst ein Konto brauchen (src/routes/_authenticated). Ein Test vergleicht die Liste mit den Seiten. */
export const ACCOUNT_AREAS = [
  "admin", "create-gig", "dashboard", "earnings", "einfach", "eltern", "gigs", "helpers", "inbox", "marketplace",
  "messages", "my-gigs", "onboarding", "partner", "profile", "sell", "service-listings",
];

function pathOf(href: string): string {
  const path = new URL(href, "http://gast.invalid").pathname.replace(/\/+$/, "");
  return path || "/";
}

export function guestMayOpen(href: string, role: GuestRole): boolean {
  return OPEN[role].includes(pathOf(href));
}

/** Führt der Link in einen Bereich, der Gästen verschlossen ist? Öffentliche Seiten sind nie verschlossen. */
export function guestLocked(href: string, role: GuestRole): boolean {
  return ACCOUNT_AREAS.includes(pathOf(href).split("/")[1] ?? "") && !guestMayOpen(href, role);
}

export function wishFor(href: string, role: GuestRole): GuestWish {
  const helper = role === "helper";
  switch (pathOf(href).split("/")[1]) {
    case "helpers":
      return "person";
    case "service-listings":
      return "offer";
    case "marketplace":
    case "gigs":
      return "customer";
    case "partner":
      return helper ? "customer" : "person";
    case "create-gig":
    case "my-gigs":
      return "post";
    case "messages":
      return "message";
    case "sell":
      return "listing";
    case "dashboard":
      // Hier lassen sich nur freie Tage (Helfer) und Favoriten (Kunden) ändern.
      return helper ? "availability" : "person";
    case "inbox":
      return "inbox";
    case "profile":
      return "profile";
    default:
      return "account";
  }
}

/* Gemerkt wird nur in diesem Tab: weder Cookie noch dauerhaft gespeichert. */
const KEY = "gm-gast";
export interface GuestVisit {
  role: GuestRole;
  /** Zuletzt angesehene Seite, dorthin führt "Weiter umsehen" auf der Anmeldeseite */
  page: string;
}

export function readGuest(): GuestVisit | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<GuestVisit> | null;
    if (v?.role !== "customer" && v?.role !== "helper") return null;
    const page = typeof v.page === "string" && guestMayOpen(v.page, v.role) ? pathOf(v.page) : GUEST_START[v.role];
    return { role: v.role, page };
  } catch {
    return null;
  }
}

export function rememberGuest(role: GuestRole, page: string = GUEST_START[role]): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ role, page }));
  } catch {
    // Ohne Speicher (z. B. gesperrt) gibt es kein Umsehen, die Anmeldung bleibt der Weg.
  }
}

export function forgetGuest(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // nichts gemerkt, nichts zu vergessen
  }
}
