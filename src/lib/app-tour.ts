/**
 * Führung durch die App: welche Schritte es je Rolle gibt, wann sie angeboten wird und wo die Karte steht.
 * Die Oberfläche dazu ist components/tour/app-tour.tsx.
 *
 * Ein Schritt zeigt auf ein echtes Bedienelement. Es trägt das Attribut data-tour="<name>". Wird so ein Element
 * umgebaut oder umbenannt, muss der Name mitwandern (app-tour.test.ts meldet fehlende Namen).
 */

export type TourAudience =
  | "customer"
  | "helper"
  | "youth"
  | "guardian"
  // Einfache Ansicht: Auftraggeber, Helfer, Eltern
  | "simple"
  | "simpleHelper"
  | "simpleParent";

export type TourPath =
  | "/dashboard"
  | "/helpers"
  | "/create-gig"
  | "/my-gigs"
  | "/messages"
  | "/profile"
  | "/marketplace"
  | "/gigs"
  | "/sell"
  | "/eltern"
  | "/einfach";

export interface TourStep {
  id: string;
  path: TourPath;
  /** Namen aus data-tour. Das erste sichtbare Element gewinnt. */
  targets: string[];
  /** Ersatz, falls die Seite das eigentliche Element nicht zeigt (z. B. weil Daten nicht geladen werden konnten). */
  fallback?: string[];
  title: string;
  text: string;
  /** Anderer Text, wenn auf dieses Element gezeigt wird (z. B. am Handy, wo ein Punkt unter „Mehr“ steht). */
  textFor?: Record<string, { title?: string; text: string }>;
  /** Der Schritt entfällt, wenn es das Element beim Start nicht gibt. */
  optional?: boolean;
}

const verification = (text: string): TourStep => ({
  id: "verification",
  path: "/profile",
  targets: ["verification"],
  fallback: ["account"],
  title: "app.tour.idTitle",
  text,
});

const account = (text: string): TourStep => ({
  id: "account",
  path: "/profile",
  targets: ["account"],
  title: "app.tour.accountTitle",
  text,
});

const messages = (text: string): TourStep => ({
  id: "messages",
  path: "/messages",
  targets: ["nav-messages", "nav-more"],
  title: "app.tour.messagesTitle",
  text,
  textFor: { "nav-more": { text: "app.tour.messagesMore" } },
});

const helperSteps = (youth: boolean): TourStep[] => [
  {
    id: "availability",
    path: "/dashboard",
    targets: ["availability"],
    fallback: ["nav-dashboard"],
    title: "app.tour.availabilityTitle",
    text: youth ? "app.tour.availabilityYouth" : "app.tour.availabilityText",
  },
  {
    id: "find-jobs",
    path: "/marketplace",
    targets: ["job-search"],
    fallback: ["nav-marketplace"],
    title: "app.tour.findJobsTitle",
    text: youth ? "app.tour.findJobsYouth" : "app.tour.findJobsText",
  },
  {
    id: "bookings",
    path: "/gigs",
    targets: ["nav-orders"],
    title: "app.tour.bookingsTitle",
    text: "app.tour.bookingsText",
  },
  {
    id: "listings",
    path: "/sell",
    targets: ["new-listing"],
    fallback: ["nav-sell", "nav-more"],
    title: "app.tour.listingsTitle",
    text: youth ? "app.tour.listingsYouth" : "app.tour.listingsText",
  },
  messages("app.tour.messagesHelper"),
  verification(youth ? "app.tour.idYouth" : "app.tour.idHelper"),
  account("app.tour.accountHelper"),
];

export const TOURS: Record<TourAudience, TourStep[]> = {
  customer: [
    {
      id: "ways",
      path: "/dashboard",
      targets: ["two-ways"],
      fallback: ["nav-dashboard"],
      title: "app.tour.waysTitle",
      text: "app.tour.waysText",
    },
    {
      id: "find-helpers",
      path: "/helpers",
      targets: ["helper-search"],
      fallback: ["nav-find-helpers"],
      title: "app.tour.findHelpersTitle",
      text: "app.tour.findHelpersText",
    },
    {
      id: "post-job",
      path: "/create-gig",
      targets: ["job-form"],
      fallback: ["nav-create-gig"],
      title: "app.tour.postJobTitle",
      text: "app.tour.postJobText",
    },
    {
      id: "my-jobs",
      path: "/my-gigs",
      targets: ["nav-my-gigs"],
      title: "app.tour.myJobsTitle",
      text: "app.tour.myJobsText",
    },
    messages("app.tour.messagesCustomer"),
    verification("app.tour.idCustomer"),
    account("app.tour.accountCustomer"),
  ],
  helper: helperSteps(false),
  youth: helperSteps(true),
  // Das Eltern-Konto spricht die Eltern überall mit „Sie“ an.
  guardian: [
    {
      id: "guardian-id",
      path: "/eltern",
      targets: ["guardian-id"],
      title: "app.tour.guardianIdTitle",
      text: "app.tour.guardianIdText",
    },
    {
      id: "guardian-child",
      path: "/eltern",
      targets: ["guardian-child", "guardian-no-child"],
      title: "app.tour.guardianChildTitle",
      text: "app.tour.guardianChildText",
      textFor: {
        "guardian-no-child": {
          title: "app.tour.guardianLinkTitle",
          text: "app.tour.guardianLinkText",
        },
      },
    },
    {
      id: "guardian-approvals",
      path: "/eltern",
      targets: ["guardian-approvals"],
      title: "app.tour.guardianApprovalsTitle",
      text: "app.tour.guardianApprovalsText",
      optional: true,
    },
    {
      id: "guardian-offers",
      path: "/eltern",
      targets: ["guardian-offers"],
      title: "app.tour.guardianOffersTitle",
      text: "app.tour.guardianOffersText",
      optional: true,
    },
    {
      id: "guardian-again",
      path: "/eltern",
      targets: ["tour-start"],
      title: "app.tour.againTitle",
      text: "app.tour.guardianAgainText",
    },
  ],
  simple: [
    {
      id: "simple-book",
      path: "/einfach",
      targets: ["simple-book"],
      title: "app.tour.simpleBookTitle",
      text: "app.tour.simpleBookText",
    },
    {
      id: "simple-post",
      path: "/einfach",
      targets: ["simple-post"],
      title: "app.tour.simplePostTitle",
      text: "app.tour.simplePostText",
    },
    {
      id: "simple-dates",
      path: "/einfach",
      targets: ["simple-nav-termine"],
      title: "app.tour.simpleDatesTitle",
      text: "app.tour.simpleDatesText",
    },
    {
      id: "simple-helpers",
      path: "/einfach",
      targets: ["simple-nav-helfer"],
      title: "app.tour.simpleHelpersTitle",
      text: "app.tour.simpleHelpersText",
    },
    {
      id: "simple-text",
      path: "/einfach",
      targets: ["simple-text-size"],
      title: "app.tour.simpleSizeTitle",
      text: "app.tour.simpleSizeText",
    },
  ],
  simpleHelper: [
    {
      id: "simple-requests",
      path: "/einfach",
      targets: ["simple-nav-anfragen"],
      title: "app.simpleHelper.tourRequestsTitle",
      text: "app.simpleHelper.tourRequestsText",
    },
    {
      id: "simple-work",
      path: "/einfach",
      targets: ["simple-work"],
      title: "app.simpleHelper.tourWorkTitle",
      text: "app.simpleHelper.tourWorkText",
    },
    {
      id: "simple-dates",
      path: "/einfach",
      targets: ["simple-nav-termine"],
      title: "app.tour.simpleDatesTitle",
      text: "app.simpleHelper.tourDatesText",
    },
    {
      id: "simple-messages",
      path: "/einfach",
      targets: ["simple-nav-nachrichten"],
      title: "app.simpleHelper.tourMessagesTitle",
      text: "app.simpleHelper.tourMessagesText",
    },
    {
      id: "simple-text",
      path: "/einfach",
      targets: ["simple-text-size"],
      title: "app.tour.simpleSizeTitle",
      text: "app.tour.simpleSizeText",
    },
  ],
  simpleParent: [
    {
      id: "simple-decide",
      path: "/einfach",
      targets: ["simple-nav-zustimmen"],
      title: "app.simpleParent.tourDecideTitle",
      text: "app.simpleParent.tourDecideText",
    },
    {
      id: "simple-dates",
      path: "/einfach",
      targets: ["simple-nav-termine"],
      title: "app.simpleParent.tourDatesTitle",
      text: "app.simpleParent.tourDatesText",
    },
    {
      id: "simple-child",
      path: "/einfach",
      targets: ["simple-nav-kind"],
      title: "app.simpleParent.tourChildTitle",
      text: "app.simpleParent.tourChildText",
    },
    {
      id: "simple-text",
      path: "/einfach",
      targets: ["simple-text-size"],
      title: "app.tour.simpleSizeTitle",
      text: "app.simpleParent.tourSizeText",
    },
  ],
};

/** Auf dieser Seite wird die Führung angeboten, und hier endet sie auch wieder. */
export const tourHome = (audience: TourAudience): TourPath =>
  TOURS[audience][0].path;

export const tourSteps = (
  audience: TourAudience,
  exists: (target: string) => boolean,
): TourStep[] =>
  TOURS[audience].filter((s) => !s.optional || s.targets.some(exists));

/** Welche Führung passt zum Konto? Reine Admin-Konten bekommen keine. */
export function tourAudience(
  roles: string[],
  signupRole: unknown,
): TourAudience | null {
  if (roles.includes("helper_youth")) return "youth";
  if (roles.some((r) => r.startsWith("helper_"))) return "helper";
  if (roles.includes("customer")) return "customer";
  return roles.length === 0 && signupRole === "guardian" ? "guardian" : null;
}

/* ------------------------------------------------------------------ *
 * Angebot nach der Registrierung
 * ------------------------------------------------------------------ */

/** "offer": gerade registriert, noch nicht gefragt. "seen": angenommen oder abgelehnt. */
export type TourState = "offer" | "seen";

const storageKey = (userId: string) => `gm-tour:v1:${userId}`;
/** Falls der Browser nichts speichern darf, gilt die Antwort wenigstens bis zum Neuladen. */
const memory = new Map<string, TourState>();

export function readTourState(userId: string): TourState | null {
  const kept = memory.get(userId);
  if (kept) return kept;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    return raw === "offer" || raw === "seen" ? raw : null;
  } catch {
    return null;
  }
}

export function writeTourState(userId: string, state: TourState): void {
  memory.set(userId, state);
  try {
    window.localStorage.setItem(storageKey(userId), state);
  } catch {
    // Speicher blockiert oder voll: siehe memory
  }
}

const NEW_ACCOUNT_DAYS = 7;

/**
 * Kunden und Helfer: Das Einrichten des Profils merkt das Angebot vor. Eltern-Konten überspringen diesen Schritt, deshalb
 * zählt bei ihnen, ob das Konto neu ist. Bestehende Konten werden nie ungefragt angesprochen.
 */
export function shouldOfferTour(
  audience: TourAudience | null,
  state: TourState | null,
  createdAt: string | undefined,
  now = Date.now(),
): boolean {
  if (!audience || state === "seen") return false;
  if (state === "offer") return true;
  const age = now - new Date(createdAt ?? NaN).getTime();
  return audience === "guardian" && age < NEW_ACCOUNT_DAYS * 86_400_000;
}

/* ------------------------------------------------------------------ *
 * Platz auf dem Bildschirm
 * ------------------------------------------------------------------ */

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface Size {
  width: number;
  height: number;
}

/** Abstand zum Bildschirmrand, zwischen Rahmen und Karte sowie zwischen Element und Rahmen */
const EDGE = 12;
const GAP = 14;
export const FRAME = 6;
/** Höhe der festen Kopfzeile und (nur am Handy) der festen Leiste unten */
export const HEADER = 72;
const TABBAR = 72;
/** So viel vom Element bleibt immer sichtbar, auch auf sehr kleinen Bildschirmen. */
const MIN_FRAME = 72;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, Math.max(min, max)));

/** Höchste Höhe des Rahmens, damit die Karte noch darunter passt */
export const maxFrameHeight = (card: Size, view: Size): number =>
  Math.max(MIN_FRAME, view.height - HEADER - GAP - card.height - EDGE);

/** Muss die Seite rollen, damit Element und Karte zusammen zu sehen sind? Liefert die Strecke in Pixeln. */
export function scrollNeeded(target: Box, card: Size, view: Size): number {
  const top = target.top - FRAME;
  const height = Math.min(
    target.height + 2 * FRAME,
    maxFrameHeight(card, view),
  );
  const floor = view.height - (view.width < 768 ? TABBAR : EDGE);
  const cardFits =
    top + height + GAP + card.height + EDGE <= view.height ||
    top - GAP - card.height >= EDGE;
  if (top >= HEADER && top + height <= floor && cardFits) return 0;
  return top - HEADER;
}

/**
 * Rahmen um das Element, auf den sichtbaren Bereich gekürzt. fixed: Element in Kopfzeile, Menü oder Leiste unten.
 * cut: Das Element geht unter dem Rahmen noch weiter.
 */
export function frameFor(
  target: Box,
  card: Size,
  view: Size,
  fixed: boolean,
): Box & { cut: boolean } {
  const left = Math.max(2, target.left - FRAME);
  const top = Math.max(2, target.top - FRAME);
  const right = Math.min(view.width - 2, target.left + target.width + FRAME);
  const bottom = Math.min(view.height - 2, target.top + target.height + FRAME);
  const full = Math.max(0, bottom - top);
  const height = fixed ? full : Math.min(full, maxFrameHeight(card, view));
  const cut = !fixed && top + height < target.top + target.height;
  return { left, top, width: Math.max(0, right - left), height, cut };
}

/** Die Karte steht neben dem Rahmen, ohne ihn zu verdecken, wenn irgendwo Platz ist. Ohne Rahmen: Mitte, am Handy unten. */
export function placeCard(
  frame: Box | null,
  card: Size,
  view: Size,
): { left: number; top: number } {
  const maxLeft = view.width - EDGE - card.width;
  const maxTop = view.height - EDGE - card.height;
  if (!frame) {
    const left = clamp((view.width - card.width) / 2, EDGE, maxLeft);
    return {
      left,
      top: clamp(
        view.width < 640 ? maxTop : (view.height - card.height) / 2,
        EDGE,
        maxTop,
      ),
    };
  }
  const right = frame.left + frame.width + GAP;
  const below = frame.top + frame.height + GAP;
  const above = frame.top - GAP - card.height;
  const before = frame.left - GAP - card.width;
  const alongside = clamp(frame.top, EDGE, maxTop);
  // Schmales mittig, Breites linksbündig
  const across = clamp(
    frame.width < card.width
      ? frame.left + (frame.width - card.width) / 2
      : frame.left,
    EDGE,
    maxLeft,
  );

  // Punkte im Menü links: Karte daneben, damit das Menü lesbar bleibt
  if (frame.left + frame.width < view.width / 3 && right <= maxLeft)
    return { left: right, top: alongside };
  if (below <= maxTop) return { left: across, top: below };
  if (above >= EDGE) return { left: across, top: above };
  if (right <= maxLeft) return { left: right, top: alongside };
  if (before >= EDGE) return { left: before, top: alongside };
  // Nirgends Platz: an den Rand, der weiter vom Element weg ist
  return {
    left: across,
    top:
      frame.top + frame.height / 2 < view.height / 2
        ? Math.max(EDGE, maxTop)
        : EDGE,
  };
}
