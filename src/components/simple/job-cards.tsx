import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CalendarCheck,
  CalendarClock,
  Check,
  Euro,
  MessageSquare,
  Star,
  Users,
  X,
} from "lucide-react";
import { ContractNotice } from "@/components/contract-notice";
import {
  AskFirst,
  BigButton,
  CalendarSheet,
  cardClass,
  fieldClass,
  Initials,
  problemText,
  Progress,
  useNotice,
} from "@/components/simple/simple-parts";
import { TimePicker, useBookingInfo } from "@/components/simple/time-picker";
import { YouthCheckNote } from "@/components/simple/youth-check-note";
import { TrustBadge } from "@/components/trust-badge";
import {
  cancelGig,
  completeGig,
  proposeGigDate,
  type getMyGigs,
} from "@/lib/gigs.functions";
import {
  acceptBid,
  counterBid,
  declineBid,
} from "@/lib/negotiations.functions";
import { parseEuroToCents } from "@/lib/money";
import { createReview } from "@/lib/reviews.functions";
import {
  brokenOff,
  plainTitle,
  simpleProgress,
  whenInWords,
  type Missed,
  type SimpleBid,
  type SimpleStep,
} from "@/lib/simple-view";
import { NO_SHOW_REASON, noShowPossible } from "@/lib/trust";
import { useReschedule, useRescheduleProposals } from "@/lib/use-reschedule";
import { cn, formatEuros } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

export type MyGig = Awaited<ReturnType<typeof getMyGigs>>["gigs"][number];

/** Lädt nach jeder Handlung alles neu, was sich dadurch ändern kann. */
export function useRefresh() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of [
      "my-gigs",
      "my-partners",
      "negotiations",
      "helper-booking-info",
      "dashboard-conversations",
    ]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  };
}

export const CANCEL_REASONS = [
  "Ich bin krank oder verhindert",
  "Das Wetter passt nicht",
  "Die Arbeit ist nicht mehr nötig",
  "Etwas anderes",
];

/** Vorschlag für einen neuen Termin: der andere hat ihn gemacht oder man selbst. Gleich für Auftraggeber und Helfer. */
export function ProposalBox({
  proposal,
  name,
  scheduledAt,
  move,
}: {
  proposal: { id: string; newScheduledAt: string; mine: boolean };
  /** Mit wem der Termin vereinbart ist */
  name: string;
  scheduledAt: string | null;
  move: Pick<ReturnType<typeof useReschedule>, "respond" | "withdraw" | "pending">;
}) {
  const { t, intl } = useI18n();
  return proposal.mine ? (
        <div className="space-y-4 rounded-2xl border border-border p-5">
          <p className="text-xl">
            {t("app.jobCards.youSuggested")}{" "}<strong>{whenInWords(proposal.newScheduledAt, undefined, intl)}</strong>{" "}{t("app.jobCards.stillHasToAnswer", { helperName: name })}
            {scheduledAt && t("app.jobCards.untilThenTheOldAppointment")}
          </p>
          <BigButton
            look="plain"
            disabled={move.pending}
            onClick={() => move.withdraw.mutate(proposal.id)}
          >
            {t("app.jobCards.withdrawSuggestion")}
          </BigButton>
        </div>
  ) : (
        <div className="space-y-4 rounded-2xl border border-warning-line bg-warning-soft p-5">
          <p className="text-xl">
            {t("app.jobCards.suggestsANewAppointment", { helperName: name })}{" "}
            <strong>{whenInWords(proposal.newScheduledAt, undefined, intl)}</strong>.
            {scheduledAt &&
              ` ${t("app.jobCards.before", { when: whenInWords(scheduledAt, undefined, intl) })}`}
          </p>
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
            <BigButton
              disabled={move.pending}
              onClick={() =>
                move.respond.mutate({ proposalId: proposal.id, accept: true })
              }
            >
              <Check aria-hidden className="size-6" />
              {t("app.jobCards.acceptNewAppointment")}
            </BigButton>
            <BigButton
              look="danger"
              disabled={move.pending}
              onClick={() =>
                move.respond.mutate({ proposalId: proposal.id, accept: false })
              }
            >
              <X aria-hidden className="size-6" />
              {t("app.common.decline")}
            </BigButton>
          </div>
        </div>
  );
}

/** Ein laufender Auftrag: links das Kalenderblatt, rechts ein Satz und genau ein Hauptknopf. */
export function JobCard({
  gig,
  step,
  helperName,
  onMessage,
  onOther,
}: {
  gig: MyGig;
  step: SimpleStep;
  helperName: string;
  /** Nur in der Liste aller Termine: führt zu den Nachrichten mit diesem Helfer */
  onMessage?: () => void;
  /** Führt zur Auswahl, wenn dieser Helfer nicht geantwortet hat */
  onOther?: () => void;
}) {
  const { t, tm, intl } = useI18n();
  const notify = useNotice();
  const refresh = useRefresh();
  const [changing, setChanging] = useState(false);
  const completeFn = useServerFn(completeGig);
  const cancelFn = useServerFn(cancelGig);
  const proposeFn = useServerFn(proposeGigDate);
  const [asking, setAsking] = useState<"done" | "cancel" | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [reasonMissing, setReasonMissing] = useState(false);
  const [when, setWhen] = useState<string | null>(null);
  // Verschieben eines zugesagten Termins geht nur, wenn der Helfer zustimmt
  const proposals = useRescheduleProposals().data;
  const proposal = proposals?.proposals.find((p) => p.gigId === gig.id);
  const [moving, setMoving] = useState(false);
  const [newDate, setNewDate] = useState<string | null>(null);
  const move = useReschedule({
    onDone: (text) => {
      setMoving(false);
      setNewDate(null);
      notify({ tone: "good", text });
    },
    onError: (text) => notify({ tone: "bad", text }),
  });
  const movable =
    !!proposals?.available &&
    gig.status === "assigned" &&
    !!gig.scheduled_at &&
    (step === "planned" || step === "finish");

  const infoQuery = useBookingInfo(
    gig.assigned_helper_id ?? "",
    (step === "date" || changing || moving) && !!gig.assigned_helper_id,
  );
  // Der eigene bisherige Termin soll beim Verschieben nicht als "belegt" gelten
  const info =
    infoQuery.data && gig.scheduled_at
      ? {
          ...infoQuery.data,
          busy: infoQuery.data.busy.filter(
            (b) =>
              new Date(b.start).getTime() !==
              new Date(gig.scheduled_at!).getTime(),
          ),
        }
      : infoQuery.data;

  const settled = {
    onError: (e: unknown) => notify({ tone: "bad", text: problemText(e, t, tm) }),
    onSettled: () => {
      setAsking(null);
      refresh();
    },
  };
  const complete = useMutation({
    mutationFn: () => completeFn({ data: { gigId: gig.id } }),
    onSuccess: (res) =>
      notify({
        tone: "good",
        text:
          res.payout === "disputed"
            ? t("app.jobCards.theWorkIsRecordedAs")
            : t("app.jobCards.allRecordedTheWorkIs"),
      }),
    ...settled,
  });
  const cancel = useMutation({
    mutationFn: (why: string) =>
      cancelFn({ data: { gigId: gig.id, reason: why } }),
    onSuccess: () =>
      notify({
        tone: "good",
        text: t("app.jobCards.theAppointmentIsCancelledWill", { helperName }),
      }),
    ...settled,
  });
  const propose = useMutation({
    mutationFn: (scheduledAt: string) =>
      proposeFn({ data: { gigId: gig.id, scheduledAt } }),
    onSuccess: (res) => {
      setChanging(false);
      setWhen(null);
      notify({
        tone: "good",
        text:
          tm(res.guardian?.message) ??
          t("app.jobCards.hasReceivedYourAppointment", { helperName }),
      });
    },
    ...settled,
  });

  const title = tm(plainTitle(gig.title));
  const price = formatEuros(gig.budget_cents, intl);
  // Noch nicht zugesagt: Dann wird eine Anfrage zurückgezogen, kein Termin abgesagt.
  const requested = step === "waiting" || step === "unanswered";
  const headline = {
    planned: t("app.jobCards.isComing", { helperName, x: gig.scheduled_at ? whenInWords(gig.scheduled_at, undefined, intl) : "" }),
    waiting: t("app.jobCards.youveAskedTheyHaventAccepted", { helperName }),
    unanswered: t("app.simpleView.unansweredTitle", { helperName }),
    date: t("app.jobCards.whenShouldCome", { helperName }),
    finish: t("app.jobCards.isTheWorkFinished"),
    pay: t("app.jobCards.haveYouPaid", { helperName }),
    review: "",
    done: "",
  }[step];

  return (
    <article className={cn(cardClass, "space-y-6 p-5 sm:p-7")}>
      <div className="flex flex-wrap items-start gap-6">
        <CalendarSheet iso={gig.scheduled_at} />
        <div className="min-w-[min(100%,18rem)] flex-1 space-y-4">
          <h3 className="font-brand text-3xl leading-tight">{headline}</h3>
          <p className="text-xl leading-relaxed">
            {t("app.jobCards.price", { title, x: gig.address ? `, ${gig.address}` : "" })}{" "}
            <strong>{price}</strong>.
          </p>
          {step === "waiting" && gig.scheduled_at && (
            <p className="text-xl">
              {t("app.jobCards.requestedAppointmentYouDontHave", { scheduledat: whenInWords(gig.scheduled_at, undefined, intl) })}
            </p>
          )}
          {step === "unanswered" && gig.scheduled_at && (
            <p className="text-xl">
              {t("app.simpleView.unansweredText", { when: whenInWords(gig.scheduled_at, undefined, intl) })}
            </p>
          )}
          {step === "planned" && (
            <p className="text-xl">
              {t("app.jobCards.payDirectlyAfterTheWork", { helperName })}
              {movable &&
                t("app.jobCards.doesTheDayNoLonger")}
            </p>
          )}
          {step === "finish" && (
            <p className="text-xl">
              {t("app.jobCards.giveTheDirectlyForExample", { helperName, price })}
            </p>
          )}
          {step === "pay" && (
            <p className="text-xl">
              {t("app.jobCards.theWorkIsFinishedPay", { helperName })}
            </p>
          )}
        </div>
      </div>

      <Progress done={simpleProgress(step, gig.status)} />

      {proposal && (
        <ProposalBox
          proposal={proposal}
          name={helperName}
          scheduledAt={gig.scheduled_at}
          move={move}
        />
      )}
      {moving && movable && (
        <div className="space-y-5">
          {infoQuery.isLoading ? (
            <p className="text-xl">{t("app.common.loadingFreeTimes")}</p>
          ) : info?.bookable ? (
            <>
              <TimePicker info={info} minutes={gig.duration_minutes ?? undefined} value={newDate} onChange={setNewDate} />
              {newDate && (
                <BigButton
                  disabled={move.pending}
                  onClick={() =>
                    move.propose.mutate({
                      gigId: gig.id,
                      scheduledAt: newDate,
                    })
                  }
                >
                  <CalendarCheck aria-hidden className="size-6" />
                  {t("app.jobCards.suggestThisAppointmentTo", { helperName })}
                </BigButton>
              )}
            </>
          ) : (
            <p className="text-xl">
              {t("app.jobCards.theFreeTimesCantBe", { reason: tm(info?.reason), helperName })}
            </p>
          )}
        </div>
      )}

      {(step === "date" || changing) &&
        (infoQuery.isLoading ? (
          <p className="text-xl">{t("app.common.loadingFreeTimes")}</p>
        ) : info?.bookable ? (
          <div className="space-y-5">
            <TimePicker info={info} minutes={gig.duration_minutes ?? undefined} value={when} onChange={setWhen} />
            {when && (
              <BigButton
                disabled={propose.isPending}
                onClick={() => propose.mutate(when)}
              >
                <CalendarCheck aria-hidden className="size-6" />
                {propose.isPending
                  ? t("app.common.sending")
                  : t("app.jobCards.suggestThisAppointment")}
              </BigButton>
            )}
          </div>
        ) : (
          <p className="text-xl">
            {t("app.jobCards.theFreeTimesCantBe", { reason: tm(info?.reason), helperName })}
          </p>
        ))}

      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
        {(step === "finish" || step === "pay") && (
          <BigButton onClick={() => setAsking("done")}>
            <Check aria-hidden className="size-6" />
            {step === "pay" ? t("app.jobCards.yesIvePaid") : t("app.jobCards.yesFinishedAndPaid")}
          </BigButton>
        )}
        {step === "date" && gig.status === "assigned" && (
          <BigButton look="plain" onClick={() => setAsking("done")}>
            {t("app.jobCards.theWorkIsAlreadyFinished")}
          </BigButton>
        )}
        {(step === "waiting" || (step === "unanswered" && !changing)) && (
          <BigButton
            look={step === "waiting" ? "plain" : "main"}
            onClick={() => setChanging(!changing)}
          >
            <CalendarClock aria-hidden className="size-6" />
            {changing ? t("app.common.keepAppointmentAfterAll") : t("app.jobCards.chooseAnotherDay")}
          </BigButton>
        )}
        {step === "unanswered" && onOther && (
          <BigButton look="plain" onClick={onOther}>
            <Users aria-hidden className="size-6" />
            {t("app.simpleView.findSomeoneElse")}
          </BigButton>
        )}
        {movable && (
          <BigButton look="plain" onClick={() => setMoving(!moving)}>
            <CalendarClock aria-hidden className="size-6" />
            {moving ? t("app.common.keepAppointmentAfterAll") : t("app.jobCards.suggestAnotherDay")}
          </BigButton>
        )}
        {onMessage && (
          <BigButton look="plain" onClick={onMessage}>
            <MessageSquare aria-hidden className="size-6" />
            {t("app.common.writeAMessage")}
          </BigButton>
        )}
        {step !== "pay" && (
          <BigButton look="danger" onClick={() => setAsking("cancel")}>
            <X aria-hidden className="size-6" />
            {requested ? t("app.jobCards.withdrawRequest") : t("app.common.cancel2")}
          </BigButton>
        )}
      </div>

      <AskFirst
        open={asking === "done"}
        title={t("app.jobCards.didYouGive", { helperName, price })}
        text={t("app.jobCards.onlyPressYesIfThe")}
        yes={t("app.common.yesPaid")}
        pending={complete.isPending}
        onYes={() => complete.mutate()}
        onClose={() => setAsking(null)}
      />
      <AskFirst
        open={asking === "cancel"}
        title={
          requested
            ? t("app.jobCards.wouldYouLikeToWithdraw")
            : t("app.jobCards.doYouReallyWantTo")
        }
        text={t("app.jobCards.willBeToldRightAway", { helperName })}
        yes={requested ? t("app.common.yesWithdraw") : t("app.jobCards.yesCancel")}
        no={t("app.common.noGoBack")}
        danger
        pending={cancel.isPending}
        onYes={() => (reason ? cancel.mutate(reason) : setReasonMissing(true))}
        onClose={() => setAsking(null)}
      >
        <div role="radiogroup" aria-label={t("app.common.reason")} className="grid gap-2">
          {(noShowPossible(gig)
            ? [NO_SHOW_REASON, ...CANCEL_REASONS]
            : CANCEL_REASONS
          ).map((r) => (
            <label
              key={r}
              className="flex min-h-12 cursor-pointer items-center gap-4 rounded-2xl border border-input px-4 py-2 has-checked:border-primary has-checked:bg-primary/15"
            >
              <input
                type="radio"
                name={`reason-${gig.id}`}
                checked={reason === r}
                onChange={() => setReason(r)}
                className="size-6 shrink-0 accent-primary"
              />
              {tm(r)}
            </label>
          ))}
        </div>
        <div role="status">
          {reason === NO_SHOW_REASON && <p>{t("app.trust.noShowHint")}</p>}
        </div>
        <div role="alert">
          {reasonMissing && !reason && (
            <p className="font-semibold text-destructive">
              {t("app.jobCards.pleaseChooseAReasonFirst")}
            </p>
          )}
        </div>
      </AskFirst>
    </article>
  );
}

/** Ein Termin, der ausfällt. Bleibt stehen, bis jemand ihn gelesen hat. */
export function MissedJobCard({
  missed: { gig, helperName, stillPosted },
  onSeen,
  onOther,
}: {
  missed: Missed<MyGig>;
  onSeen: () => void;
  onOther: () => void;
}) {
  const { t, tm, intl } = useI18n();
  return (
    <article
      className={cn(cardClass, "space-y-5 border-warning-line bg-warning-soft p-5 sm:p-7")}
    >
      <h3 className="font-brand text-3xl leading-tight">
        {stillPosted
          ? t("app.simpleView.droppedOutTitle", {
              helperName: helperName || t("app.simpleView.aHelper"),
            })
          : brokenOff(gig)
            ? t("app.simpleView.brokenOffTitle")
            : helperName
              ? t("app.simpleView.cancelledTitle", { helperName })
              : t("app.simpleView.cancelledTitleNoName")}
      </h3>
      <p className="text-xl">
        <strong>{tm(plainTitle(gig.title))}</strong>
        {gig.scheduled_at && ` ${whenInWords(gig.scheduled_at, undefined, intl)}`}
      </p>
      {stillPosted && (
        <p className="text-xl">
          {t(
            gig.scheduled_at && new Date(gig.scheduled_at) <= new Date()
              ? "app.simpleView.droppedOutLate"
              : "app.simpleView.droppedOutText",
          )}
        </p>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
        <BigButton onClick={onOther}>{t("app.simpleView.findSomeoneElse")}</BigButton>
        <BigButton look="plain" onClick={onSeen}>
          <Check aria-hidden className="size-6" />
          {t("app.simpleView.understood")}
        </BigButton>
      </div>
    </article>
  );
}

/** Ein Helfer möchte einen ausgeschriebenen Auftrag übernehmen. */
export function OfferCard({ bid }: { bid: SimpleBid }) {
  const { t, tm, intl } = useI18n();
  const notify = useNotice();
  const refresh = useRefresh();
  const acceptFn = useServerFn(acceptBid);
  const declineFn = useServerFn(declineBid);
  const counterFn = useServerFn(counterBid);
  const [asking, setAsking] = useState<"yes" | "no" | null>(null);
  const [countering, setCountering] = useState(false);
  const [counterText, setCounterText] = useState("");
  const settled = {
    onError: (e: unknown) => notify({ tone: "bad", text: problemText(e, t, tm) }),
    onSettled: () => {
      setAsking(null);
      refresh();
    },
  };
  const accept = useMutation({
    mutationFn: () => acceptFn({ data: { negotiationId: bid.id } }),
    onSuccess: (res) =>
      notify({
        tone: "good",
        text:
          tm(res.guardian?.message) ??
          t("app.jobCards.youveAcceptedTheOfferFrom", { helperName: bid.helperName }),
      }),
    ...settled,
  });
  const decline = useMutation({
    mutationFn: () => declineFn({ data: { negotiationId: bid.id } }),
    onSuccess: () =>
      notify({
        tone: "good",
        text: t("app.jobCards.youveDeclinedTheOfferFrom", { helperName: bid.helperName }),
      }),
    ...settled,
  });
  const counter = useMutation({
    mutationFn: (cents: number) =>
      counterFn({ data: { negotiationId: bid.id, counterBidCents: cents } }),
    onSuccess: () => {
      setCountering(false);
      notify({
        tone: "good",
        text: t("app.jobCards.hasReceivedYourPrice", { helperName: bid.helperName }),
      });
    },
    ...settled,
  });
  const sendCounter = () => {
    const cents = parseEuroToCents(counterText);
    if (!cents) {
      notify({
        tone: "bad",
        text: t("app.jobCards.pleaseWriteAnAmountIn"),
      });
      return;
    }
    counter.mutate(cents);
  };
  const title = tm(plainTitle(bid.gigTitle));
  const price = formatEuros(bid.priceCents, intl);

  return (
    <article className={cn(cardClass, "space-y-5 p-5 sm:p-7")}>
      <div className="flex flex-wrap items-center gap-5">
        <Initials name={bid.helperName} />
        <h3 className="min-w-[min(100%,16rem)] flex-1 font-brand text-3xl leading-tight">
          {bid.waiting
            ? t("app.jobCards.youSuggestedTo", { helperName: bid.helperName, price })
            : t("app.jobCards.wouldDoItFor", { helperName: bid.helperName, price })}
        </h3>
      </div>
      {bid.trustLevel && (
        <div>
          <TrustBadge level={bid.trustLevel} size="lg" />
        </div>
      )}
      <p className="text-xl">
        {t("app.jobCards.yourWork")}{" "}<strong>{title}</strong>
        {bid.waiting && t("app.jobCards.noAnswerYetYouDont")}
      </p>
      {bid.message && (
        <p className="border-l-4 border-primary pl-4 text-xl">
          {t("app.common.quoted", { text: bid.message })}
        </p>
      )}
      {!bid.waiting && (
        <>
          {bid.needsCheck ? (
            <YouthCheckNote helperName={bid.helperName} />
          ) : (
            <div className="[&_p]:text-lg">
              <ContractNotice partner="helper" />
            </div>
          )}
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
            {!bid.needsCheck && (
              <BigButton onClick={() => setAsking("yes")}>
                <Check aria-hidden className="size-6" />
                {t("app.jobCards.yesAccept")}
              </BigButton>
            )}
            <BigButton look="danger" onClick={() => setAsking("no")}>
              <X aria-hidden className="size-6" />
              {t("app.jobCards.noThankYou")}
            </BigButton>
            {!bid.needsCheck && (
              <BigButton look="plain" onClick={() => setCountering(!countering)}>
                <Euro aria-hidden className="size-6" />
                {t("app.jobCards.suggestAnotherPrice")}
              </BigButton>
            )}
          </div>
          {countering && (
            <form
              className="flex flex-wrap items-end gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!counter.isPending) sendCounter();
              }}
            >
              <label className="block text-xl">
                {t("app.jobCards.yourPriceInEuros")}
                <input
                  value={counterText}
                  inputMode="decimal"
                  onChange={(e) => setCounterText(e.target.value)}
                  className={cn(fieldClass, "mt-2 w-40 max-w-full")}
                />
              </label>
              <BigButton type="submit" disabled={counter.isPending}>
                {counter.isPending ? t("app.common.sending") : t("app.jobCards.sendPrice")}
              </BigButton>
            </form>
          )}
        </>
      )}
      <AskFirst
        open={asking === "yes"}
        title={t("app.jobCards.chooseFor", { helperName: bid.helperName, price })}
        text={t("app.jobCards.workOtherHelpersWillThen", { title })}
        yes={t("app.jobCards.yesAccept")}
        pending={accept.isPending}
        onYes={() => accept.mutate()}
        onClose={() => setAsking(null)}
      />
      <AskFirst
        open={asking === "no"}
        title={t("app.jobCards.declineTheOfferFrom", { helperName: bid.helperName })}
        text={t("app.jobCards.workLine", { title, price })}
        yes={t("app.jobCards.yesDecline")}
        danger
        pending={decline.isPending}
        onYes={() => decline.mutate()}
        onClose={() => setAsking(null)}
      />
    </article>
  );
}

const STAR_WORDS = [
  "app.jobCards.poor",
  "app.jobCards.notSoGood",
  "app.jobCards.okay",
  "app.jobCards.good",
  "app.jobCards.veryGood",
];

/** Die Frage „Wie war es?“ mit fünf Sternen. Gleich für Auftraggeber und Helfer. */
export function ReviewForm({
  gigId,
  name,
  onDone,
}: {
  gigId: string;
  name: string;
  onDone: () => void;
}) {
  const { t, tm } = useI18n();
  const notify = useNotice();
  const reviewFn = useServerFn(createReview);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const review = useMutation({
    mutationFn: () =>
      reviewFn({
        data: { gigId, rating: stars, comment: comment.trim() },
      }),
    onSuccess: () =>
      notify({ tone: "good", text: t("app.jobCards.thankYouYourReviewHas") }),
    onError: (e) => notify({ tone: "bad", text: problemText(e, t, tm) }),
    onSettled: onDone,
  });

  return (
    <div className="space-y-4">
      <p id={`stars-${gigId}`} className="text-xl">
        {t("app.jobCards.howWasItWith", { helperName: name })}
      </p>
      <div
        role="group"
        aria-labelledby={`stars-${gigId}`}
        className="flex flex-wrap items-center gap-2"
      >
        {STAR_WORDS.map((word, i) => (
          <button
            key={word}
            type="button"
            aria-pressed={stars === i + 1}
            aria-label={t("app.jobCards.of5Stars", { x: i + 1, word: t(word) })}
            onClick={() => setStars(i + 1)}
            className="flex size-14 items-center justify-center rounded-2xl border border-input bg-secondary/60 hover:bg-accent"
          >
            <Star
              aria-hidden
              className={cn(
                "size-8",
                i < stars
                  ? "fill-star text-star"
                  : "text-muted-foreground",
              )}
            />
          </button>
        ))}
        {stars > 0 && (
          <span className="pl-2 text-xl font-semibold">
            {t(STAR_WORDS[stars - 1])}
          </span>
        )}
      </div>
      {stars > 0 && (
        <>
          <label className="block text-xl">
            {t("app.jobCards.wouldYouLikeToWrite")}
            <textarea
              rows={2}
              maxLength={2000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className={`${fieldClass} mt-2`}
            />
          </label>
          <BigButton
            disabled={review.isPending}
            onClick={() => review.mutate()}
          >
            {review.isPending
              ? t("app.common.saving")
              : t("app.jobCards.sendReview")}
          </BigButton>
        </>
      )}
    </div>
  );
}

/** Eine erledigte Arbeit - mit der Frage "Wie war es?", solange noch keine Bewertung da ist. */
export function PastJob({
  gig,
  step,
  helperName,
}: {
  gig: MyGig;
  step: SimpleStep;
  helperName: string;
}) {
  const { tm, intl } = useI18n();
  const refresh = useRefresh();
  return (
    <li className="space-y-4 py-5">
      <p className="text-xl">
        <strong>{tm(plainTitle(gig.title))}</strong>
        {gig.scheduled_at ? ` ${whenInWords(gig.scheduled_at, undefined, intl)}` : ""},{" "}
        {formatEuros(gig.budget_cents, intl)}
      </p>
      {step === "review" && (
        <ReviewForm gigId={gig.id} name={helperName} onDone={refresh} />
      )}
    </li>
  );
}
