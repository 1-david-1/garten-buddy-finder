import { isPaymentReleasable } from "@/lib/partners";

/** Die vier Schritte eines Auftrags, so wie der Auftraggeber sie erlebt. */
export const JOB_STEPS = ["price", "accept", "work", "finish"] as const;

/** Nummer des laufenden Schritts; JOB_STEPS.length heißt: alles erledigt. null: kein Fortschritt zeigen. */
export function jobStage(
  status: string,
  paymentState?: string | null,
): number | null {
  switch (status) {
    case "open":
    case "negotiating":
      return 0;
    case "pending_helper":
      return 1;
    case "assigned":
    case "in_progress":
      return 2;
    case "completed":
      return isPaymentReleasable(paymentState) || paymentState === "disputed"
        ? 3
        : JOB_STEPS.length;
    default:
      return null;
  }
}
