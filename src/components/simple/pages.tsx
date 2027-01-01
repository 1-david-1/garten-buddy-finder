import {
  CalendarCheck,
  CalendarPlus,
  ChevronRight,
  Megaphone,
  Star,
  UserRound,
} from "lucide-react";
import { useId, type ReactNode } from "react";
import {
  JobCard,
  MissedJobCard,
  OfferCard,
  PastJob,
  type MyGig,
} from "@/components/simple/job-cards";
import { OpenJobCard } from "@/components/simple/open-job-card";
import {
  BigButton,
  cardClass,
  fieldClass,
  Initials,
  Section,
} from "@/components/simple/simple-parts";
import { FeedbackPrompt } from "@/components/feedback-prompt";
import { TourStartButton } from "@/components/tour/app-tour";
import { TrustBadge } from "@/components/trust-badge";
import { serviceParts } from "@/lib/dashboard-format";
import type { MarketplaceHelper } from "@/lib/marketplace.functions";
import {
  allJobs,
  filterHelpers,
  openJobs,
  type HelperFilter,
  type SimpleBid,
  type SimpleHelperEntry,
  type SimpleTarget,
  type SimpleTodo,
  type Missed,
} from "@/lib/simple-view";
import { SERVICE_TYPES } from "@/lib/service-types";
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
      <h1 className="hyphens-auto font-brand text-4xl leading-tight [overflow-wrap:anywhere]">{title}</h1>
      {text && <p className="text-xl text-muted-foreground">{text}</p>}
    </header>
  );
}

export function Tile({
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
        "grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-1 p-5 text-left sm:flex sm:flex-col sm:items-start sm:gap-4 sm:p-6 transition-colors hover:border-primary/60 hover:bg-accent/50",
      )}
    >
      <span
        aria-hidden
        className="row-span-2 flex size-14 items-center justify-center rounded-2xl bg-primary/15 text-primary [&_svg]:size-8"
      >
        {icon}
      </span>
      <span className="max-w-full self-end hyphens-auto font-brand text-2xl leading-tight [overflow-wrap:anywhere] sm:self-start">{title}</span>
      <span className="self-start text-lg leading-snug text-muted-foreground">{text}</span>
    </button>
  );
}

/** Was auf eine Antwort wartet. Jede Zeile führt an die richtige Stelle. */
export function TodoList({
  todos,
  loading,
  go,
}: {
  todos: SimpleTodo[];
  loading: boolean;
  go: Go;
}) {
  const { t, tm } = useI18n();
  return todos.length > 0 ? (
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
  const { t } = useI18n();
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
        <TodoList todos={todos} loading={loading} go={go} />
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
  needsCheck,
  filter,
  onFilter,
  go,
}: {
  helpers: MarketplaceHelper[];
  /** Bleibt erhalten, wenn man zu einem Helfer geht und zurückkommt */
  filter: HelperFilter;
  onFilter: (filter: HelperFilter) => void;
  /** Fehlt für diesen Jugendlichen noch der persönliche Abgleich? */
  needsCheck: (helperId: string) => boolean;
  mine: SimpleHelperEntry[];
  loading: boolean;
  go: Go;
}) {
  const { t, tm, intl } = useI18n();
  const id = useId();
  const known = new Set(mine.filter((h) => !h.onlyCancelled).map((h) => h.id));
  // Aussuchen lohnt sich erst, wenn es eine Auswahl gibt.
  const cities = [
    ...new Set(helpers.map((h) => h.city?.trim() ?? "").filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "de"));
  const filtering = !!filter.work || !!filter.city;
  const sorted = filterHelpers(
    [...helpers].sort(
      (a, b) => Number(known.has(b.id)) - Number(known.has(a.id)),
    ),
    filter,
  );
  return (
    <div className="space-y-8">
      <PageTitle
        title={t("app.pages.whoWouldYouLikeTo")}
        text={t("app.pages.thenYouChooseTheWork")}
      />
      {(helpers.length > 1 || filtering) && (
        <div className={cn(cardClass, "grid gap-5 p-5 sm:grid-cols-2 sm:p-7")}>
          <div className="min-w-0">
            <label htmlFor={`${id}-work`} className="mb-2 block text-xl">
              {t("app.simpleView.filterWork")}
            </label>
            <select
              id={`${id}-work`}
              value={filter.work}
              onChange={(e) => onFilter({ ...filter, work: e.target.value })}
              className={fieldClass}
            >
              <option value="">{t("app.simpleView.filterAnyWork")}</option>
              {SERVICE_TYPES.map((s) => (
                <option key={s.value} value={s.value}>
                  {tm(serviceParts(s.value).name)}
                </option>
              ))}
            </select>
          </div>
          {(cities.length > 1 || filter.city) && (
            <div className="min-w-0">
              <label htmlFor={`${id}-city`} className="mb-2 block text-xl">
                {t("app.simpleView.filterCity")}
              </label>
              <select
                id={`${id}-city`}
                value={filter.city}
                onChange={(e) => onFilter({ ...filter, city: e.target.value })}
                className={fieldClass}
              >
                <option value="">{t("app.simpleView.filterAnyCity")}</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
      <div role="status" className="space-y-4 text-xl empty:hidden">
        {loading && helpers.length === 0 ? (
          <p>{t("app.common.loadingHelpers")}</p>
        ) : sorted.length === 0 ? (
          <p>
            {filtering
              ? t("app.simpleView.filterNone")
              : t("app.pages.noHelperIsFreeAt")}
          </p>
        ) : filtering ? (
          <p>
            {sorted.length === 1
              ? t("app.simpleView.filterOne")
              : t("app.simpleView.filterCount", { count: sorted.length })}
          </p>
        ) : null}
      </div>
      {filtering && (
        <BigButton look="plain" onClick={() => onFilter({ work: "", city: "" })}>
          {t("app.simpleView.filterReset")}
        </BigButton>
      )}
      <ul className="space-y-4">
        {sorted.map((h) => (
          <li
            key={h.id}
            className={cn(cardClass, "flex flex-wrap items-center gap-5 p-5")}
          >
            <Initials name={h.displayName} className="size-16" />
            <div className="min-w-[min(100%,14rem)] flex-1 space-y-1">
              <h2 className="break-words text-2xl font-semibold">{h.displayName}</h2>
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
              {filter.work && h.serviceTypes.length === 0 && (
                <p className="text-lg">{t("app.simpleView.filterAsk")}</p>
              )}
              <p className="text-lg text-muted-foreground">
                {known.has(h.id) && t("app.pages.youAlreadyKnowThem")}
                {h.fromPriceCents != null &&
                  t("app.pages.from", { fromPriceCents: formatEuros(h.fromPriceCents, intl) })}
              </p>
              {needsCheck(h.id) && (
                <p className="text-lg font-semibold text-warning">
                  {t("app.simpleView.youthCheckShort")}
                </p>
              )}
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
  missed,
  onSeen,
  loading,
  go,
}: {
  gigs: MyGig[];
  bids: SimpleBid[];
  /** Termine, die ausfallen, ohne dass der Auftraggeber abgesagt hat */
  missed: Missed<MyGig>[];
  onSeen: (id: string) => void;
  loading: boolean;
  go: Go;
}) {
  const { t } = useI18n();
  const { current, past } = allJobs(gigs);
  const open = openJobs(gigs);
  const name = (g: MyGig) => g.helper_name || t("app.pages.yourHelper");
  const empty = current.length + past.length + open.length + bids.length + missed.length === 0;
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
      {missed.length > 0 && (
        <Section title={t("app.simpleView.cancelledSection")}>
          {missed.map((m) => (
            <MissedJobCard
              key={m.id}
              missed={m}
              onSeen={() => onSeen(m.id)}
              onOther={() => go({ seite: "buchen" })}
            />
          ))}
        </Section>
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
              onOther={() => go({ seite: "buchen" })}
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

/** Eine Person in der Liste */
export function PersonButton({
  name,
  hint,
  strong,
  onClick,
}: {
  name: string;
  hint: string;
  /** Sie wartet auf eine Antwort */
  strong: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        cardClass,
        "flex min-h-24 w-full flex-wrap items-center gap-5 p-5 text-left hover:border-primary/60 hover:bg-accent/50",
      )}
    >
      <Initials name={name} />
      {/* Bei großer Schrift auf schmalen Handys rutscht der Name unter das Kürzel, statt mitten im Wort umzubrechen. */}
      <span className="min-w-0 flex-1 basis-28">
        <span className="block hyphens-auto break-words text-2xl font-semibold">{name}</span>
        <span
          className={cn(
            "block text-lg",
            strong ? "text-warning" : "text-muted-foreground",
          )}
        >
          {hint}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-7 shrink-0" />
    </button>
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
              <PersonButton
                name={h.name}
                hint={tm(h.hint)}
                strong={h.needsYou}
                onClick={() => go({ seite: "helfer", helfer: h.id })}
              />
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
