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
  plainTitle,
  simpleProgress,
  whenInWords,
  type SimpleBid,
  type SimpleStep,
} from "@/lib/simple-view";
import { useReschedule, useRescheduleProposals } from "@/lib/use-reschedule";
import { cn, formatEuros } from "@/lib/utils";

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
const NO_SHOW = "Der Helfer ist nicht gekommen";

/** Ein laufender Auftrag: links das Kalenderblatt, rechts ein Satz und genau ein Hauptknopf. */
export function JobCard({
  gig,
  step,
  helperName,
  onMessage,
}: {
  gig: MyGig;
  step: SimpleStep;
  helperName: string;
  /** Nur in der Liste aller Termine: führt zu den Nachrichten mit diesem Helfer */
  onMessage?: () => void;
}) {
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
    onError: (e: unknown) => notify({ tone: "bad", text: problemText(e) }),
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
            ? "Die Arbeit ist als erledigt eingetragen. Die Bezahlung wird noch geklärt."
            : "Alles eingetragen: Die Arbeit ist erledigt und bezahlt.",
      }),
    ...settled,
  });
  const cancel = useMutation({
    mutationFn: (why: string) =>
      cancelFn({ data: { gigId: gig.id, reason: why } }),
    onSuccess: () =>
      notify({
        tone: "good",
        text: `Der Termin ist abgesagt. ${helperName} bekommt Bescheid.`,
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
          res.guardian?.message ??
          `Dein Termin ist bei ${helperName} angekommen.`,
      });
    },
    ...settled,
  });

  const title = plainTitle(gig.title);
  const price = formatEuros(gig.budget_cents);
  const headline = {
    planned: `${helperName} kommt ${gig.scheduled_at ? whenInWords(gig.scheduled_at) : ""}.`,
    waiting: `Du hast ${helperName} gefragt. Die Zusage fehlt noch.`,
    date: `Wann soll ${helperName} kommen?`,
    finish: "Ist die Arbeit fertig?",
    pay: `Hast du ${helperName} bezahlt?`,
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
            {title}
            {gig.address ? `, ${gig.address}` : ""}. Preis:{" "}
            <strong>{price}</strong>.
          </p>
          {step === "waiting" && gig.scheduled_at && (
            <p className="text-xl">
              Gewünschter Termin: {whenInWords(gig.scheduled_at)}. Du musst
              nichts weiter tun.
            </p>
          )}
          {step === "planned" && (
            <p className="text-xl">
              Bezahle {helperName} nach der Arbeit direkt, zum Beispiel bar.
              {movable &&
                " Passt der Tag nicht mehr? Dann schlag einen anderen vor."}
            </p>
          )}
          {step === "finish" && (
            <p className="text-xl">
              Gib {helperName} die {price} direkt, zum Beispiel bar. Drücke
              danach auf den Knopf.
            </p>
          )}
          {step === "pay" && (
            <p className="text-xl">
              Die Arbeit ist fertig. Bezahle {helperName} direkt und drücke
              danach auf den Knopf.
            </p>
          )}
        </div>
      </div>

      <Progress done={simpleProgress(step, gig.status)} />

      {proposal && !proposal.mine && (
        <div className="space-y-4 rounded-2xl border border-amber-300/50 bg-amber-300/10 p-5">
          <p className="text-xl">
            {helperName} schlägt einen neuen Termin vor:{" "}
            <strong>{whenInWords(proposal.newScheduledAt)}</strong>.
            {gig.scheduled_at &&
              ` Bisher: ${whenInWords(gig.scheduled_at)}.`}
          </p>
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
            <BigButton
              disabled={move.pending}
              onClick={() =>
                move.respond.mutate({ proposalId: proposal.id, accept: true })
              }
            >
              <Check aria-hidden className="size-6" />
              Neuen Termin annehmen
            </BigButton>
            <BigButton
              look="danger"
              disabled={move.pending}
              onClick={() =>
                move.respond.mutate({ proposalId: proposal.id, accept: false })
              }
            >
              <X aria-hidden className="size-6" />
              Ablehnen
            </BigButton>
          </div>
        </div>
      )}
      {proposal?.mine && (
        <div className="space-y-4 rounded-2xl border border-border p-5">
          <p className="text-xl">
            Du hast <strong>{whenInWords(proposal.newScheduledAt)}</strong>{" "}
            vorgeschlagen. {helperName} muss noch antworten.
            {gig.scheduled_at && " Bis dahin gilt der alte Termin."}
          </p>
          <BigButton
            look="plain"
            disabled={move.pending}
            onClick={() => move.withdraw.mutate(proposal.id)}
          >
            Vorschlag zurückziehen
          </BigButton>
        </div>
      )}
      {moving && movable && (
        <div className="space-y-5">
          {infoQuery.isLoading ? (
            <p className="text-xl">Freie Zeiten werden geladen …</p>
          ) : info?.bookable ? (
            <>
              <TimePicker info={info} value={newDate} onChange={setNewDate} />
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
                  {helperName} diesen Termin vorschlagen
                </BigButton>
              )}
            </>
          ) : (
            <p className="text-xl">
              Die freien Zeiten sind gerade nicht zu sehen. {info?.reason}{" "}
              Schreib {helperName} am besten eine Nachricht.
            </p>
          )}
        </div>
      )}

      {(step === "date" || changing) &&
        (infoQuery.isLoading ? (
          <p className="text-xl">Freie Zeiten werden geladen …</p>
        ) : infoQuery.data?.bookable ? (
          <div className="space-y-5">
            <TimePicker info={infoQuery.data} value={when} onChange={setWhen} />
            {when && (
              <BigButton
                disabled={propose.isPending}
                onClick={() => propose.mutate(when)}
              >
                <CalendarCheck aria-hidden className="size-6" />
                {propose.isPending
                  ? "Wird verschickt …"
                  : "Diesen Termin vorschlagen"}
              </BigButton>
            )}
          </div>
        ) : (
          <p className="text-xl">
            Die freien Zeiten sind gerade nicht zu sehen.{" "}
            {infoQuery.data?.reason} Schreib {helperName} am besten eine
            Nachricht.
          </p>
        ))}

      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
        {(step === "finish" || step === "pay") && (
          <BigButton onClick={() => setAsking("done")}>
            <Check aria-hidden className="size-6" />
            {step === "pay" ? "Ja, ich habe bezahlt" : "Ja, fertig und bezahlt"}
          </BigButton>
        )}
        {step === "date" && gig.status === "assigned" && (
          <BigButton look="plain" onClick={() => setAsking("done")}>
            Die Arbeit ist schon fertig und bezahlt
          </BigButton>
        )}
        {step === "waiting" && (
          <BigButton look="plain" onClick={() => setChanging(!changing)}>
            <CalendarClock aria-hidden className="size-6" />
            {changing ? "Termin doch behalten" : "Anderen Tag wählen"}
          </BigButton>
        )}
        {movable && (
          <BigButton look="plain" onClick={() => setMoving(!moving)}>
            <CalendarClock aria-hidden className="size-6" />
            {moving ? "Termin doch behalten" : "Anderen Tag vorschlagen"}
          </BigButton>
        )}
        {onMessage && (
          <BigButton look="plain" onClick={onMessage}>
            <MessageSquare aria-hidden className="size-6" />
            Nachricht schreiben
          </BigButton>
        )}
        {step !== "pay" && (
          <BigButton look="danger" onClick={() => setAsking("cancel")}>
            <X aria-hidden className="size-6" />
            {step === "waiting" ? "Anfrage zurückziehen" : "Absagen"}
          </BigButton>
        )}
      </div>

      <AskFirst
        open={asking === "done"}
        title={`Hast du ${helperName} ${price} gegeben?`}
        text="Drücke nur auf „Ja“, wenn die Arbeit fertig ist und du bezahlt hast. Das lässt sich nicht zurücknehmen. GreenMatch überweist kein Geld."
        yes="Ja, bezahlt"
        pending={complete.isPending}
        onYes={() => complete.mutate()}
        onClose={() => setAsking(null)}
      />
      <AskFirst
        open={asking === "cancel"}
        title={
          step === "waiting"
            ? "Möchtest du die Anfrage zurückziehen?"
            : "Möchtest du wirklich absagen?"
        }
        text={`${helperName} bekommt sofort Bescheid und sieht den Grund. Was ist der Grund?`}
        yes={step === "waiting" ? "Ja, zurückziehen" : "Ja, absagen"}
        no="Nein, zurück"
        danger
        pending={cancel.isPending}
        onYes={() => (reason ? cancel.mutate(reason) : setReasonMissing(true))}
        onClose={() => setAsking(null)}
      >
        <div role="radiogroup" aria-label="Grund" className="grid gap-2">
          {(step === "finish"
            ? [NO_SHOW, ...CANCEL_REASONS]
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
              {r}
            </label>
          ))}
        </div>
        <div role="alert">
          {reasonMissing && !reason && (
            <p className="font-semibold text-destructive">
              Bitte wähle zuerst einen Grund aus.
            </p>
          )}
        </div>
      </AskFirst>
    </article>
  );
}

/** Ein Helfer möchte einen ausgeschriebenen Auftrag übernehmen. */
export function OfferCard({ bid }: { bid: SimpleBid }) {
  const notify = useNotice();
  const refresh = useRefresh();
  const acceptFn = useServerFn(acceptBid);
  const declineFn = useServerFn(declineBid);
  const counterFn = useServerFn(counterBid);
  const [asking, setAsking] = useState<"yes" | "no" | null>(null);
  const [countering, setCountering] = useState(false);
  const [counterText, setCounterText] = useState("");
  const settled = {
    onError: (e: unknown) => notify({ tone: "bad", text: problemText(e) }),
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
          res.guardian?.message ??
          `Du hast das Angebot von ${bid.helperName} angenommen.`,
      }),
    ...settled,
  });
  const decline = useMutation({
    mutationFn: () => declineFn({ data: { negotiationId: bid.id } }),
    onSuccess: () =>
      notify({
        tone: "good",
        text: `Du hast das Angebot von ${bid.helperName} abgelehnt.`,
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
        text: `Dein Preis ist bei ${bid.helperName} angekommen.`,
      });
    },
    ...settled,
  });
  const sendCounter = () => {
    const cents = parseEuroToCents(counterText);
    if (!cents) {
      notify({
        tone: "bad",
        text: "Bitte schreib einen Betrag in Euro, zum Beispiel 30.",
      });
      return;
    }
    counter.mutate(cents);
  };
  const title = plainTitle(bid.gigTitle);
  const price = formatEuros(bid.priceCents);

  return (
    <article className={cn(cardClass, "space-y-5 p-5 sm:p-7")}>
      <div className="flex flex-wrap items-center gap-5">
        <Initials name={bid.helperName} />
        <h3 className="min-w-[min(100%,16rem)] flex-1 font-brand text-3xl leading-tight">
          {bid.waiting
            ? `Du hast ${bid.helperName} ${price} vorgeschlagen.`
            : `${bid.helperName} möchte das für ${price} machen.`}
        </h3>
      </div>
      <p className="text-xl">
        Deine Arbeit: <strong>{title}</strong>
        {bid.waiting && ". Die Antwort fehlt noch. Du musst nichts weiter tun."}
      </p>
      {bid.message && (
        <p className="border-l-4 border-primary pl-4 text-xl">
          „{bid.message}“
        </p>
      )}
      {!bid.waiting && (
        <>
          <div className="[&_p]:text-lg">
            <ContractNotice partner="helper" />
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
            <BigButton onClick={() => setAsking("yes")}>
              <Check aria-hidden className="size-6" />
              Ja, annehmen
            </BigButton>
            <BigButton look="danger" onClick={() => setAsking("no")}>
              <X aria-hidden className="size-6" />
              Nein, danke
            </BigButton>
            <BigButton look="plain" onClick={() => setCountering(!countering)}>
              <Euro aria-hidden className="size-6" />
              Anderen Preis vorschlagen
            </BigButton>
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
                Dein Preis in Euro
                <input
                  value={counterText}
                  inputMode="decimal"
                  onChange={(e) => setCounterText(e.target.value)}
                  className={cn(fieldClass, "mt-2 w-40")}
                />
              </label>
              <BigButton type="submit" disabled={counter.isPending}>
                {counter.isPending ? "Wird verschickt …" : "Preis abschicken"}
              </BigButton>
            </form>
          )}
        </>
      )}
      <AskFirst
        open={asking === "yes"}
        title={`${bid.helperName} für ${price} nehmen?`}
        text={`Arbeit: ${title}. Andere Helfer bekommen dann eine Absage.`}
        yes="Ja, annehmen"
        pending={accept.isPending}
        onYes={() => accept.mutate()}
        onClose={() => setAsking(null)}
      />
      <AskFirst
        open={asking === "no"}
        title={`Angebot von ${bid.helperName} ablehnen?`}
        text={`Arbeit: ${title}, ${price}.`}
        yes="Ja, ablehnen"
        danger
        pending={decline.isPending}
        onYes={() => decline.mutate()}
        onClose={() => setAsking(null)}
      />
    </article>
  );
}

const STAR_WORDS = [
  "Schlecht",
  "Nicht so gut",
  "In Ordnung",
  "Gut",
  "Sehr gut",
];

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
  const notify = useNotice();
  const refresh = useRefresh();
  const reviewFn = useServerFn(createReview);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const review = useMutation({
    mutationFn: () =>
      reviewFn({
        data: { gigId: gig.id, rating: stars, comment: comment.trim() },
      }),
    onSuccess: () =>
      notify({ tone: "good", text: "Danke, deine Bewertung ist gespeichert." }),
    onError: (e) => notify({ tone: "bad", text: problemText(e) }),
    onSettled: refresh,
  });

  return (
    <li className="space-y-4 py-5">
      <p className="text-xl">
        <strong>{plainTitle(gig.title)}</strong>
        {gig.scheduled_at ? ` ${whenInWords(gig.scheduled_at)}` : ""},{" "}
        {formatEuros(gig.budget_cents)}
      </p>
      {step === "review" && (
        <div className="space-y-4">
          <p id={`stars-${gig.id}`} className="text-xl">
            Wie war es mit {helperName}?
          </p>
          <div
            role="group"
            aria-labelledby={`stars-${gig.id}`}
            className="flex flex-wrap items-center gap-2"
          >
            {STAR_WORDS.map((word, i) => (
              <button
                key={word}
                type="button"
                aria-pressed={stars === i + 1}
                aria-label={`${i + 1} von 5 Sternen: ${word}`}
                onClick={() => setStars(i + 1)}
                className="flex size-14 items-center justify-center rounded-2xl border border-input bg-secondary/60 hover:bg-accent"
              >
                <Star
                  aria-hidden
                  className={cn(
                    "size-8",
                    i < stars
                      ? "fill-amber-300 text-amber-300"
                      : "text-muted-foreground",
                  )}
                />
              </button>
            ))}
            {stars > 0 && (
              <span className="pl-2 text-xl font-semibold">
                {STAR_WORDS[stars - 1]}
              </span>
            )}
          </div>
          {stars > 0 && (
            <>
              <label className="block text-xl">
                Möchtest du noch etwas dazu schreiben? Du kannst das Feld leer
                lassen.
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
                  ? "Wird gespeichert …"
                  : "Bewertung abschicken"}
              </BigButton>
            </>
          )}
        </div>
      )}
    </li>
  );
}
