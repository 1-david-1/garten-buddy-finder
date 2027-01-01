import { useEffect, useId, useState } from "react";
import { CalendarCheck, CalendarDays, Inbox, History, Search, ShieldAlert } from "lucide-react";
import { FeedbackPrompt } from "@/components/feedback-prompt";
import { SafetyAbortButton } from "@/components/safety-abort-button";
import { SafetyActions } from "@/components/safety-actions";
import {
  CancelledCard,
  HelperJobCard,
  HelperPastJob,
  OwnOfferCard,
  RequestCard,
  WorkCard,
  type HelperGig,
} from "@/components/simple/helper-job-cards";
import { PageTitle, PersonButton, Tile, TodoList } from "@/components/simple/pages";
import { SimpleChat } from "@/components/simple/simple-chat";
import {
  BigButton,
  cardClass,
  fieldClass,
  Initials,
  Section,
  useNotice,
} from "@/components/simple/simple-parts";
import { TourStartButton } from "@/components/tour/app-tour";
import { serviceParts } from "@/lib/dashboard-format";
import { isActiveStatus } from "@/lib/gig-status";
import type { getAvailableGigs } from "@/lib/gigs.functions";
import type { HelperRequestItem } from "@/lib/negotiations.functions";
import { SERVICE_TYPES } from "@/lib/service-types";
import {
  findWork,
  helperJobs,
  openOffers,
  type SimpleCustomer,
  type WorkFilter,
} from "@/lib/simple-helper";
import type { SimpleConversation, SimpleTarget, SimpleTodo } from "@/lib/simple-view";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

type Go = (target: SimpleTarget) => void;
export type OpenGig = Awaited<ReturnType<typeof getAvailableGigs>>["gigs"][number];

/** Knöpfe aus der normalen Ansicht in der Größe der einfachen */
export const bigSafetyButtons =
  "[&_button]:h-auto [&_button]:min-h-14 [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:border [&_button]:px-4 [&_button]:text-xl [&_button]:[overflow-wrap:anywhere] sm:[&_button]:px-6 [&_h4]:text-xl [&_p]:text-lg [&_textarea]:text-xl";

export const tileGrid =
  "grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))]";

export const tourButton =
  "h-auto min-h-14 whitespace-normal rounded-xl px-6 text-lg font-semibold [&_svg]:size-6";

const messagesWith = (person: string): SimpleTarget => ({
  seite: "nachrichten",
  person,
  teil: "nachrichten",
});

export function HelperStartPage({
  todos,
  jobs,
  isYouth,
  loading,
  go,
}: {
  todos: SimpleTodo[];
  jobs: HelperGig[];
  isYouth: boolean;
  loading: boolean;
  go: Go;
}) {
  const { t } = useI18n();
  const next = helperJobs(jobs).current.find((x) => x.step === "planned" && x.job.scheduledAt);
  return (
    <div className="space-y-12">
      <PageTitle title={t("app.pages.whatWouldYouLikeTo")} />
      <div className={tileGrid}>
        <Tile
          icon={<Inbox />}
          title={t("app.simpleHelper.tileRequests")}
          text={t("app.simpleHelper.tileRequestsText")}
          onClick={() => go({ seite: "anfragen" })}
        />
        <Tile
          icon={<Search />}
          title={t("app.simpleHelper.findWork")}
          text={t("app.simpleHelper.tileWorkText")}
          tour="simple-work"
          onClick={() => go({ seite: "arbeit" })}
        />
        <Tile
          icon={<CalendarCheck />}
          title={t("app.pages.manageAppointments")}
          text={t("app.simpleHelper.tileDatesText")}
          onClick={() => go({ seite: "termine" })}
        />
      </div>
      <TourStartButton tour="simpleHelper" className={tourButton} />
      <FeedbackPrompt calm={!loading && todos.length === 0} large />
      <Section title={t("app.pages.thisIsWaitingForYou")}>
        <TodoList todos={todos} loading={loading} go={go} />
      </Section>
      {next && (
        <Section title={t("app.pages.yourNextAppointment")}>
          <HelperJobCard
            job={next.job}
            step={next.step}
            busy={jobs}
            isYouth={isYouth}
            onMessage={() => go(messagesWith(next.job.customerId))}
          />
        </Section>
      )}
    </div>
  );
}

/** Wer den Helfer buchen möchte und wo er selbst einen Preis genannt hat. */
export function RequestsPage({
  jobs,
  offers,
  isYouth,
  loading,
  go,
}: {
  jobs: HelperGig[];
  offers: HelperRequestItem[];
  isYouth: boolean;
  loading: boolean;
  go: Go;
}) {
  const { t } = useI18n();
  const { requests } = helperJobs(jobs);
  const open = openOffers(offers);
  return (
    <div className="space-y-12">
      <PageTitle title={t("app.simpleHelper.requests")} text={t("app.simpleHelper.requestsText")} />
      <div className="space-y-6">
        {requests.length === 0 && (
          <p className={cn(cardClass, "p-5 text-xl")}>
            {t(loading ? "app.common.loading" : "app.simpleHelper.noRequests")}
          </p>
        )}
        {requests.map(({ job, step }) => (
          <RequestCard
            key={job.id}
            job={job}
            late={step === "late"}
            busy={jobs}
            isYouth={isYouth}
            onMessage={() => go(messagesWith(job.customerId))}
          />
        ))}
      </div>
      {open.length > 0 && (
        <Section title={t("app.simpleHelper.yourOffers")}>
          {open.map((o) => (
            <OwnOfferCard key={`${o.source}-${o.id}`} offer={o} />
          ))}
        </Section>
      )}
      <BigButton look="plain" onClick={() => go({ seite: "arbeit" })}>
        <Search aria-hidden className="size-6" />
        {t("app.simpleHelper.findWork")}
      </BigButton>
    </div>
  );
}

const SHOWN = 10;

/** Ausgeschriebene Arbeit ansehen und einen Preis nennen. */
export function WorkPage({
  gigs,
  offers,
  isYouth,
  loading,
  filter,
  onFilter,
  go,
}: {
  gigs: OpenGig[];
  offers: HelperRequestItem[];
  isYouth: boolean;
  loading: boolean;
  filter: WorkFilter;
  onFilter: (filter: WorkFilter) => void;
  go: Go;
}) {
  const { t, tm } = useI18n();
  const notify = useNotice();
  const id = useId();
  const [count, setCount] = useState(SHOWN);
  const all = findWork(gigs, offers, { work: "", district: "" });
  const found = findWork(gigs, offers, filter);
  const filtering = !!filter.work || !!filter.district;
  const works = SERVICE_TYPES.filter((s) => all.some((g) => g.service_type === s.value));
  const districts = [...new Set(all.map((g) => g.district?.trim() ?? "").filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, "de"),
  );
  const fields = [
    {
      key: "work" as const,
      label: "app.simpleView.filterWork",
      any: "app.simpleView.filterAnyWork",
      options: works.map((s) => ({ value: s.value, text: tm(serviceParts(s.value).name) })),
    },
    {
      key: "district" as const,
      label: "app.simpleHelper.filterDistrict",
      any: "app.simpleHelper.filterAnyDistrict",
      options: districts.map((d) => ({ value: d, text: d })),
    },
  ].filter((f) => f.options.length > 1 || filter[f.key]);
  return (
    <div className="space-y-8">
      <PageTitle title={t("app.simpleHelper.findWork")} text={t("app.simpleHelper.findWorkText")} />
      {fields.length > 0 && (
        <div className={cn(cardClass, "grid gap-5 p-5 sm:grid-cols-2 sm:p-7")}>
          {fields.map((f) => (
            <div key={f.key} className="min-w-0">
              <label htmlFor={`${id}-${f.key}`} className="mb-2 block text-xl">
                {t(f.label)}
              </label>
              <select
                id={`${id}-${f.key}`}
                value={filter[f.key]}
                onChange={(e) => {
                  setCount(SHOWN);
                  onFilter({ ...filter, [f.key]: e.target.value });
                }}
                className={fieldClass}
              >
                <option value="">{t(f.any)}</option>
                {/* Ist zur gewählten Arbeit nichts mehr da, bleibt die Auswahl trotzdem sichtbar. */}
                {filter[f.key] && !f.options.some((o) => o.value === filter[f.key]) && (
                  <option value={filter[f.key]}>
                    {f.key === "work" ? tm(serviceParts(filter.work).name) : filter.district}
                  </option>
                )}
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.text}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
      <p role="status" className="text-xl">
        {loading && gigs.length === 0
          ? t("app.common.loading")
          : found.length === 0
            ? t(filtering ? "app.simpleHelper.workNone" : "app.simpleHelper.workNothing")
            : found.length === 1
              ? t("app.simpleHelper.workOne")
              : t("app.simpleHelper.workCount", { count: found.length })}
      </p>
      {filtering && (
        <BigButton look="plain" onClick={() => onFilter({ work: "", district: "" })}>
          {t("app.simpleView.filterReset")}
        </BigButton>
      )}
      <ul className="space-y-6">
        {found.slice(0, count).map((g) => (
          <WorkCard
            key={g.id}
            gig={g}
            isYouth={isYouth}
            onSent={(text) => {
              // Der eigene Preis steht jetzt unter „Anfragen“.
              go({ seite: "anfragen" });
              notify({ tone: "good", text });
            }}
          />
        ))}
      </ul>
      {found.length > count && (
        <BigButton look="plain" onClick={() => setCount(count + SHOWN)}>
          {t("app.simpleHelper.showMore")}
        </BigButton>
      )}
    </div>
  );
}

function PastJobs({ past }: { past: ReturnType<typeof helperJobs<HelperGig>>["past"] }) {
  const { t } = useI18n();
  const [count, setCount] = useState(5);
  return (
    <>
      <ul className={cn(cardClass, "divide-y divide-border px-5 sm:px-7")}>
        {past.slice(0, count).map(({ job, step }) => (
          <HelperPastJob key={job.id} job={job} step={step} />
        ))}
      </ul>
      {past.length > count && (
        <BigButton look="plain" onClick={() => setCount(count + 10)}>
          {t("app.simpleHelper.showMore")}
        </BigButton>
      )}
    </>
  );
}

export function HelperDatesPage({
  jobs,
  cancelled,
  onSeen,
  isYouth,
  loading,
  go,
}: {
  jobs: HelperGig[];
  /** Termine, die jemand anders abgesagt hat */
  cancelled: HelperGig[];
  onSeen: (id: string) => void;
  isYouth: boolean;
  loading: boolean;
  go: Go;
}) {
  const { t } = useI18n();
  const { requests, current, past } = helperJobs(jobs);
  return (
    <div className="space-y-12">
      <PageTitle title={t("app.pages.myAppointments")} />
      {requests.length > 0 && (
        <BigButton onClick={() => go({ seite: "anfragen" })}>
          {requests.length === 1
            ? t("app.simpleHelper.oneRequest")
            : t("app.simpleHelper.someRequests", { count: requests.length })}
        </BigButton>
      )}
      {cancelled.length > 0 && (
        <Section title={t("app.simpleView.cancelledSection")}>
          {cancelled.map((j) => (
            <CancelledCard key={j.id} job={j} onSeen={() => onSeen(j.id)} />
          ))}
        </Section>
      )}
      <Section title={t("app.simpleHelper.planned")}>
        {current.length === 0 && (
          <p className={cn(cardClass, "p-5 text-xl")}>
            {t(loading ? "app.common.loading" : "app.pages.youDontHaveAnyAppointments")}
          </p>
        )}
        {current.map(({ job, step }) => (
          <HelperJobCard
            key={job.id}
            job={job}
            step={step}
            busy={jobs}
            isYouth={isYouth}
            onMessage={() => go(messagesWith(job.customerId))}
          />
        ))}
      </Section>
      {past.length > 0 && (
        <Section title={t("app.common.done")}>
          <PastJobs past={past} />
        </Section>
      )}
    </div>
  );
}

export function CustomersPage({
  customers,
  loading,
  go,
}: {
  customers: SimpleCustomer[];
  loading: boolean;
  go: Go;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-8">
      <PageTitle title={t("app.common.messages")} text={t("app.simpleHelper.messagesText")} />
      {customers.length === 0 ? (
        <p className={cn(cardClass, "p-5 text-xl")}>
          {t(loading ? "app.common.loading" : "app.simpleHelper.noCustomers")}
        </p>
      ) : (
        <ul className="space-y-4">
          {customers.map((c) => (
            <li key={c.id}>
              <PersonButton
                name={c.name}
                hint={t(c.unread ? "app.simpleHelper.newMessage" : "app.simpleHelper.openPerson")}
                strong={c.unread}
                onClick={() => go({ seite: "nachrichten", person: c.id })}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Alles zu einem Auftraggeber: Nachrichten, Termine, frühere Arbeiten, Hilfe bei Problemen. */
export function CustomerPage({
  id,
  name,
  jobs,
  isYouth,
  conversations,
  toMessages,
  onChanged,
}: {
  id: string;
  name: string;
  /** Alle eigenen Aufträge, auch bei anderen */
  jobs: HelperGig[];
  isYouth: boolean;
  conversations: SimpleConversation[];
  toMessages: boolean;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  useEffect(() => {
    if (toMessages) document.getElementById("nachrichten")?.scrollIntoView();
  }, [toMessages]);
  const { requests, current, past } = helperJobs(jobs.filter((j) => j.customerId === id));
  const running = [...current, ...requests].find((x) => isActiveStatus(x.job.status))?.job;
  return (
    <div className="space-y-12">
      <header className={cn(cardClass, "flex flex-wrap items-center gap-5 p-5 sm:p-7")}>
        <Initials name={name} className="size-16 text-2xl sm:size-24 sm:text-4xl" />
        <h1 className="min-w-[min(100%,16rem)] flex-1 break-words font-brand text-4xl leading-tight">
          {name}
        </h1>
      </header>
      {requests.length + current.length > 0 && (
        <Section title={t("app.common.appointments")} icon={<CalendarDays />}>
          {requests.map(({ job, step }) => (
            <RequestCard key={job.id} job={job} late={step === "late"} busy={jobs} isYouth={isYouth} />
          ))}
          {current.map(({ job, step }) => (
            <HelperJobCard key={job.id} job={job} step={step} busy={jobs} isYouth={isYouth} />
          ))}
        </Section>
      )}
      <SimpleChat helperId={id} helperName={name} conversations={conversations} />
      {past.length > 0 && (
        <Section title={t("app.helperPage.thisHasAlreadyWorkedOut")} icon={<History />}>
          <PastJobs past={past} />
        </Section>
      )}
      <Section title={t("app.helperPage.isSomethingWrong")} icon={<ShieldAlert />}>
        <p className="text-xl leading-relaxed">
          {t("app.helperPage.inDangerCall")} <strong>112</strong>{" "}
          {t("app.helperPage.immediatelyIfBehavedBadlyYou", { name })}
        </p>
        <div className={bigSafetyButtons}>
          <SafetyActions userId={id} userName={name} gigId={running?.id} size="default" onChanged={onChanged} />
          {running && <SafetyAbortButton gigId={running.id} onDone={onChanged} />}
        </div>
      </Section>
    </div>
  );
}
