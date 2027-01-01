import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { CalendarCheck, CircleCheck, Pause, Play, UserRound } from "lucide-react";
import { goToFirstMissing, Missing, Tick } from "@/components/simple/form-parts";
import {
  ChildJobCard,
  DecisionCard,
  useGuardianRefresh,
  WithdrawButton,
} from "@/components/simple/guardian-cards";
import { tileGrid, tourButton } from "@/components/simple/helper-pages";
import { PageTitle, Tile, TodoList } from "@/components/simple/pages";
import {
  AskFirst,
  BigButton,
  cardClass,
  Section,
  useNotice,
} from "@/components/simple/simple-parts";
import { TourStartButton } from "@/components/tour/app-tour";
import { GUARDIAN_CONSENT_TEXT } from "@/lib/consent-texts";
import { decisionError } from "@/lib/guardian-errors";
import { confirmGuardianConsentFn, setChildPausedFn } from "@/lib/guardian.functions";
import type { GuardianChildOverview } from "@/lib/server/guardian.server";
import { allDecisions, childJobs, openDecisions } from "@/lib/simple-guardian";
import { plainTitle, whenInWords, type SimpleTarget, type SimpleTodo } from "@/lib/simple-view";
import { cn, formatEuros } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

type Go = (target: SimpleTarget) => void;

const note = cn(cardClass, "p-5 text-xl sm:p-7");

export function GuardianStartPage({
  todos,
  kids,
  go,
}: {
  todos: SimpleTodo[];
  kids: GuardianChildOverview[];
  go: Go;
}) {
  const { t } = useI18n();
  const next = childJobs(kids).coming[0];
  return (
    <div className="space-y-12">
      <PageTitle title={t("app.pages.whatWouldYouLikeTo")} />
      <div className={tileGrid}>
        <Tile
          icon={<CircleCheck />}
          title={t("app.simpleParent.tileDecide")}
          text={t("app.simpleParent.tileDecideText")}
          onClick={() => go({ seite: "zustimmen" })}
        />
        <Tile
          icon={<CalendarCheck />}
          title={t("app.simpleParent.tileDates")}
          text={t("app.simpleParent.tileDatesText")}
          onClick={() => go({ seite: "termine" })}
        />
        <Tile
          icon={<UserRound />}
          title={t("app.simpleParent.child")}
          text={t("app.simpleParent.tileChildText")}
          onClick={() => go({ seite: "kind" })}
        />
      </div>
      <TourStartButton tour="simpleParent" className={tourButton} />
      <Section title={t("app.pages.thisIsWaitingForYou")}>
        <TodoList todos={todos} loading={false} go={go} />
      </Section>
      {next && (
        <Section title={t("app.simpleParent.nextDate")}>
          <ChildJobCard {...next} />
        </Section>
      )}
    </div>
  );
}

/** Immer nur eine Anfrage auf einmal. Nach der Antwort kommt von selbst die nächste. */
export function DecidePage({
  kids,
  target,
  canDecide,
  go,
  show,
}: {
  kids: GuardianChildOverview[];
  target: SimpleTarget;
  /** Entscheiden darf erst, wer seinen Ausweis gezeigt hat */
  canDecide: boolean;
  go: Go;
  /** Wechselt weiter, ohne die Rückmeldung wegzuräumen */
  show: Go;
}) {
  const { t } = useI18n();
  const open = openDecisions(kids);
  const wanted = open.findIndex((d) => d.id === target.anfrage);
  const at = Math.max(wanted, 0);
  const current = open[at];
  const answered =
    target.anfrage && wanted < 0
      ? allDecisions(kids).find((d) => d.id === target.anfrage)
      : undefined;
  const following = open[(at + 1) % open.length];
  return (
    <div className="space-y-8">
      <PageTitle
        title={t("app.simpleParent.decide")}
        text={
          open.length > 1
            ? t("app.simpleParent.position", { n: at + 1, count: open.length })
            : undefined
        }
      />
      {target.anfrage && wanted < 0 && (
        <p className={note}>
          {t(
            answered?.item.status === "approved"
              ? "app.simpleParent.alreadyApproved"
              : answered?.item.status === "declined"
                ? "app.simpleParent.alreadyDeclined"
                : answered
                  ? "app.simpleParent.alreadyExpired"
                  : "app.simpleParent.requestGone",
          )}
        </p>
      )}
      {!current ? (
        <p className={note}>{t("app.simpleParent.nothingOpen")}</p>
      ) : (
        <>
          {!canDecide && (
            <p className="rounded-3xl border border-warning-line bg-warning-soft p-5 text-xl font-semibold">
              {t("app.parents.beforeYouCanGiveYour")}
            </p>
          )}
          {open.length > 1 && (
            <BigButton look="plain" onClick={() => go({ seite: "zustimmen", anfrage: following.id })}>
              {t("app.simpleParent.nextRequest")}
            </BigButton>
          )}
          <DecisionCard
            key={current.id}
            decision={current}
            report={!!target.melden && current.id === target.anfrage}
            onDecided={() =>
              show(
                open.length > 1
                  ? { seite: "zustimmen", anfrage: following.id }
                  : { seite: "zustimmen" },
              )
            }
          />
        </>
      )}
    </div>
  );
}

const PAST_STATE: Record<string, string> = {
  completed: "app.common.done",
  cancelled: "app.simpleView.cancelledSection",
};

export function ChildDatesPage({ kids }: { kids: GuardianChildOverview[] }) {
  const { t, tm, intl } = useI18n();
  const [count, setCount] = useState(8);
  const { coming, past } = childJobs(kids);
  return (
    <div className="space-y-12">
      <PageTitle title={t("app.common.appointments")} text={t("app.simpleParent.datesText")} />
      <Section title={t("app.simpleParent.coming")}>
        {coming.length === 0 && <p className={note}>{t("app.simpleParent.noDates")}</p>}
        {coming.map((x) => (
          <ChildJobCard key={x.item.requestId} {...x} />
        ))}
      </Section>
      {past.length > 0 && (
        <Section title={t("app.simpleParent.past")}>
          <ul className={cn(cardClass, "divide-y divide-border px-5 sm:px-7")}>
            {past.slice(0, count).map(({ child, item: { requestId, job } }) => (
              <li key={requestId} className="space-y-1 py-5 text-xl [overflow-wrap:anywhere]">
                <p>
                  <strong>{tm(plainTitle(job.title))}</strong>
                  {job.scheduledAt && ` ${whenInWords(job.scheduledAt, undefined, intl)}`}
                </p>
                <p className="text-lg text-muted-foreground">
                  {[
                    child.childName,
                    job.customerName,
                    job.priceCents > 0 ? formatEuros(job.priceCents, intl) : "",
                    PAST_STATE[job.gigStatus] ? t(PAST_STATE[job.gigStatus]) : "",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              </li>
            ))}
          </ul>
          {past.length > count && (
            <BigButton look="plain" onClick={() => setCount(count + 10)}>
              {t("app.simpleHelper.showMore")}
            </BigButton>
          )}
        </Section>
      )}
    </div>
  );
}

export function ChildPage({
  kids,
  verified,
}: {
  kids: GuardianChildOverview[];
  /** Der eigene Ausweis ist geprüft */
  verified: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-12">
      <PageTitle title={t("app.simpleParent.child")} />
      {kids.map((child) => (
        <ChildSection key={child.childId} child={child} verified={verified} />
      ))}
      <p className="text-lg text-muted-foreground">{t("app.simpleParent.onlyNormal")}</p>
    </div>
  );
}

function ChildSection({ child, verified }: { child: GuardianChildOverview; verified: boolean }) {
  const { t, tm } = useI18n();
  const notify = useNotice();
  const refresh = useGuardianRefresh();
  const pauseFn = useServerFn(setChildPausedFn);
  const [asking, setAsking] = useState(false);
  const name = child.childName;
  const pause = useMutation({
    mutationFn: (paused: boolean) => pauseFn({ data: { childId: child.childId, paused } }),
    onSuccess: (_r, paused) =>
      notify({
        tone: "good",
        text: t(paused ? "app.parents.theAccountHasBeenPaused" : "app.parents.theAccountIsActiveAgain"),
      }),
    onError: (e) => notify({ tone: "bad", text: decisionError(e, t) }),
    onSettled: () => {
      setAsking(false);
      void refresh();
    },
  });
  const listings = child.offers.filter((o) => o.kind === "listing" && o.status === "approved");
  return (
    <Section title={name} icon={<UserRound />}>
      {!child.consentGiven && <Consent child={child} verified={verified} />}
      <div className={cn(note, "space-y-5")}>
        <p>
          {t(
            child.suspended
              ? "app.simpleParent.stateSuspended"
              : child.paused
                ? "app.parents.newJobsArentPossibleRight"
                : child.verifiedAt
                  ? "app.simpleParent.stateActive"
                  : "app.parents.yourChildIsOnlyActivated",
            { name },
          )}
        </p>
        {child.paused ? (
          <BigButton disabled={pause.isPending} onClick={() => pause.mutate(false)}>
            <Play aria-hidden className="size-6" />
            {t("app.parents.reactivateAccount")}
          </BigButton>
        ) : (
          <BigButton look="plain" disabled={pause.isPending} onClick={() => setAsking(true)}>
            <Pause aria-hidden className="size-6" />
            {t("app.parents.pauseAccount")}
          </BigButton>
        )}
      </div>
      {child.openRequests.length > 0 && (
        <div className={cn(note, "space-y-4")}>
          <h3 className="text-2xl font-semibold">{t("app.parents.requestsWithMissingDetails")}</h3>
          {child.openRequests.map((r) => (
            <p key={r.gigId}>
              <strong>{tm(r.job.activity)}</strong>, {r.job.customerName}.{" "}
              {r.missing.length > 0
                ? t("app.parents.asSoonAsHaveBeen", {
                    x: r.missing.map((m) => tm(m)).join(` ${t("app.common.and")} `),
                  })
                : t("app.parents.wellSendYouTheApproval")}
            </p>
          ))}
        </div>
      )}
      {listings.length > 0 && (
        <div className={cn(note, "space-y-6")}>
          <h3 className="text-2xl font-semibold">{t("app.simpleParent.listings", { name })}</h3>
          {listings.map((o) => (
            <div key={o.approvalId} className="space-y-4">
              <p className="[overflow-wrap:anywhere]">
                <strong>{tm(o.title)}</strong>, {tm(o.priceLabel)}
              </p>
              <WithdrawButton
                what={{ type: "offer", id: o.approvalId, serviceType: o.serviceType }}
                text={t("app.simpleParent.withdrawListingText")}
              />
            </div>
          ))}
        </div>
      )}
      <AskFirst
        open={asking}
        title={t("app.simpleParent.pauseAsk", { name })}
        text={t("app.simpleParent.pauseText", { name })}
        yes={t("app.simpleParent.pauseYes")}
        danger
        pending={pause.isPending}
        onYes={() => pause.mutate(true)}
        onClose={() => setAsking(false)}
      />
    </Section>
  );
}

/** Einwilligung, dass das Kind GreenMatch benutzen darf. Der Wortlaut ist festgelegt. */
function Consent({ child, verified }: { child: GuardianChildOverview; verified: boolean }) {
  const { t } = useI18n();
  const notify = useNotice();
  const refresh = useGuardianRefresh();
  const confirmFn = useServerFn(confirmGuardianConsentFn);
  const [checked, setChecked] = useState(false);
  const [tried, setTried] = useState(false);
  const confirm = useMutation({
    mutationFn: () => confirmFn({ data: { childId: child.childId } }),
    onSuccess: () => notify({ tone: "good", text: t("app.parents.consentSaved") }),
    onError: (e) => notify({ tone: "bad", text: decisionError(e, t) }),
    onSettled: () => void refresh(),
  });
  return (
    <form
      noValidate
      className={cn(note, "space-y-5 border-warning-line")}
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm.isPending) return;
        setTried(true);
        if (checked) confirm.mutate();
        else goToFirstMissing(e.currentTarget);
      }}
    >
      <h3 className="text-2xl font-semibold [overflow-wrap:anywhere]">
        {t("app.parents.consentForToUseGreenmatch", { childName: child.childName })}
      </h3>
      <p lang="de" className="text-lg leading-relaxed">{GUARDIAN_CONSENT_TEXT}</p>
      {!verified ? (
        <p className="font-semibold text-warning">{t("app.parents.youCanOnlyGiveConsent")}</p>
      ) : (
        <>
          <Missing>{tried && !checked ? t("app.simpleView.idTickMissing") : null}</Missing>
          <Tick checked={checked} disabled={confirm.isPending} onChange={setChecked}>
            {t("app.simpleParent.consentTick", { name: child.childName })}
          </Tick>
          <BigButton type="submit" disabled={confirm.isPending}>
            {t(confirm.isPending ? "app.common.saving" : "app.parents.giveConsent")}
          </BigButton>
        </>
      )}
    </form>
  );
}
