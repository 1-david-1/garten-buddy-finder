import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Siren } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { abortGigForSafety } from "@/lib/safety.functions";
import { useI18n } from "@/lib/i18n";

/**
 * Notfall- und Abbruchfunktion: Auftrag sofort abbrechen, wenn Unsicherheit oder Gefahr besteht.
 * Kein Grund nötig, keine negative Bewertung. Die andere Seite und - bei Jugendlichen - die
 * Eltern werden automatisch informiert.
 */
export function SafetyAbortButton({ gigId, onDone }: { gigId: string; onDone?: () => void }) {
  const { t, tm } = useI18n();
  const abortFn = useServerFn(abortGigForSafety);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");

  const abort = useMutation({
    mutationFn: () => abortFn({ data: { gigId, note: note.trim() || undefined } }),
    onSuccess: ({ noteSaved }) => {
      toast.success(t("app.safetyAbortButton.theJobHasBeenStopped"));
      if (!noteSaved) toast.error(t("app.safetyAbortButton.noteNotSaved"));
      setOpen(false);
      onDone?.();
    },
    onError: (e) => toast.error(e instanceof Error ? tm(e.message) : t("app.safetyAbortButton.stoppingTheJobFailed")),
  });

  return (
    <div className="mt-6 rounded-xl border border-warning-line bg-warning-soft p-4">
      <h4 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Siren className="size-4 text-warning" />
        {t("app.safetyAbortButton.feelingUnsafeOrInDanger")}
      </h4>
      <p className="mb-3 text-xs text-muted-foreground">
        {t("app.safetyAbortButton.inAcuteDangerCallThe")}{" "}<strong>{t("app.common.emergencyNumber112")}</strong>{t("app.safetyAbortButton.immediatelyYouCanStopThe")}
      </p>
      {open ? (
        <div className="space-y-2">
          <Textarea
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("app.safetyAbortButton.optionalWhatHappened")}
            rows={2}
            className="text-sm"
          />
          <p className="text-xs text-muted-foreground">{t("app.safetyAbortButton.onlyTheTeamReadsThis")}</p>
          <div className="flex gap-2">
            <Button size="sm" variant="destructive" disabled={abort.isPending} onClick={() => abort.mutate()}>
              {abort.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              {t("app.safetyAbortButton.stopTheJobNow")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              {t("app.common.back")}
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          {t("app.safetyAbortButton.safetyStop")}
        </Button>
      )}
    </div>
  );
}
