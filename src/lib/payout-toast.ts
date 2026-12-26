import { toast } from "sonner";
import type { CompleteGigPayout } from "@/lib/gigs.functions";

/** Rückmeldung nach „Auftrag abschließen & Zahlung bestätigen“ - sagt klar, was passiert ist. */
export function toastForPayout(payout: CompleteGigPayout, newlyCompleted: boolean, t: (key: string) => string) {
  switch (payout) {
    case "released":
      toast.success(newlyCompleted ? t("app.payoutToast.completedAndPaid") : t("app.payoutToast.paid"));
      break;
    case "already_released":
      toast.success(t("app.payoutToast.alreadyPaid"));
      break;
    case "disputed":
      toast.info(t("app.payoutToast.disputed"));
      break;
    default:
      toast.success(t("app.payoutToast.completed"));
  }
}
