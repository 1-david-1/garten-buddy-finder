import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Annoyed, Frown, Smile, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { EDGE } from "@/components/landing/scroll";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import {
  afterAnswer,
  afterShown,
  MAX_COMMENT,
  mayAsk,
  readFeedbackState,
  writeFeedbackState,
  type FeedbackMood,
} from "@/lib/feedback";
import {
  getFeedbackReadiness,
  sendAppFeedback,
} from "@/lib/feedback.functions";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Zeitpunkt, zu dem dieser Teil der App geladen wurde: praktisch die erste Übersicht nach dem Öffnen. */
const openedAt = Date.now();

const CHOICES: { mood: FeedbackMood; label: string; icon: LucideIcon }[] = [
  { mood: "good", label: "app.feedback.good", icon: Smile },
  { mood: "ok", label: "app.feedback.ok", icon: Annoyed },
  { mood: "bad", label: "app.feedback.bad", icon: Frown },
];

/**
 * Freundliche Frage zur App selbst, als Karte im Inhalt statt als Fenster darüber: Sie unterbricht nichts und lässt sich
 * übergehen. Steht nur auf Übersichtsseiten. Regeln: lib/feedback.ts.
 */
export function FeedbackPrompt({
  calm,
  large = false,
  className,
}: {
  /** true, wenn gerade nichts auf die Person wartet (geladen und keine offenen Aufgaben) */
  calm: boolean;
  /** Schriftgröße der einfachen Ansicht */
  large?: boolean;
  className?: string;
}) {
  const { user } = useAuth();
  const userId = user?.id;
  // Nur beim Betreten der Übersicht entschieden: Die Karte soll nicht auftauchen, während jemand dort liest.
  const [allowed] = useState(() => {
    const state = userId ? readFeedbackState(userId) : null;
    return !!state && mayAsk(state, new Date(), Date.now() - openedAt);
  });
  const [shown, setShown] = useState(false);
  const [closed, setClosed] = useState(false);
  const readyFn = useServerFn(getFeedbackReadiness);
  const ready = useQuery({
    queryKey: ["feedback-readiness", userId],
    queryFn: () => readyFn(),
    enabled: allowed && calm,
    staleTime: Infinity,
    retry: false,
  });

  // Einmal da, bleibt die Karte für diesen Besuch stehen, auch wenn währenddessen etwas Neues hereinkommt.
  useEffect(() => {
    if (allowed && calm && ready.data?.ready) setShown(true);
  }, [allowed, calm, ready.data]);

  if (!shown || closed || !userId) return null;
  return (
    <FeedbackCard
      large={large}
      className={className}
      onSeen={() => {
        const state = readFeedbackState(userId);
        if (state) writeFeedbackState(userId, afterShown(state, new Date()));
      }}
      onClose={() => setClosed(true)}
      onAnswered={() => writeFeedbackState(userId, afterAnswer(new Date()))}
    />
  );
}

function FeedbackCard({
  large,
  className,
  onSeen,
  onClose,
  onAnswered,
}: {
  large: boolean;
  className?: string;
  /** Die Karte war wirklich im Bild, nicht nur weiter unten auf der Seite */
  onSeen: () => void;
  onClose: () => void;
  onAnswered: () => void;
}) {
  const { t, tm } = useI18n();
  const id = useId();
  const card = useRef<HTMLElement>(null);
  const seen = useRef(onSeen);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        seen.current();
      },
      { threshold: 0.3 },
    );
    if (card.current) observer.observe(card.current);
    return () => observer.disconnect();
  }, []);
  const [mood, setMood] = useState<FeedbackMood | null>(null);
  const [comment, setComment] = useState("");
  const sendFn = useServerFn(sendAppFeedback);
  const send = useMutation({
    mutationFn: (m: FeedbackMood) =>
      sendFn({ data: { mood: m, comment: comment.trim() || undefined } }),
    onSuccess: onAnswered,
  });
  const body = large ? "text-xl" : "text-base";

  return (
    <section
      ref={card}
      aria-labelledby={send.isSuccess ? undefined : `${id}-title`}
      className={cn(
        "relative rounded-3xl bg-card p-5 sm:p-7",
        EDGE,
        body,
        className,
      )}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={t("app.common.close")}
        className="absolute right-2 top-2 flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X aria-hidden className={large ? "size-7" : "size-5"} />
      </button>

      {send.isSuccess ? (
        <p role="status" className="pr-12 font-semibold">
          {t("app.feedback.thanks")}
        </p>
      ) : (
        <>
          <h2
            id={`${id}-title`}
            className={cn("plate mr-12", large ? "text-3xl" : "text-2xl")}
          >
            <span>{t("app.feedback.title")}</span>
          </h2>
          <p className="mt-4 max-w-prose">{t("app.feedback.intro")}</p>
          <div
            role="group"
            aria-labelledby={`${id}-title`}
            className="mt-4 grid max-w-lg grid-cols-3 gap-2.5 sm:gap-3"
          >
            {CHOICES.map(({ mood: value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={mood === value}
                onClick={() => setMood(value)}
                className={cn(
                  "flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-1 py-3 text-center font-semibold leading-tight transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                  mood === value
                    ? "border-[#16241b] bg-[var(--shutter)] text-white dark:border-[#587062]"
                    : "border-input bg-background hover:bg-accent",
                )}
              >
                <Icon aria-hidden className={large ? "size-9" : "size-7"} />
                {t(label)}
              </button>
            ))}
          </div>

          {mood && (
            <form
              className="mt-5 max-w-lg space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!send.isPending) send.mutate(mood);
              }}
            >
              <label htmlFor={`${id}-comment`} className="block font-semibold">
                {t(
                  mood === "good"
                    ? "app.feedback.commentGood"
                    : "app.feedback.commentOther",
                )}
              </label>
              <Textarea
                id={`${id}-comment`}
                value={comment}
                maxLength={MAX_COMMENT}
                rows={3}
                aria-describedby={`${id}-privacy`}
                onChange={(e) => setComment(e.target.value)}
                className={cn(
                  "bg-background",
                  large ? "text-xl md:text-xl" : "text-base md:text-base",
                )}
              />
              <p
                id={`${id}-privacy`}
                className={cn(
                  "text-muted-foreground",
                  large ? "text-lg" : "text-sm",
                )}
              >
                {t("app.feedback.privacy")}
              </p>
              {send.isError && (
                <p role="alert" className="font-medium text-destructive">
                  {/* Hinweise auf Kontaktdaten kommen als deutscher Klartext vom Server, alles andere bekommt einen eigenen Satz */}
                  {send.error.message.startsWith("Bitte ")
                    ? tm(send.error.message)
                    : t("app.feedback.failed")}
                </p>
              )}
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Button
                  type="submit"
                  size="lg"
                  disabled={send.isPending}
                  className={cn(large && "min-h-14 text-xl")}
                >
                  {send.isPending
                    ? t("app.feedback.sending")
                    : t("app.feedback.send")}
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="ghost"
                  onClick={onClose}
                  className={cn(large && "min-h-14 text-xl")}
                >
                  {t("app.feedback.later")}
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}
