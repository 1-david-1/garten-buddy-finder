import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useReschedule, useRescheduleProposals } from "@/lib/use-reschedule";

const when = (iso: string) =>
  new Date(iso).toLocaleString("de-DE", {
    timeZone: "Europe/Berlin",
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Termin verschieben in der normalen Ansicht - Helfer und Auftraggeber sehen dasselbe Kästchen. */
export function RescheduleBox({
  gigId,
  status,
  scheduledAt,
}: {
  gigId: string;
  status: string;
  scheduledAt: string | null;
}) {
  const query = useRescheduleProposals();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");
  const { propose, respond, withdraw, pending } = useReschedule({
    onDone: (m) => {
      setOpen(false);
      toast.success(m);
    },
    onError: (m) => toast.error(m),
  });

  if (!query.data?.available) return null;
  if (status !== "pending_helper" && status !== "assigned") return null;
  const proposal = query.data.proposals.find((p) => p.gigId === gigId);

  return (
    <div
      className="space-y-2 text-xs font-normal"
      onClick={(e) => e.stopPropagation()}
    >
      {proposal && !proposal.mine && (
        <div className="space-y-2 rounded-md border border-amber-400/40 bg-amber-400/10 p-2">
          <p className="text-amber-300">
            Neuer Termin vorgeschlagen: <strong>{when(proposal.newScheduledAt)}</strong>
            {scheduledAt ? ` (bisher ${when(scheduledAt)})` : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              className="h-7 text-xs"
              disabled={pending}
              onClick={() => respond.mutate({ proposalId: proposal.id, accept: true })}
            >
              Annehmen
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              disabled={pending}
              onClick={() => respond.mutate({ proposalId: proposal.id, accept: false })}
            >
              Ablehnen
            </Button>
          </div>
        </div>
      )}
      {proposal?.mine && (
        <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
          Dein Vorschlag {when(proposal.newScheduledAt)} wartet auf Antwort.
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            disabled={pending}
            onClick={() => withdraw.mutate(proposal.id)}
          >
            Zurückziehen
          </Button>
        </p>
      )}
      <Button
        size="sm"
        variant="outline"
        className="h-7 gap-1 text-xs"
        onClick={() => setOpen(!open)}
      >
        <CalendarClock className="size-3" />
        {open ? "Doch nicht verschieben" : "Anderen Termin vorschlagen"}
      </Button>
      {open && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const at = new Date(`${date}T${time}`);
            if (!date || Number.isNaN(at.getTime())) {
              toast.error("Bitte wähle Tag und Uhrzeit.");
              return;
            }
            propose.mutate({ gigId, scheduledAt: at.toISOString() });
          }}
        >
          <Input
            type="date"
            aria-label="Neuer Tag"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-8 w-40"
          />
          <Input
            type="time"
            aria-label="Neue Uhrzeit"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="h-8 w-28"
          />
          <Button size="sm" type="submit" className="h-8 text-xs" disabled={pending}>
            Vorschlagen
          </Button>
        </form>
      )}
    </div>
  );
}
