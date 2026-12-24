import { toast } from "sonner";
import type { CompleteGigPayout } from "@/lib/gigs.functions";

/** Rückmeldung nach „Auftrag abschließen & Zahlung bestätigen“ - sagt klar, was passiert ist. */
export function toastForPayout(payout: CompleteGigPayout, newlyCompleted: boolean) {
  switch (payout) {
    case "released":
      toast.success(newlyCompleted ? "Auftrag abgeschlossen und als bezahlt markiert." : "Als bezahlt markiert.");
      break;
    case "already_released":
      toast.success("Der Auftrag ist abgeschlossen. Er war schon als bezahlt markiert.");
      break;
    case "disputed":
      toast.info("Auftrag abgeschlossen. Die Zahlung ist noch in Klärung.");
      break;
    default:
      toast.success("Auftrag als abgeschlossen markiert.");
  }
}
