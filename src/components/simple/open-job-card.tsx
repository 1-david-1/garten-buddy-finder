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
import { berlinInputToIso } from "@/lib/berlin-time";
import { useI18n } from "@/lib/i18n";

/** Eine ausgeschriebene Arbeit, für die noch niemand ausgewählt ist: ansehen, Termin ändern, zurückziehen. */
export function OpenJobCard({ gig, offers }: { gig: MyGig; offers: number }) {
  const { t, tm, intl } = useI18n();
  const notify = useNotice();
  const refresh = useRefresh();
  const cancelFn = useServerFn(cancelGig);
  const proposeFn = useServerFn(proposeGigDate);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [reasonMissing, setReasonMissing] = useState(false);
  const [changing, setChanging] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");

  const onError = (e: unknown) =>
    notify({ tone: "bad", text: problemText(e, t, tm) });
  const cancel = useMutation({
    mutationFn: (why: string) =>
      cancelFn({ data: { gigId: gig.id, reason: why } }),
    onSuccess: () =>
      notify({ tone: "good", text: t("app.openJobCard.theWorkHasBeenWithdrawn") }),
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
      notify({ tone: "good", text: t("app.openJobCard.theNewAppointmentHasBeen") });
    },
    onError,
    onSettled: refresh,
  });

  const dayOver = !!gig.scheduled_at && new Date(gig.scheduled_at) <= new Date();

  return (
    <article className={cn(cardClass, "space-y-6 p-5 sm:p-7")}>
      <div className="flex flex-wrap items-start gap-6">
        <CalendarSheet iso={gig.scheduled_at} />
        <div className="min-w-[min(100%,18rem)] flex-1 space-y-3">
          <h3 className="font-brand text-3xl leading-tight">
            {tm(plainTitle(gig.title))}
          </h3>
          <p className="text-xl">
            {t("app.common.price")}{" "}<strong>{formatEuros(gig.budget_cents, intl)}</strong>.{" "}
            {gig.scheduled_at
              ? t("app.openJobCard.requestedFor", { scheduledat: whenInWords(gig.scheduled_at, undefined, intl) })
              : t("app.openJobCard.noAppointmentYet")}
          </p>
          {dayOver && (
            <p className="text-xl font-semibold text-warning">
              {t("app.simpleView.dayOver")}
            </p>
          )}
          {/* „Du musst nichts tun“ stimmt nicht mehr, wenn der Tag vorbei ist. */}
          {!(dayOver && offers === 0) && (
            <p className="text-xl">
              {offers === 0
                ? t("app.openJobCard.nobodyHasRepliedYetYou")
                : offers === 1
                  ? t("app.openJobCard.thereIsOneOfferYoull")
                  : t("app.openJobCard.thereAreOffersYoullFind", { offers })}
            </p>
          )}
        </div>
      </div>

      {changing && (
        <form
          className="flex flex-wrap items-end gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const when = berlinInputToIso(`${date}T${time}`);
            if (!when) {
              notify({ tone: "bad", text: t("app.openJobCard.pleaseChooseADayFirst") });
              return;
            }
            propose.mutate(when);
          }}
        >
          <label className="block min-w-0 max-w-full text-xl">
            {t("app.common.day")}
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={cn(fieldClass, "mt-2 w-60 min-w-0 max-w-full")}
            />
          </label>
          <label className="block min-w-0 max-w-full text-xl">
            {t("app.common.time")}
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={cn(fieldClass, "mt-2 w-44 min-w-0 max-w-full")}
            />
          </label>
          <BigButton type="submit" disabled={propose.isPending}>
            {t("app.openJobCard.saveAppointment")}
          </BigButton>
        </form>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
        <BigButton look="plain" onClick={() => setChanging(!changing)}>
          <CalendarClock aria-hidden className="size-6" />
          {changing ? t("app.common.keepAppointmentAfterAll") : t("app.openJobCard.changeAppointment")}
        </BigButton>
        <BigButton look="danger" onClick={() => setAsking(true)}>
          <X aria-hidden className="size-6" />
          {t("app.common.withdraw")}
        </BigButton>
      </div>

      <AskFirst
        open={asking}
        title={t("app.openJobCard.reallyWithdrawTheWork")}
        text={t("app.openJobCard.anyoneWhoHasAlreadyMade")}
        yes={t("app.common.yesWithdraw")}
        danger
        pending={cancel.isPending}
        onYes={() =>
          // Der Hinweis steht im Fenster: Dahinter würde ihn niemand sehen.
          reason ? cancel.mutate(reason) : setReasonMissing(true)
        }
        onClose={() => {
          setAsking(false);
          setReasonMissing(false);
        }}
      >
        <div role="radiogroup" aria-label={t("app.common.reason")} className="grid gap-2">
          {CANCEL_REASONS.map((r) => (
            <label
              key={r}
              className="flex min-h-12 cursor-pointer items-center gap-4 rounded-2xl border border-input px-4 py-2 has-checked:border-primary has-checked:bg-primary/15"
            >
              <input
                type="radio"
                name={`open-reason-${gig.id}`}
                checked={reason === r}
                onChange={() => {
                  setReason(r);
                  setReasonMissing(false);
                }}
                className="size-6 shrink-0 accent-primary"
              />
              {tm(r)}
            </label>
          ))}
        </div>
        {reasonMissing && (
          <p role="alert" className="font-semibold text-destructive">
            {t("app.openJobCard.pleaseChooseAReasonFirst")}
          </p>
        )}
      </AskFirst>
    </article>
  );
}
