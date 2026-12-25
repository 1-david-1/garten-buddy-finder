import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { CalendarClock, X } from "lucide-react";
import {
  CANCEL_REASONS,
  useRefresh,
  type MyGig,
} from "@/components/simple/job-cards";
import {
  AskFirst,
  BigButton,
  CalendarSheet,
  cardClass,
  fieldClass,
  problemText,
  useNotice,
} from "@/components/simple/simple-parts";
import { cancelGig, proposeGigDate } from "@/lib/gigs.functions";
import { plainTitle, whenInWords } from "@/lib/simple-view";
import { cn, formatEuros } from "@/lib/utils";

/** Eine ausgeschriebene Arbeit, für die noch niemand ausgewählt ist: ansehen, Termin ändern, zurückziehen. */
export function OpenJobCard({ gig, offers }: { gig: MyGig; offers: number }) {
  const notify = useNotice();
  const refresh = useRefresh();
  const cancelFn = useServerFn(cancelGig);
  const proposeFn = useServerFn(proposeGigDate);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");

  const onError = (e: unknown) =>
    notify({ tone: "bad", text: problemText(e) });
  const cancel = useMutation({
    mutationFn: (why: string) =>
      cancelFn({ data: { gigId: gig.id, reason: why } }),
    onSuccess: () =>
      notify({ tone: "good", text: "Die Arbeit ist zurückgezogen." }),
    onError,
    onSettled: () => {
      setAsking(false);
      refresh();
    },
  });
  const propose = useMutation({
    mutationFn: (scheduledAt: string) =>
      proposeFn({ data: { gigId: gig.id, scheduledAt } }),
    onSuccess: () => {
      setChanging(false);
      notify({ tone: "good", text: "Der neue Termin ist gespeichert." });
    },
    onError,
    onSettled: refresh,
  });

  return (
    <article className={cn(cardClass, "space-y-6 p-5 sm:p-7")}>
      <div className="flex flex-wrap items-start gap-6">
        <CalendarSheet iso={gig.scheduled_at} />
        <div className="min-w-[min(100%,18rem)] flex-1 space-y-3">
          <h3 className="font-brand text-3xl leading-tight">
            {plainTitle(gig.title)}
          </h3>
          <p className="text-xl">
            Preis: <strong>{formatEuros(gig.budget_cents)}</strong>.{" "}
            {gig.scheduled_at
              ? `Gewünscht ${whenInWords(gig.scheduled_at)}.`
              : "Noch ohne Termin."}
          </p>
          <p className="text-xl">
            {offers === 0
              ? "Es hat sich noch niemand gemeldet. Du musst nichts tun."
              : offers === 1
                ? "Ein Angebot ist da. Du findest es oben."
                : `${offers} Angebote sind da. Du findest sie oben.`}
          </p>
        </div>
      </div>

      {changing && (
        <form
          className="flex flex-wrap items-end gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const when = new Date(`${date}T${time}`);
            if (!date || Number.isNaN(when.getTime())) {
              notify({ tone: "bad", text: "Bitte wähle zuerst einen Tag." });
              return;
            }
            propose.mutate(when.toISOString());
          }}
        >
          <label className="block text-xl">
            Tag
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={cn(fieldClass, "mt-2 w-60")}
            />
          </label>
          <label className="block text-xl">
            Uhrzeit
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={cn(fieldClass, "mt-2 w-44")}
            />
          </label>
          <BigButton type="submit" disabled={propose.isPending}>
            Termin speichern
          </BigButton>
        </form>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
        <BigButton look="plain" onClick={() => setChanging(!changing)}>
          <CalendarClock aria-hidden className="size-6" />
          {changing ? "Termin doch behalten" : "Termin ändern"}
        </BigButton>
        <BigButton look="danger" onClick={() => setAsking(true)}>
          <X aria-hidden className="size-6" />
          Zurückziehen
        </BigButton>
      </div>

      <AskFirst
        open={asking}
        title="Arbeit wirklich zurückziehen?"
        text="Wer schon ein Angebot gemacht hat, bekommt Bescheid. Was ist der Grund?"
        yes="Ja, zurückziehen"
        danger
        pending={cancel.isPending}
        onYes={() =>
          reason
            ? cancel.mutate(reason)
            : notify({ tone: "bad", text: "Bitte wähle zuerst einen Grund." })
        }
        onClose={() => setAsking(false)}
      >
        <div role="radiogroup" aria-label="Grund" className="grid gap-2">
          {CANCEL_REASONS.map((r) => (
            <label
              key={r}
              className="flex min-h-12 cursor-pointer items-center gap-4 rounded-2xl border border-input px-4 py-2 has-checked:border-primary has-checked:bg-primary/15"
            >
              <input
                type="radio"
                name={`open-reason-${gig.id}`}
                checked={reason === r}
                onChange={() => setReason(r)}
                className="size-6 shrink-0 accent-primary"
              />
              {r}
            </label>
          ))}
        </div>
      </AskFirst>
    </article>
  );
}
