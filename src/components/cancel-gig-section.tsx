import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cancelGig } from "@/lib/gigs.functions";

/** Kunde zieht einen offenen Auftrag zurück oder storniert einen vergebenen (mit Begründung). */
export function CancelGigSection({ gigId, hasHelper, onDone }: { gigId: string; hasHelper: boolean; onDone: () => void }) {
  const cancelFn = useServerFn(cancelGig);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  const cancel = useMutation({
    mutationFn: () => cancelFn({ data: { gigId, reason: reason.trim() || "Vom Auftraggeber zurückgezogen" } }),
    onSuccess: () => {
      toast.success(hasHelper ? "Auftrag storniert. Der Helfer wird informiert." : "Auftrag zurückgezogen.");
      onDone();
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        {hasHelper ? "Auftrag stornieren" : "Auftrag zurückziehen"}
      </Button>
    );
  }
  return (
    <div className="space-y-2 rounded-xl border border-destructive/40 p-4">
      <p className="text-sm">
        {hasHelper
          ? "Der Auftrag wird für beide Seiten beendet. Der Helfer sieht deine Begründung."
          : "Der Auftrag verschwindet vom Marktplatz, offene Gebote werden beendet."}
      </p>
      <Label htmlFor="cancel-reason">Grund {hasHelper ? "*" : "(optional)"}</Label>
      <Textarea
        id="cancel-reason"
        value={reason}
        maxLength={500}
        rows={2}
        onChange={(e) => setReason(e.target.value)}
        className="text-sm"
      />
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={cancel.isPending || (hasHelper && !reason.trim())}
          onClick={() => cancel.mutate()}
        >
          {hasHelper ? "Jetzt stornieren" : "Jetzt zurückziehen"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Doch nicht
        </Button>
      </div>
    </div>
  );
}
