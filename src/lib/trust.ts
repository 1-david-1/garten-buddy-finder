/**
 * Vertrauens-Schild für Helfer: sagt auch dann etwas aus, wenn niemand bewertet hat.
 *
 * Helfer können minderjährig sein, deshalb:
 *  - keine Punkte, keine Rangliste, keine Sortierung danach
 *  - Pausen (Schule, Winter) ändern nichts, erledigte Aufträge zählen dauerhaft
 *  - Sicherheitsabbrüche und Absagen der Eltern zählen nie als Absage
 *  - "Nicht gekommen" zählt wie eine Absage, je Auftraggeber aber nur einmal: Es ist nur die Aussage einer Seite, und
 *    allein soll niemand einem Helfer das Schild nehmen können
 *  - Auftraggeber sehen nur das Schild. Zahlen und Gründe sieht nur der Helfer selbst.
 */

export type TrustLevel = "new" | "reliable" | "proven";

export interface TrustFacts {
  /** Ausweis bzw. Eltern-Freigabe geprüft, keine neue Prüfung verlangt, Konto nicht gesperrt */
  verified: boolean;
  completed: number;
  /** Bei wie vielen verschiedenen Auftraggebern? Verhindert Schilder durch Scheinaufträge mit einem Bekannten. */
  customers: number;
  /** Eigene Absagen nach einer Zusage in den letzten CANCEL_WINDOW_DAYS Tagen */
  cancelled: number;
  /** Wie viele Auftraggeber haben im selben Zeitraum gemeldet, dass der Helfer nicht gekommen ist? */
  noShows: number;
  rating: { average: number; count: number } | null;
}

export const TRUST_RULES = {
  reliable: { completed: 3, customers: 2, rating: 4 },
  proven: { completed: 10, customers: 4, rating: 4.5 },
} as const;
export const CANCEL_WINDOW_DAYS = 365;
/** Vorher zählen Bewertungen nicht: Eine einzelne schlechte soll niemandem das Schild nehmen. */
export const MIN_RATINGS = 3;

/** Eine Absage ist immer in Ordnung, danach eine auf zehn erledigte Aufträge. */
export const allowedCancellations = (completed: number) =>
  Math.max(1, Math.floor(completed / 10));

/** Der Absagegrund, den Auftraggeber dafür auswählen. Steht so in der Datenbank, deshalb nicht umformulieren. */
export const NO_SHOW_REASON = "Der Helfer ist nicht gekommen";

/** Nicht gekommen sein kann nur, wer zugesagt hat und wessen Termin schon begonnen hat. */
export const noShowPossible = (
  gig: { status: string; scheduled_at: string | null },
  now: Date = new Date(),
) =>
  (gig.status === "assigned" || gig.status === "in_progress") &&
  !!gig.scheduled_at &&
  new Date(gig.scheduled_at) <= now;

export type TrustCheckKey =
  "verified" | "completed" | "customers" | "cancelled" | "rating";

/** Welche Bedingungen des Schilds sind erfüllt? Die Bewertung taucht nur auf, wenn es genug davon gibt. */
export function trustChecks(
  facts: TrustFacts,
  level: Exclude<TrustLevel, "new">,
): { key: TrustCheckKey; met: boolean }[] {
  const rule = TRUST_RULES[level];
  return [
    { key: "verified", met: facts.verified },
    { key: "completed", met: facts.completed >= rule.completed },
    { key: "customers", met: facts.customers >= rule.customers },
    {
      key: "cancelled",
      met:
        facts.cancelled + facts.noShows <=
        allowedCancellations(facts.completed),
    },
    ...(facts.rating && facts.rating.count >= MIN_RATINGS
      ? [{ key: "rating" as const, met: facts.rating.average >= rule.rating }]
      : []),
  ];
}

/**
 * null heißt: kein Schild. Das ist Absicht und kein Makel: Wer schon Aufträge hatte, aber etwas nicht erfüllt, bekommt
 * nichts Negatives angehängt. "Neu dabei" steht nur bei Leuten, die wirklich neu sind.
 */
export function trustLevel(facts: TrustFacts): TrustLevel | null {
  const reached = (level: Exclude<TrustLevel, "new">) =>
    trustChecks(facts, level).every((c) => c.met);
  if (reached("proven")) return "proven";
  if (reached("reliable")) return "reliable";
  return facts.completed < TRUST_RULES.reliable.completed ? "new" : null;
}

/** Das nächste Schild, oder null, wenn das höchste schon da ist. */
export function nextTrustLevel(
  level: TrustLevel | null,
): Exclude<TrustLevel, "new"> | null {
  return level === "proven"
    ? null
    : level === "reliable"
      ? "proven"
      : "reliable";
}
