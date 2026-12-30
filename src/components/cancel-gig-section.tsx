import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cancelGig, type getMyGigs } from "@/lib/gigs.functions";
import { useI18n } from "@/lib/i18n";
import { NO_SHOW_REASON, noShowPossible } from "@/lib/trust";

/** Kunde zieht einen offenen Auftrag zurück oder storniert einen vergebenen (mit Begründung). */
export function CancelGigSection({ gigId, hasHelper, onDone }: { gigId: string; hasHelper: boolean; onDone: () => void }) {
  const { t, tm } = useI18n();
  const cancelFn = useServerFn(cancelGig);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [noShow, setNoShow] = useState(false);
  // Der Auftrag steht schon in der Liste, aus der dieses Formular geöffnet wird
  const gig = useQueryClient()
    .getQueryData<Awaited<ReturnType<typeof getMyGigs>>>(["my-gigs"])
    ?.gigs.find((g) => g.id === gigId);

  const cancel = useMutation({
    mutationFn: () => cancelFn({ data: { gigId, reason: noShow ? NO_SHOW_REASON : reason.trim() || "Vom Auftraggeber zurückgezogen" } }),
    onSuccess: () => {
      toast.success(hasHelper ? t("app.cancelGigSection.jobCancelledTheHelperWill") : t("app.cancelGigSection.jobWithdrawn"));
      onDone();
    },
    onError: (e) => toast.error(tm((e as Error).message)),
  });

  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        {hasHelper ? t("app.common.cancelJob") : t("app.cancelGigSection.withdrawJob")}
      </Button>
    );
  }
  return (
    <div className="space-y-2 rounded-xl border border-destructive/40 p-4">
      <p className="text-sm">
        {hasHelper
          ? t("app.cancelGigSection.theJobEndsForBoth")
          : t("app.cancelGigSection.theJobDisappearsFromThe")}
      </p>
      {gig && noShowPossible(gig) && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={noShow}
            onChange={(e) => setNoShow(e.target.checked)}
            className="size-5 shrink-0 accent-primary"
          />
          {tm(NO_SHOW_REASON)}
        </label>
      )}
      <div role="status">
        {noShow && <p className="text-sm">{t("app.trust.noShowHint")}</p>}
      </div>
      {!noShow && (
        <>
          <Label htmlFor="cancel-reason">{t("app.cancelGigSection.reason", { x: hasHelper ? "*" : t("app.cancelGigSection.optional") })}</Label>
          <Textarea
            id="cancel-reason"
            value={reason}
            maxLength={500}
            rows={2}
            onChange={(e) => setReason(e.target.value)}
            className="text-sm"
          />
        </>
      )}
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={cancel.isPending || (hasHelper && !noShow && !reason.trim())}
          onClick={() => cancel.mutate()}
        >
          {hasHelper ? t("app.cancelGigSection.cancelNow") : t("app.cancelGigSection.withdrawNow")}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {t("app.cancelGigSection.neverMind")}
        </Button>
      </div>
    </div>
  );
}
