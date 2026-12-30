import {
  CalendarCheck,
  CalendarPlus,
  ChevronRight,
  Megaphone,
  Star,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  JobCard,
  OfferCard,
  PastJob,
  type MyGig,
} from "@/components/simple/job-cards";
import { OpenJobCard } from "@/components/simple/open-job-card";
import {
  BigButton,
  cardClass,
  Initials,
  Section,
} from "@/components/simple/simple-parts";
import { FeedbackPrompt } from "@/components/feedback-prompt";
import { TourStartButton } from "@/components/tour/app-tour";
import { TrustBadge } from "@/components/trust-badge";
import type { MarketplaceHelper } from "@/lib/marketplace.functions";
import {
  allJobs,
  openJobs,
  type SimpleBid,
  type SimpleHelperEntry,
  type SimpleTarget,
  type SimpleTodo,
} from "@/lib/simple-view";
import { cn, formatEuros } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

type Go = (target: SimpleTarget) => void;

const starsText = (
  h: MarketplaceHelper,
  { t, intl }: Pick<ReturnType<typeof useI18n>, "t" | "intl">,
) =>
  h.rating !== null
    ? t("app.common.of5Stars", {
        x: h.rating.toLocaleString(intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      })
    : t("app.common.noReviewsYet");

export function PageTitle({ title, text }: { title: string; text?: string }) {
  return (
    <header className="space-y-2">
      <h1 className="font-brand text-4xl leading-tight">{title}</h1>
      {text && <p className="text-xl text-muted-foreground">{text}</p>}
    </header>
  );
}

function Tile({
  icon,
  title,
  text,
  tour,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  /** Name für die Führung (lib/app-tour.ts) */
  tour?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-tour={tour}
      onClick={onClick}
      className={cn(
        cardClass,
        "grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1 p-5 text-left sm:flex sm:flex-col sm:items-start sm:gap-4 sm:p-6 transition-colors hover:border-primary/60 hover:bg-accent/50",
      )}
    >
      <span
        aria-hidden
        className="row-span-2 flex size-14 items-center justify-center rounded-2xl bg-primary/15 text-primary [&_svg]:size-8"
      >
        {icon}
      </span>
      <span className="self-end font-brand text-2xl leading-tight sm:self-start">{title}</span>
      <span className="self-start text-lg leading-snug text-muted-foreground">{text}</span>
    </button>
  );
}

/** Die erste Seite: drei große Wege und darunter, was gerade wartet. */
export function StartPage({
  todos,
  gigs,
  loading,
  go,
}: {
  todos: SimpleTodo[];
  gigs: MyGig[];
  loading: boolean;
  go: Go;
}) {
  const { t, tm } = useI18n();
  const next = allJobs(gigs).current.find((x) => x.step === "planned");
  return (
    <div className="space-y-12">
      <PageTitle title={t("app.pages.whatWouldYouLikeTo")} />
      <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
        <Tile
          icon={<CalendarPlus />}
          title={t("app.pages.bookAHelper")}
          text={t("app.pages.youChooseSomeoneAndPick")}
          tour="simple-book"
          onClick={() => go({ seite: "buchen" })}
        />
        <Tile
          icon={<Megaphone />}
          title={t("app.common.postWork")}
          text={t("app.pages.youSayWhatNeedsTo")}
          tour="simple-post"
          onClick={() => go({ seite: "ausschreiben" })}
        />
        <Tile
          icon={<CalendarCheck />}
          title={t("app.pages.manageAppointments")}
          text={t("app.pages.viewChangeCancelPayAnd")}
          onClick={() => go({ seite: "termine" })}
        />
      </div>
      <TourStartButton
        tour="simple"
        className="h-auto min-h-14 whitespace-normal rounded-xl px-6 text-lg font-semibold [&_svg]:size-6"
      />

      <FeedbackPrompt calm={!loading && todos.length === 0} large />

      <Section title={t("app.pages.thisIsWaitingForYou")}>
        {todos.length > 0 ? (
          <ul className="space-y-3">
            {todos.map((todo) => (
              <li key={todo.key}>
                <button
                  type="button"
                  onClick={() => go(todo.target)}
                  className="flex min-h-16 w-full items-center justify-between gap-4 rounded-2xl border border-warning-line bg-warning-soft px-5 py-3 text-left text-xl font-semibold hover:border-warning"
                >
                  {tm(todo.text)}
                  <ChevronRight
                    aria-hidden
                    className="size-7 shrink-0 text-warning"
                  />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={cn(cardClass, "p-5 text-xl")}>
            {loading ? t("app.common.loading") : t("app.pages.nothingRightNowAllDone")}
          </p>
        )}
      </Section>

      {next && (
        <Section title={t("app.pages.yourNextAppointment")}>
          <JobCard
            gig={next.gig}
            step={next.step}
            helperName={next.gig.helper_name || t("app.pages.yourHelper")}
            onMessage={() =>
              go({
                seite: "helfer",
                helfer: next.gig.assigned_helper_id!,
                teil: "nachrichten",
              })
            }
          />
        </Section>
      )}
    </div>
  );
}

/** Helfer aussuchen und buchen. Wer schon bekannt ist, steht oben. */
export function BookPage({
  helpers,
  mine,
  loading,
  go,
}: {
  helpers: MarketplaceHelper[];
  mine: SimpleHelperEntry[];
  loading: boolean;
  go: Go;
}) {
  const { t, intl } = useI18n();
  const known = new Set(mine.map((h) => h.id));
  const sorted = [...helpers].sort(
    (a, b) => Number(known.has(b.id)) - Number(known.has(a.id)),
  );
  return (
    <div className="space-y-8">
      <PageTitle
        title={t("app.pages.whoWouldYouLikeTo")}
        text={t("app.pages.thenYouChooseTheWork")}
      />
      {sorted.length === 0 && (
        <p className="text-xl">
          {loading
            ? t("app.common.loadingHelpers")
            : t("app.pages.noHelperIsFreeAt")}
        </p>
      )}
      <ul className="space-y-4">
        {sorted.map((h) => (
          <li
            key={h.id}
            className={cn(cardClass, "flex flex-wrap items-center gap-5 p-5")}
          >
            <Initials name={h.displayName} className="size-16" />
            <div className="min-w-[min(100%,14rem)] flex-1 space-y-1">
              <h2 className="text-2xl font-semibold">{h.displayName}</h2>
              <p className="flex items-center gap-2 text-lg">
                <Star
                  aria-hidden
                  className="size-5 shrink-0 fill-star text-star"
                />
                {starsText(h, { t, intl })}
              </p>
              {h.trustLevel && (
                <div className="py-1.5">
                  <TrustBadge level={h.trustLevel} size="lg" />
                </div>
              )}
              <p className="text-lg text-muted-foreground">
                {known.has(h.id) && t("app.pages.youAlreadyKnowThem")}
                {h.fromPriceCents != null &&
                  t("app.pages.from", { fromPriceCents: formatEuros(h.fromPriceCents, intl) })}
              </p>
            </div>
            <BigButton
              aria-label={t("app.pages.book", { displayName: h.displayName })}
              onClick={() => go({ seite: "buchen", helfer: h.id })}
            >
              <CalendarPlus aria-hidden className="size-6" />
              {t("app.common.book")}
            </BigButton>
          </li>
        ))}
      </ul>
      <BigButton look="plain" onClick={() => go({ seite: "ausschreiben" })}>
        <Megaphone aria-hidden className="size-6" />
        {t("app.pages.postWorkInstead")}
      </BigButton>
    </div>
  );
}

/** Alles verwalten: Angebote, laufende Termine, Ausgeschriebenes und Erledigtes - über alle Helfer hinweg. */
export function JobsPage({
  gigs,
  bids,
  loading,
  go,
}: {
  gigs: MyGig[];
  bids: SimpleBid[];
  loading: boolean;
  go: Go;
}) {
  const { t } = useI18n();
  const { current, past } = allJobs(gigs);
  const open = openJobs(gigs);
  const name = (g: MyGig) => g.helper_name || t("app.pages.yourHelper");
  const empty = current.length + past.length + open.length + bids.length === 0;
  return (
    <div className="space-y-12">
      <PageTitle title={t("app.pages.myAppointments")} />
      <div className="flex flex-wrap gap-4">
        <BigButton onClick={() => go({ seite: "buchen" })}>
          <CalendarPlus aria-hidden className="size-6" />
          {t("app.pages.bookAHelper")}
        </BigButton>
        <BigButton look="plain" onClick={() => go({ seite: "ausschreiben" })}>
          <Megaphone aria-hidden className="size-6" />
          {t("app.common.postWork")}
        </BigButton>
      </div>
      {empty && (
        <p className={cn(cardClass, "p-5 text-xl")}>
          {loading ? t("app.common.loading") : t("app.pages.youDontHaveAnyAppointments")}
        </p>
      )}
      {bids.length > 0 && (
        <Section title={t("app.pages.offersForYou")}>
          {bids.map((b) => (
            <OfferCard key={b.id} bid={b} />
          ))}
        </Section>
      )}
      {current.length > 0 && (
        <Section title={t("app.pages.plannedAndToDo")}>
          {current.map(({ gig, step }) => (
            <JobCard
              key={gig.id}
              gig={gig}
              step={step}
              helperName={name(gig)}
              onMessage={() =>
                go({
                  seite: "helfer",
                  helfer: gig.assigned_helper_id!,
                  teil: "nachrichten",
                })
              }
            />
          ))}
        </Section>
      )}
      {open.length > 0 && (
        <Section title={t("app.pages.posted")}>
          {open.map((g) => (
            <OpenJobCard
              key={g.id}
              gig={g}
              offers={
                bids.filter((b) => b.gigId === g.id && !b.waiting).length
              }
            />
          ))}
        </Section>
      )}
      {past.length > 0 && (
        <Section title={t("app.common.done")}>
          <ul className={cn(cardClass, "divide-y divide-border px-5 sm:px-7")}>
            {past.map(({ gig, step }) => (
              <PastJob
                key={gig.id}
                gig={gig}
                step={step}
                helperName={name(gig)}
              />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

/** Alle Menschen, mit denen man zu tun hat. Ein Tipp führt zu Nachrichten, Terminen und Hilfe bei Problemen. */
export function HelpersPage({
  mine,
  loading,
  go,
}: {
  mine: SimpleHelperEntry[];
  loading: boolean;
  go: Go;
}) {
  const { t, tm } = useI18n();
  return (
    <div className="space-y-8">
      <PageTitle
        title={t("app.pages.yourHelpers")}
        text={t("app.pages.hereYouWriteMessagesAnd")}
      />
      {mine.length === 0 ? (
        <p className={cn(cardClass, "p-5 text-xl")}>
          {loading ? t("app.common.loading") : t("app.pages.nobodyYetBookSomeoneFirst")}
        </p>
      ) : (
        <ul className="space-y-4">
          {mine.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                onClick={() => go({ seite: "helfer", helfer: h.id })}
                className={cn(
                  cardClass,
                  "flex min-h-24 w-full items-center gap-5 p-5 text-left hover:border-primary/60 hover:bg-accent/50",
                )}
              >
                <Initials name={h.name} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-2xl font-semibold">
                    {h.name}
                  </span>
                  <span
                    className={cn(
                      "block text-lg",
                      h.needsYou ? "text-warning" : "text-muted-foreground",
                    )}
                  >
                    {tm(h.hint)}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-7 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <BigButton look="plain" onClick={() => go({ seite: "buchen" })}>
        <UserRound aria-hidden className="size-6" />
        {t("app.pages.seeNewHelpers")}
      </BigButton>
    </div>
  );
}
