import { isPaymentReleasable } from "@/lib/partners";

/*
 * Wie ein Auftrag in der Detailansicht erscheint: welche Überschrift und welche eine Hauptaktion. Alles ohne Oberfläche, damit es sich prüfen lässt.
 */

type Job = {
  status: string;
  paymentState?: string | null;
  scheduledAt?: string | null;
  /** Der Helfer hat einen anderen Termin vorgeschlagen und wartet auf Antwort. */
  moved?: boolean;
};

const isPast = (date: string | null | undefined, now: Date) =>
  !!date && new Date(date) <= now;

export type JobAction = "date" | "complete" | "message" | "review" | null;

export function jobAction(
  {
    status,
    paymentState,
    scheduledAt,
    hasHelper,
    moved,
  }: Job & { hasHelper: boolean },
  now: Date,
): JobAction {
  const message = hasHelper ? "message" : null;
  if (moved) return null;
  if ((status === "pending_helper" || status === "assigned") && !scheduledAt)
    return "date";
  if (status === "pending_helper") return message;
  if (status === "assigned")
    return isPast(scheduledAt, now) ? "complete" : message;
  if (status === "in_progress") return "complete";
  if (status !== "completed") return null;
  if (isPaymentReleasable(paymentState)) return "complete";
  if (paymentState === "disputed") return message;
  return hasHelper ? "review" : null;
}

export type JobHeadline =
  | "moved"
  | "offers"
  | "choose"
  | "waitAccept"
  | "date"
  | "ready"
  | "check"
  | "working"
  | "pay"
  | "clarify"
  | "done"
  | "cancelled";

export function jobHeadline(
  {
    status,
    paymentState,
    scheduledAt,
    pendingOffers,
    moved,
  }: Job & { pendingOffers: number },
  now: Date,
): JobHeadline {
  if (moved) return "moved";
  switch (status) {
    case "pending_helper":
      return scheduledAt ? "waitAccept" : "date";
    case "assigned":
      if (!scheduledAt) return "date";
      return isPast(scheduledAt, now) ? "check" : "ready";
    case "in_progress":
      return "working";
    case "completed":
      if (isPaymentReleasable(paymentState)) return "pay";
      return paymentState === "disputed" ? "clarify" : "done";
    case "cancelled":
      return "cancelled";
    default:
      return pendingOffers > 0 ? "choose" : "offers";
  }
}

/** Muss der Auftraggeber jetzt selbst etwas tun? Nur dann wird es gelb. */
export const isUrgent = (headline: JobHeadline) =>
  ["moved", "choose", "date", "check", "pay"].includes(headline);
