import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CalendarClock, Check, ChevronDown, Euro, MessageSquare, X } from "lucide-react";
import { ContractNotice } from "@/components/contract-notice";
import { JobReminders, useWalkMessages } from "@/components/dashboard/job-reminders";
import { goToFirstMissing, Missing } from "@/components/simple/form-parts";
import { ProposalBox, ReviewForm } from "@/components/simple/job-cards";
import {
  AskFirst,
  BigButton,
  CalendarSheet,
  cardClass,
  fieldClass,
  Initials,
  problemText,
  useNotice,
} from "@/components/simple/simple-parts";
import { TimePicker } from "@/components/simple/time-picker";
import { useUnsaved } from "@/components/simple/unsaved";
import type { HelperBookingInfo } from "@/lib/booking-slots";
import { publicLocationLabel } from "@/lib/gig-location";
import type { getHelperGigs } from "@/lib/helper-dashboard.functions";
import { startConversation } from "@/lib/messaging.functions";
import { parseEuroToCents } from "@/lib/money";
import {
  acceptCounter,
  createBid,
  declineBid,
  rebid,
  type HelperRequestItem,
} from "@/lib/negotiations.functions";
import { getGigReview } from "@/lib/reviews.functions";
import { respondToBooking } from "@/lib/service-listings.functions";
import { askedParents, ownBusyTimes, type HelperStep } from "@/lib/simple-helper";
import { plainTitle, whenInWords } from "@/lib/simple-view";
import { useReschedule, useRescheduleProposals } from "@/lib/use-reschedule";
import { cn, formatEuros } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

export type HelperGig = Awaited<ReturnType<typeof getHelperGigs>>[number];

/** Lädt nach jeder Handlung alles neu, was sich dadurch ändern kann. */
export function useHelperRefresh() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of [
      "helper-gigs",
      "helper-dashboard",
      "helper-requests",
      "my-bids",
      "available-gigs",
      "reschedule-proposals",
      "dashboard-conversations",
      "walk-messages",
    ]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  };
}

/** Zusagen, ablehnen oder einen zugesagten Termin absagen */
function useAnswer(job: HelperGig, onSettled: () => void) {
  const { t, tm } = useI18n();
  const notify = useNotice();
  const refresh = useHelperRefresh();
  const respondFn = useServerFn(respondToBooking);
  const startFn = useServerFn(startConversation);
  return useMutation({
    mutationFn: async (accept: boolean) => {
      await respondFn({
        data: { gigId: job.id, accept, expectedScheduledAt: job.scheduledAt },
      });
      // Die Zusage gilt schon. Lässt sich die Unterhaltung gerade nicht anlegen, geht das später beim ersten Schreiben.
      if (accept)
        await startFn({
          data: { otherUserId: job.customerId, gigId: job.id },
        }).catch(() => null);
    },
    onSuccess: (_r, accept) =>
      notify({
        tone: "good",
        text: t(
          accept
            ? "app.simpleHelper.accepted"
            : job.status === "assigned"
              ? "app.simpleHelper.cancelled"
              : "app.simpleHelper.declined",
          { name: job.customerName },
        ),
      }),
    // Bei Jugendlichen kommt statt der Zusage die Nachricht, dass zuerst die Eltern gefragt wurden. Das ist kein Fehler.
    onError: (e) =>
      notify({
        tone: askedParents(e) ? "good" : "bad",
        text: problemText(e, t, tm),
      }),
    onSettled: () => {
      onSettled();
      refresh();
    },
  });
}

/** Was, wo und für wie viel. Die genaue Adresse gibt es erst nach der Zusage. */
function JobFacts({ job }: { job: HelperGig }) {
  const { t, tm, intl } = useI18n();
  return (
    <div className="space-y-3 text-xl leading-relaxed">
      <p>
        <strong>{tm(plainTitle(job.title))}</strong>
        {job.durationMinutes ? `, ${t("app.simpleHelper.minutes", { minutes: job.durationMinutes })}` : ""}
      </p>
      <p className="[overflow-wrap:anywhere]">
        {t("app.simpleHelper.place")} <strong>{job.address ?? publicLocationLabel(job.district)}</strong>
      </p>
      <p>
        {t("app.simpleHelper.pay")} <strong>{formatEuros(job.budgetCents, intl)}</strong>
      </p>
      {job.description && (
        <p className="whitespace-pre-line border-l-4 border-primary pl-4 [overflow-wrap:anywhere]">
          {job.description}
        </p>
      )}
    </div>
  );
}

/** Einen anderen Tag vorschlagen. Bis zur Antwort gilt der alte Termin. */
function useMoving(job: HelperGig, busy: HelperGig[], isYouth: boolean) {
  const { t } = useI18n();
  const notify = useNotice();
  const proposals = useRescheduleProposals().data;
  const proposal = proposals?.proposals.find((p) => p.gigId === job.id);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const move = useReschedule({
    onDone: (text) => {
      setOpen(false);
      setDate(null);
      notify({ tone: "good", text });
    },
    onError: (text) => notify({ tone: "bad", text }),
  });
  const possible = !!proposals?.available;
  const info: HelperBookingInfo = {
    helperId: "",
    helperName: "",
    isYouth,
    bookable: true,
    reason: null,
    unavailableUntil: null,
    busy: ownBusyTimes(busy, job.id),
    blocked: [],
    services: [],
  };
  return {
    box: proposal && (
      <ProposalBox
        proposal={proposal}
        name={job.customerName}
        scheduledAt={job.scheduledAt}
        move={move}
      />
    ),
    picker: open && possible && (
      <div className="space-y-5">
        <TimePicker
          info={info}
          minutes={job.durationMinutes ?? undefined}
          value={date}
          onChange={setDate}
        />
        {date && (
          <BigButton
            disabled={move.pending}
            onClick={() => move.propose.mutate({ gigId: job.id, scheduledAt: date })}
          >
            <CalendarCheck aria-hidden className="size-6" />
            {t("app.jobCards.suggestThisAppointmentTo", { helperName: job.customerName })}
          </BigButton>
        )}
      </div>
    ),
    button: possible && (
      <BigButton look="plain" aria-expanded={open} onClick={() => setOpen(!open)}>
        <CalendarClock aria-hidden className="size-6" />
        {t(open ? "app.common.keepAppointmentAfterAll" : "app.jobCards.suggestAnotherDay")}
      </BigButton>
    ),
  };
}

const buttons = "flex flex-col gap-4 sm:flex-row sm:flex-wrap";

/** Jemand möchte den Helfer buchen: zusagen oder ablehnen. */
export function RequestCard({
  job,
  late,
  busy,
  isYouth,
  onMessage,
}: {
  job: HelperGig;
  /** Der gewünschte Tag ist schon vorbei: Dann geht nur noch ablehnen oder ein anderer Tag. */
  late: boolean;
  /** Alle eigenen Aufträge, damit belegte Zeiten nicht zur Auswahl stehen */
  busy: HelperGig[];
  isYouth: boolean;
  onMessage?: () => void;
}) {
  const { t, tm, intl } = useI18n();
  const [asking, setAsking] = useState<"yes" | "no" | null>(null);
  const answer = useAnswer(job, () => setAsking(null));
  const moving = useMoving(job, busy, isYouth);
  const when = job.scheduledAt && whenInWords(job.scheduledAt, undefined, intl);
  const title = tm(plainTitle(job.title));
  const price = formatEuros(job.budgetCents, intl);
  return (
    <article className={cn(cardClass, "space-y-6 p-5 sm:p-7")}>
      <div className="flex flex-wrap items-start gap-6">
        <CalendarSheet iso={job.scheduledAt} />
        <div className="min-w-[min(100%,18rem)] flex-1 space-y-4">
          <h3 className="font-brand text-3xl leading-tight [overflow-wrap:anywhere]">
            {t(late ? "app.simpleHelper.lateTitle" : "app.simpleHelper.requestTitle", {
              name: job.customerName,
            })}
          </h3>
          <p className="text-xl">
            {when ? (
              <>
                {t("app.simpleHelper.when")} <strong>{when}</strong>
              </>
            ) : (
              t("app.simpleHelper.noDate")
            )}
          </p>
          <JobFacts job={job} />
          {late ? (
            <p className="text-xl">{t("app.simpleHelper.lateText")}</p>
          ) : (
            <p className="text-lg text-muted-foreground">{t("app.simpleHelper.addressLater")}</p>
          )}
          {isYouth && !late && <p className="text-lg">{t("app.simpleHelper.parentsFirst")}</p>}
        </div>
      </div>
      {moving.box}
      {moving.picker}
      {!late && (
        <div className="hyphens-auto [overflow-wrap:anywhere] [&_p]:text-lg">
          <ContractNotice partner="customer" />
        </div>
      )}
      <div className={buttons}>
        {!late && (
          <BigButton onClick={() => setAsking("yes")}>
            <Check aria-hidden className="size-6" />
            {t("app.simpleHelper.accept")}
          </BigButton>
        )}
        <BigButton look="danger" onClick={() => setAsking("no")}>
          <X aria-hidden className="size-6" />
          {t("app.jobCards.noThankYou")}
        </BigButton>
        {moving.button}
        {onMessage && (
          <BigButton look="plain" onClick={onMessage}>
            <MessageSquare aria-hidden className="size-6" />
            {t("app.common.writeAMessage")}
          </BigButton>
        )}
      </div>
      <AskFirst
        open={asking === "yes"}
        title={t("app.simpleHelper.acceptAsk", { name: job.customerName })}
        text={`${title}${when ? `, ${when}` : ""}, ${price}.`}
        yes={t("app.simpleHelper.accept")}
        pending={answer.isPending}
        onYes={() => answer.mutate(true)}
        onClose={() => setAsking(null)}
      />
      <AskFirst
        open={asking === "no"}
        title={t("app.simpleHelper.declineAsk", { name: job.customerName })}
        text={t("app.simpleHelper.toldRightAway", { name: job.customerName })}
        yes={t("app.jobCards.yesDecline")}
        danger
        pending={answer.isPending}
        onYes={() => answer.mutate(false)}
        onClose={() => setAsking(null)}
      />
    </article>
  );
}

/** Ein zugesagter Termin: wann, wo, bei wem und was noch zu tun ist. */
export function HelperJobCard({
  job,
  step,
  busy,
  isYouth,
  onMessage,
}: {
  job: HelperGig;
  step: HelperStep;
  busy: HelperGig[];
  isYouth: boolean;
  onMessage?: () => void;
}) {
  const { t, intl } = useI18n();
  const [asking, setAsking] = useState(false);
  const answer = useAnswer(job, () => setAsking(false));
  const moving = useMoving(job, busy, isYouth);
  const walks = useWalkMessages();
  const planned = step === "planned";
  const when = job.scheduledAt ? whenInWords(job.scheduledAt, undefined, intl) : "";
  const price = formatEuros(job.budgetCents, intl);
  return (
    <article className={cn(cardClass, "space-y-6 p-5 sm:p-7")}>
      <div className="flex flex-wrap items-start gap-6">
        <CalendarSheet iso={job.scheduledAt} />
        <div className="min-w-[min(100%,18rem)] flex-1 space-y-4">
          <h3 className="font-brand text-3xl leading-tight [overflow-wrap:anywhere]">
            {!job.scheduledAt
              ? t("app.simpleHelper.undatedTitle", { name: job.customerName })
              : t(planned ? "app.simpleHelper.plannedTitle" : "app.simpleHelper.overTitle", {
                  name: job.customerName,
                  when,
                })}
          </h3>
          <JobFacts job={job} />
          <p className="text-xl">
            {t(planned ? "app.simpleHelper.plannedText" : "app.simpleHelper.overText", {
              name: job.customerName,
              price,
            })}
          </p>
        </div>
      </div>
      {planned && moving.box}
      {planned && moving.picker}
      <details className="group rounded-2xl border border-border px-5">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-xl font-semibold [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{t("app.simpleHelper.remember")}</span>
          <ChevronDown aria-hidden className="size-7 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        {/* Dieselbe Liste wie in der normalen Ansicht, nur größer */}
        <div className="pb-5 [&_*]:text-xl [&_input]:size-7 [&_label]:min-h-14">
          <JobReminders
            job={{ id: job.id, serviceType: job.serviceType, customerName: job.customerName }}
            walks={walks}
          />
        </div>
      </details>
      <div className={buttons}>
        {onMessage && (
          <BigButton look={planned ? "plain" : "main"} onClick={onMessage}>
            <MessageSquare aria-hidden className="size-6" />
            {t("app.common.writeAMessage")}
          </BigButton>
        )}
        {planned && (
          <>
            {moving.button}
            <BigButton look="danger" onClick={() => setAsking(true)}>
              <X aria-hidden className="size-6" />
              {t("app.common.cancel2")}
            </BigButton>
          </>
        )}
      </div>
      <AskFirst
        open={asking}
        title={t("app.jobCards.doYouReallyWantTo")}
        text={t("app.simpleHelper.cancelText", { name: job.customerName })}
        yes={t("app.jobCards.yesCancel")}
        danger
        pending={answer.isPending}
        onYes={() => answer.mutate(false)}
        onClose={() => setAsking(false)}
      />
    </article>
  );
}

/** Ein Termin, den jemand anders abgesagt hat. Bleibt stehen, bis der Helfer ihn gelesen hat. */
export function CancelledCard({ job, onSeen }: { job: HelperGig; onSeen: () => void }) {
  const { t, tm, intl } = useI18n();
  return (
    <article className={cn(cardClass, "space-y-5 border-warning-line bg-warning-soft p-5 sm:p-7")}>
      <h3 className="font-brand text-3xl leading-tight [overflow-wrap:anywhere]">
        {t("app.simpleView.cancelledTitle", { helperName: job.customerName })}
      </h3>
      <p className="text-xl">
        <strong>{tm(plainTitle(job.title))}</strong>
        {job.scheduledAt && ` ${whenInWords(job.scheduledAt, undefined, intl)}`}
      </p>
      <p className="text-xl">{t("app.simpleHelper.dontGo")}</p>
      <BigButton onClick={onSeen}>
        <Check aria-hidden className="size-6" />
        {t("app.simpleView.understood")}
      </BigButton>
    </article>
  );
}

/** Ein Betrag in Euro mit Knopf zum Abschicken */
export function PriceField({
  value,
  onChange,
  missing,
  hint,
}: {
  value: string;
  onChange: (text: string) => void;
  missing: boolean;
  hint?: string;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-3">
      <Missing>{missing ? t("app.jobCards.pleaseWriteAnAmountIn") : null}</Missing>
      <label className="block text-xl">
        {t("app.jobCards.yourPriceInEuros")}
        <input
          value={value}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={missing}
          onChange={(e) => onChange(e.target.value)}
          className={cn(fieldClass, "mt-2 w-40 max-w-full")}
        />
      </label>
      {hint && <p className="text-lg text-muted-foreground">{hint}</p>}
    </div>
  );
}

const OFFER_TEXT: Record<string, string> = {
  awaiting_guardian: "app.simpleHelper.offerParents",
  pending: "app.simpleHelper.offerWaiting",
};

/** Ein eigener Preisvorschlag: warten, zurückziehen oder auf einen anderen Preis antworten. */
export function OwnOfferCard({ offer }: { offer: HelperRequestItem }) {
  const { t, tm, intl } = useI18n();
  const notify = useNotice();
  const refresh = useHelperRefresh();
  const acceptFn = useServerFn(acceptCounter);
  const rebidFn = useServerFn(rebid);
  const withdrawFn = useServerFn(declineBid);
  const [asking, setAsking] = useState<"yes" | "no" | null>(null);
  const [countering, setCountering] = useState(false);
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const countered = offer.state === "countered" && offer.counterBidCents != null;
  const name = offer.customerName;
  const settled = {
    onError: (e: unknown) => notify({ tone: "bad", text: problemText(e, t, tm) }),
    onSettled: () => {
      setAsking(null);
      refresh();
    },
  };
  const accept = useMutation({
    mutationFn: () => acceptFn({ data: { negotiationId: offer.id } }),
    onSuccess: () => notify({ tone: "good", text: t("app.simpleHelper.priceAgreed") }),
    ...settled,
  });
  const withdraw = useMutation({
    mutationFn: () => withdrawFn({ data: { negotiationId: offer.id } }),
    onSuccess: () =>
      notify({
        tone: "good",
        text: t(countered ? "app.simpleHelper.declined" : "app.simpleHelper.offerWithdrawn", { name }),
      }),
    ...settled,
  });
  const send = useMutation({
    mutationFn: (bidCents: number) => rebidFn({ data: { negotiationId: offer.id, bidCents } }),
    onSuccess: (res) => {
      setCountering(false);
      setText("");
      notify({
        tone: "good",
        text: tm(res.awaitingGuardian) ?? t("app.jobCards.hasReceivedYourPrice", { helperName: name }),
      });
    },
    ...settled,
  });
  const cents = parseEuroToCents(text);
  const price = formatEuros(offer.counterBidCents ?? offer.bidCents, intl);
  return (
    <article className={cn(cardClass, "space-y-5 p-5 sm:p-7")}>
      <div className="flex flex-wrap items-center gap-5">
        <Initials name={name} />
        <h3 className="min-w-[min(100%,16rem)] flex-1 font-brand text-3xl leading-tight [overflow-wrap:anywhere]">
          {t(countered ? "app.simpleHelper.counterTitle" : "app.simpleHelper.offerTitle", { name, price })}
        </h3>
      </div>
      <p className="text-xl">
        <strong>{tm(plainTitle(offer.title))}</strong>
        {offer.scheduledAt && ` ${whenInWords(offer.scheduledAt, undefined, intl)}`}
      </p>
      {countered ? (
        <>
          <p className="text-xl">
            {t("app.simpleHelper.yourPriceWas", { price: formatEuros(offer.bidCents, intl) })}
          </p>
          <div className="hyphens-auto [overflow-wrap:anywhere] [&_p]:text-lg">
            <ContractNotice partner="customer" />
          </div>
          <div className={buttons}>
            <BigButton onClick={() => setAsking("yes")}>
              <Check aria-hidden className="size-6" />
              {t("app.jobCards.yesAccept")}
            </BigButton>
            <BigButton look="danger" onClick={() => setAsking("no")}>
              <X aria-hidden className="size-6" />
              {t("app.jobCards.noThankYou")}
            </BigButton>
            <BigButton look="plain" aria-expanded={countering} onClick={() => setCountering(!countering)}>
              <Euro aria-hidden className="size-6" />
              {t("app.jobCards.suggestAnotherPrice")}
            </BigButton>
          </div>
          {countering && (
            <form
              noValidate
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (send.isPending) return;
                setTried(true);
                if (cents) send.mutate(cents);
                else goToFirstMissing(e.currentTarget);
              }}
            >
              <PriceField value={text} onChange={setText} missing={tried && !cents} />
              <BigButton type="submit" disabled={send.isPending}>
                {t(send.isPending ? "app.common.sending" : "app.jobCards.sendPrice")}
              </BigButton>
            </form>
          )}
        </>
      ) : (
        <>
          <p className="text-xl">{t(OFFER_TEXT[offer.state] ?? OFFER_TEXT.pending, { name })}</p>
          {offer.state === "pending" && offer.source === "negotiation" && (
            <BigButton look="plain" onClick={() => setAsking("no")}>
              {t("app.simpleHelper.withdrawOffer")}
            </BigButton>
          )}
        </>
      )}
      <AskFirst
        open={asking === "yes"}
        title={t("app.simpleHelper.counterAsk", { price })}
        text={t("app.simpleHelper.counterAskText", { name })}
        yes={t("app.jobCards.yesAccept")}
        pending={accept.isPending}
        onYes={() => accept.mutate()}
        onClose={() => setAsking(null)}
      />
      <AskFirst
        open={asking === "no"}
        title={t(countered ? "app.simpleHelper.counterDeclineAsk" : "app.simpleHelper.withdrawAsk")}
        text={t("app.simpleHelper.toldRightAway", { name })}
        yes={t(countered ? "app.jobCards.yesDecline" : "app.common.yesWithdraw")}
        danger
        pending={withdraw.isPending}
        onYes={() => withdraw.mutate()}
        onClose={() => setAsking(null)}
      />
    </article>
  );
}

/** Ausgeschriebene Arbeit: ansehen, Preis nennen, abschicken. */
export function WorkCard({
  gig,
  isYouth,
  onSent,
}: {
  gig: {
    id: string;
    title: string;
    description: string | null;
    budget_cents: number;
    district: string | null;
    scheduled_at: string | null;
    duration_minutes: number | null;
    profiles: { display_name: string } | null;
  };
  isYouth: boolean;
  onSent: (text: string) => void;
}) {
  const { t, tm, intl } = useI18n();
  const notify = useNotice();
  const refresh = useHelperRefresh();
  const bidFn = useServerFn(createBid);
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState("");
  const [message, setMessage] = useState("");
  const [tried, setTried] = useState(false);
  const cents = parseEuroToCents(price);
  const send = useMutation({
    mutationFn: (bidCents: number) =>
      bidFn({ data: { gigId: gig.id, bidCents, message: message.trim() } }),
    onSuccess: (res) =>
      onSent(
        tm(res.awaitingGuardian) ??
          t("app.simpleHelper.offerSent", {
            name: gig.profiles?.display_name ?? t("app.simpleHelper.customer"),
          }),
      ),
    onError: (e) => notify({ tone: "bad", text: problemText(e, t, tm) }),
    onSettled: refresh,
  });
  useUnsaved(
    `angebot-${gig.id}`,
    open && !!(price.trim() || message.trim()) && !send.isPending && !send.isSuccess,
  );
  return (
    <li className={cn(cardClass, "space-y-5 p-5 sm:p-7")}>
      <h2 className="font-brand text-3xl leading-tight [overflow-wrap:anywhere]">
        {tm(plainTitle(gig.title))}
      </h2>
      <div className="space-y-3 text-xl leading-relaxed">
        <p>
          {gig.scheduled_at ? (
            <>
              {t("app.simpleHelper.when")}{" "}
              <strong>{whenInWords(gig.scheduled_at, undefined, intl)}</strong>
              {gig.duration_minutes
                ? `, ${t("app.simpleHelper.minutes", { minutes: gig.duration_minutes })}`
                : ""}
            </>
          ) : (
            t("app.simpleHelper.noDate")
          )}
        </p>
        <p>
          {t("app.simpleHelper.place")} <strong>{publicLocationLabel(gig.district)}</strong>
        </p>
        {gig.profiles && (
          <p>
            {t("app.simpleHelper.forWhom")} <strong>{gig.profiles.display_name}</strong>
          </p>
        )}
        {gig.budget_cents > 0 && (
          <p>
            {t("app.simpleHelper.wishedPrice")} <strong>{formatEuros(gig.budget_cents, intl)}</strong>
          </p>
        )}
        {gig.description && (
          <p className="whitespace-pre-line border-l-4 border-primary pl-4 [overflow-wrap:anywhere]">
            {gig.description}
          </p>
        )}
      </div>
      {open ? (
        <form
          noValidate
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (send.isPending) return;
            setTried(true);
            if (cents) send.mutate(cents);
            else goToFirstMissing(e.currentTarget);
          }}
        >
          <PriceField
            value={price}
            onChange={setPrice}
            missing={tried && !cents}
            hint={t("app.marketplace.noPlatformFeeGreenmatchIs")}
          />
          <label className="block text-xl">
            {t("app.simpleHelper.offerMessage")}
            <textarea
              rows={3}
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className={cn(fieldClass, "mt-2")}
            />
          </label>
          {isYouth && <p className="text-lg">{t("app.simpleHelper.parentsFirst")}</p>}
          <div className={buttons}>
            <BigButton type="submit" disabled={send.isPending}>
              <Check aria-hidden className="size-6" />
              {t(send.isPending ? "app.common.sending" : "app.simpleHelper.sendOffer")}
            </BigButton>
            <BigButton look="plain" disabled={send.isPending} onClick={() => setOpen(false)}>
              {t("app.common.cancel")}
            </BigButton>
          </div>
        </form>
      ) : (
        <BigButton
          onClick={() => {
            // Der Wunschpreis steht schon da. Wer einverstanden ist, muss nichts tippen.
            if (!price && gig.budget_cents > 0)
              setPrice((gig.budget_cents / 100).toLocaleString("de-DE", { useGrouping: false }));
            setOpen(true);
          }}
        >
          {t("app.simpleHelper.iWantThis")}
        </BigButton>
      )}
    </li>
  );
}

/** Eine erledigte Arbeit. Solange der Helfer noch nicht bewertet hat, steht hier „Wie war es?“. */
export function HelperPastJob({ job, step }: { job: HelperGig; step: HelperStep }) {
  const { t, tm, intl } = useI18n();
  const queryClient = useQueryClient();
  const reviewFn = useServerFn(getGigReview);
  const key = ["simple-gig-review", job.id, "helper_to_customer"];
  const review = useQuery({
    queryKey: key,
    queryFn: () => reviewFn({ data: { gigId: job.id, direction: "helper_to_customer" } }),
    staleTime: 300_000,
  });
  return (
    <li className="space-y-4 py-5">
      <p className="text-xl [overflow-wrap:anywhere]">
        <strong>{tm(plainTitle(job.title))}</strong>
        {job.scheduledAt ? ` ${whenInWords(job.scheduledAt, undefined, intl)}` : ""},{" "}
        {job.customerName}, {formatEuros(job.budgetCents, intl)}
      </p>
      {step === "payment" && (
        <p className="text-lg text-muted-foreground">
          {t("app.simpleHelper.paymentOpen", { name: job.customerName })}
        </p>
      )}
      {review.data && !review.data.review && (
        <ReviewForm
          gigId={job.id}
          name={job.customerName}
          onDone={() => void queryClient.invalidateQueries({ queryKey: key })}
        />
      )}
    </li>
  );
}
