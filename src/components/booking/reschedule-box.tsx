import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useReschedule, useRescheduleProposals } from "@/lib/use-reschedule";
import { berlinInputToIso } from "@/lib/berlin-time";
import { useI18n } from "@/lib/i18n";

const formatWhen = (iso: string, intl: string) =>
  new Date(iso).toLocaleString(intl, {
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
  const { t, intl } = useI18n();
  const when = (iso: string) => formatWhen(iso, intl);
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
        <div className="space-y-2 rounded-md border border-warning-line bg-warning-soft p-2">
          <p className="text-warning">
            {t("app.rescheduleBox.newAppointmentSuggested")}{" "}<strong>{when(proposal.newScheduledAt)}</strong>
            {scheduledAt ? ` ${t("app.rescheduleBox.before", { when: when(scheduledAt) })}` : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={pending}
              onClick={() => respond.mutate({ proposalId: proposal.id, accept: true })}
            >
              {t("app.common.accept")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => respond.mutate({ proposalId: proposal.id, accept: false })}
            >
              {t("app.common.decline")}
            </Button>
          </div>
        </div>
      )}
      {proposal?.mine && (
        <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
          {t("app.rescheduleBox.yourSuggestionIsWaitingFor", { newScheduledAt: when(proposal.newScheduledAt) })}
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => withdraw.mutate(proposal.id)}
          >
            {t("app.common.withdraw")}
          </Button>
        </p>
      )}
      <Button
        size="sm"
        variant="outline"
        // Auf schmalen Handys passt der Text nicht in eine Zeile: dann bricht er um.
        className="h-auto min-h-10 max-w-full gap-1.5 whitespace-normal py-1.5 text-left"
        onClick={() => setOpen(!open)}
      >
        <CalendarClock className="size-3" />
        {open ? t("app.rescheduleBox.dontReschedule") : t("app.rescheduleBox.suggestAnotherAppointment")}
      </Button>
      {open && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const at = berlinInputToIso(`${date}T${time}`);
            if (!at) {
              toast.error(t("app.rescheduleBox.pleaseChooseADayAnd"));
              return;
            }
            propose.mutate({ gigId, scheduledAt: at });
          }}
        >
          <Input
            type="date"
            aria-label={t("app.rescheduleBox.newDay")}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-44"
          />
          <Input
            type="time"
            aria-label={t("app.rescheduleBox.newTime")}
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="w-32"
          />
          <Button size="sm" type="submit" disabled={pending}>
            {t("app.rescheduleBox.suggest")}
          </Button>
        </form>
      )}
    </div>
  );
}
