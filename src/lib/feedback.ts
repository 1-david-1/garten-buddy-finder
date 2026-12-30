/**
 * Wann fragen wir nach dem Nutzungserlebnis mit der App? Logik ohne React, daher testbar.
 *
 * Gefragt wird erst nach MIN_JOBS erledigten Aufträgen, nie gleich nach dem Öffnen und nie, solange etwas offen ist.
 * Einmal gezeigt ist einmal gefragt, auch wenn jemand die Karte nur übergeht. Nach MAX_ASKS Fragen ohne Antwort ist Schluss.
 * Was schon gefragt wurde, merkt sich nur der Browser. Der Server erfährt davon nichts.
 */

export const FEEDBACK_MOODS = ["good", "ok", "bad"] as const;
export type FeedbackMood = (typeof FEEDBACK_MOODS)[number];
export const MAX_COMMENT = 500;

export const MIN_JOBS = 2;
/** So lange muss die App schon offen sein. Wer gerade erst gekommen ist, will etwas erledigen. */
export const SETTLE_MS = 60_000;
export const PAUSE_DAYS = 90;
export const PAUSE_AFTER_ANSWER_DAYS = 365;
export const MAX_ASKS = 2;

export interface FeedbackState {
  /** Fragen ohne Antwort */
  asks: number;
  /** Frühestens dann wieder (ISO) */
  notBefore: string | null;
}

export const EMPTY_FEEDBACK_STATE: FeedbackState = { asks: 0, notBefore: null };

const later = (now: Date, days: number) =>
  new Date(now.getTime() + days * 86_400_000).toISOString();

export function mayAsk(
  state: FeedbackState,
  now: Date,
  openForMs: number,
): boolean {
  if (openForMs < SETTLE_MS || state.asks >= MAX_ASKS) return false;
  return !state.notBefore || new Date(state.notBefore) <= now;
}

export const afterShown = (state: FeedbackState, now: Date): FeedbackState => ({
  asks: state.asks + 1,
  notBefore: later(now, PAUSE_DAYS),
});

export const afterAnswer = (now: Date): FeedbackState => ({
  asks: 0,
  notBefore: later(now, PAUSE_AFTER_ANSWER_DAYS),
});

const storageKey = (userId: string) => `gm-feedback:v1:${userId}`;

/** null heißt: Der Browser lässt nichts speichern. Dann fragen wir gar nicht, sonst käme die Frage jedes Mal wieder. */
export function readFeedbackState(userId: string): FeedbackState | null {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return EMPTY_FEEDBACK_STATE;
    const v = JSON.parse(raw) as Partial<FeedbackState> | null;
    if (typeof v?.asks !== "number") return EMPTY_FEEDBACK_STATE;
    const date =
      typeof v.notBefore === "string" && !Number.isNaN(Date.parse(v.notBefore))
        ? v.notBefore
        : null;
    return { asks: v.asks, notBefore: date };
  } catch {
    return null;
  }
}

/** true, wenn es wirklich gespeichert wurde */
export function writeFeedbackState(
  userId: string,
  state: FeedbackState,
): boolean {
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
