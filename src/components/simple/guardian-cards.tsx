import { useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { ActivityInfoBanner } from "@/components/hedge-info-banner";
import { SafetyActions } from "@/components/safety-actions";
import { goToFirstMissing, Missing, Tick } from "@/components/simple/form-parts";
import { bigSafetyButtons } from "@/components/simple/helper-pages";
import {
  AskFirst,
  BigButton,
  CalendarSheet,
  cardClass,
  useNotice,
} from "@/components/simple/simple-parts";
import { ACTIVITY_BANNERS } from "@/lib/consent-texts";
import { GUARDIAN_OVERVIEW_KEY } from "@/hooks/use-guardian-overview";
import { decisionError } from "@/lib/guardian-errors";
import { decideJobAsGuardian, decideOfferAsGuardianFn } from "@/lib/guardian.functions";
import { requiresParentAcknowledgement } from "@/lib/hedge-rules";
import { canWithdraw, type ChildJob, type Decision } from "@/lib/simple-guardian";
import { whenInWords } from "@/lib/simple-view";
import { cn, formatEuros } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

export function useGuardianRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: GUARDIAN_OVERVIEW_KEY });
}

type Answer = "approve" | "decline" | "revoke";

const DONE: Record<Decision["type"], Record<Answer, string>> = {
  job: {
    approve: "app.parents.jobApproved",
    decline: "app.parents.notApproved2",
    revoke: "app.parents.approvalWithdrawn",
  },
  offer: {
    approve: "app.simpleParent.offerApproved",
    decline: "app.parents.notApproved2",
    revoke: "app.parents.approvalWithdrawn",
  },
};

/** Zustimmen, ablehnen oder eine Freigabe zurückziehen. Dauerfreigaben gibt es nur in der normalen Ansicht. */
export function useDecide(
  what: { type: Decision["type"]; id: string; serviceType: string },
  onDone?: () => void,
) {
  const { t } = useI18n();
  const notify = useNotice();
  const refresh = useGuardianRefresh();
  const jobFn = useServerFn(decideJobAsGuardian);
  const offerFn = useServerFn(decideOfferAsGuardianFn);
  return useMutation({
    mutationFn: async (decision: Answer) => {
      const rest = {
        decision,
        // Bei Arbeiten mit höherem Risiko stehen die Bedingungen über dem Häkchen. Es gilt ausdrücklich auch für sie.
        activityChecked: decision === "approve" && requiresParentAcknowledgement(what.serviceType),
        remember: undefined,
        askSchoolTime: true,
      };
      if (what.type === "job") await jobFn({ data: { requestId: what.id, ...rest } });
      else await offerFn({ data: { approvalId: what.id, ...rest } });
    },
    onSuccess: (_r, decision) => {
      onDone?.();
      notify({ tone: "good", text: t(DONE[what.type][decision]) });
    },
    onError: (e) => notify({ tone: "bad", text: decisionError(e, t) }),
    onSettled: () => refresh(),
  });
}

function Facts({ rows }: { rows: [label: string, value: string | null | undefined][] }) {
  return (
    <dl className="divide-y divide-border text-xl">
      {rows.map(([label, value]) =>
        value ? (
          <div key={label} className="py-3">
            <dt className="text-lg text-muted-foreground">{label}</dt>
            <dd className="whitespace-pre-line font-semibold [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ) : null,
      )}
    </dl>
  );
}

const heading = "font-brand text-3xl leading-tight [overflow-wrap:anywhere]";

/** Eine Anfrage zum Entscheiden: alle Angaben, Risiken, Pflicht-Häkchen und zwei Knöpfe. */
export function DecisionCard({
  decision,
  report,
  onDecided,
}: {
  decision: Decision;
  /** Über den Link „Melden“ aus der E-Mail gekommen */
  report: boolean;
  onDecided: () => void;
}) {
  const { t, tm, intl } = useI18n();
  const { child, item } = decision;
  const name = child.childName;
  const [checked, setChecked] = useState(false);
  const [tried, setTried] = useState(false);
  const [declining, setDeclining] = useState(false);
  const job = decision.type === "job" ? decision.item.job : null;
  const offer = decision.type === "offer" ? decision.item : null;
  const serviceType = job?.serviceType ?? offer?.serviceType ?? "";
  const risky = requiresParentAcknowledgement(serviceType);
  const decide = useDecide({ type: decision.type, id: decision.id, serviceType }, onDecided);
  const person = (customer: string, verified: boolean) =>
    `${customer}, ${t(verified ? "app.parents.identityChecked" : "app.parents.notVerified")}`;

  const question = (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (decide.isPending) return;
        setTried(true);
        if (checked) decide.mutate("approve");
        else goToFirstMissing(e.currentTarget);
      }}
    >
      <Missing>{tried && !checked ? t("app.simpleView.idTickMissing") : null}</Missing>
      <Tick checked={checked} disabled={decide.isPending} onChange={setChecked}>
        {t(job ? "app.simpleParent.tickJob" : "app.simpleParent.tickOffer", { name })}
        {risky && ` ${t("app.simpleParent.tickRisk")}`}
      </Tick>
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
        <BigButton type="submit" disabled={decide.isPending}>
          <Check aria-hidden className="size-6" />
          {decide.isPending
            ? t("app.simpleParts.pleaseWait")
            : // So nennt der Hinweis zu den Risiken den Knopf.
              risky
              ? ACTIVITY_BANNERS.heckenschnitt.allowButton
              : t("app.simpleParent.yes")}
        </BigButton>
        <BigButton look="danger" disabled={decide.isPending} onClick={() => setDeclining(true)}>
          <X aria-hidden className="size-6" />
          {t("app.simpleParent.no")}
        </BigButton>
      </div>
    </form>
  );

  return (
    <article className={cn(cardClass, "space-y-6 p-5 sm:p-7")}>
      <h2 className={heading}>
        {t(
          job
            ? "app.simpleParent.jobTitle"
            : offer?.kind === "bid"
              ? "app.simpleParent.bidTitle"
              : "app.simpleParent.listingTitle",
          { name, customer: job?.customerName ?? offer?.customerName ?? "" },
        )}
      </h2>
      {report && (
        <p className="rounded-2xl bg-primary/15 p-4 text-xl">{t("app.parents.toReportSomethingUseReport")}</p>
      )}
      {job ? (
        <Facts
          rows={[
            [t("app.parents.typeOfWork"), tm(job.activity)],
            [t("app.common.description"), job.description],
            [t("app.parents.date"), tm(job.dateLabel)],
            [t("app.common.time"), `${tm(job.startLabel)} – ${tm(job.endLabel)} (${tm(job.durationLabel)})`],
            [t("app.parents.location"), tm(job.location)],
            [t("app.parents.customer2"), person(job.customerName, !!job.customerVerified)],
            [
              t("app.parents.payment"),
              job.priceCents > 0 ? formatEuros(job.priceCents, intl) : t("app.parents.notSpecified"),
            ],
            [t("app.parents.identifiableRisks"), job.risks],
          ]}
        />
      ) : (
        offer && (
          <Facts
            rows={[
              [t("app.parents.typeOfWork"), tm(offer.activity)],
              [t("app.simpleParent.title"), tm(offer.title)],
              [t("app.common.description"), offer.description],
              [t("app.common.price2"), tm(offer.priceLabel)],
              [t("app.parents.location"), tm(offer.location)],
              [t("app.common.appointment"), tm(offer.when)],
              [
                t("app.parents.customer2"),
                offer.customerName && person(offer.customerName, !!offer.customerVerified),
              ],
              [t("app.parents.messageFromYourChild"), offer.message],
              [
                t("app.common.photos"),
                offer.photoCount > 0 ? t("app.parents.photosInListing", { count: offer.photoCount }) : null,
              ],
            ]}
          />
        )
      )}
      {item.schoolQuestion && (
        <p className="rounded-2xl border border-warning-line bg-warning-soft p-5 text-xl font-semibold">
          {tm(item.schoolQuestion)}
        </p>
      )}
      {risky && (
        <div className="[&_*]:text-xl [&_li]:leading-relaxed">
          <ActivityInfoBanner serviceType={serviceType} />
        </div>
      )}
      {question}
      {job && (
        <>
          <p className="text-lg text-muted-foreground">
            {tm(
              "Keine Reaktion gilt nicht als Zustimmung. Ändern sich Ort, Zeit, Tätigkeit, Auftraggeber oder andere wesentliche Bedingungen, ist eine neue Zustimmung nötig. Ihr Kind kann den Auftrag jederzeit abbrechen. Bei akuter Gefahr: Notruf 112.",
            )}
          </p>
          <CustomerSafety child={decision.child} job={job} />
        </>
      )}
      <AskFirst
        open={declining}
        title={t("app.simpleParent.declineAsk")}
        text={t("app.simpleParent.declineText", { name })}
        yes={t("app.jobCards.yesDecline")}
        danger
        pending={decide.isPending}
        onYes={() => decide.mutate("decline")}
        onClose={() => setDeclining(false)}
      />
    </article>
  );
}

/** Den Auftraggeber im Namen des Kindes melden oder blockieren */
function CustomerSafety({ child, job }: { child: ChildJob["child"]; job: ChildJob["item"]["job"] }) {
  const { t } = useI18n();
  const refresh = useGuardianRefresh();
  return (
    <div className="space-y-4 border-t border-border pt-5">
      <p className="text-xl">{t("app.simpleParent.trouble", { name: job.customerName })}</p>
      <div className={bigSafetyButtons}>
        <SafetyActions
          userId={job.customerId}
          userName={job.customerName}
          gigId={job.gigId}
          onBehalfOfChildId={child.childId}
          blockedOverride={child.blockedUserIds.includes(job.customerId)}
          size="default"
          onChanged={() => void refresh()}
        />
      </div>
    </div>
  );
}

/** Eine Freigabe zurückziehen, immer mit Nachfrage */
export function WithdrawButton({
  what,
  text,
  children,
}: {
  what: Parameters<typeof useDecide>[0];
  text: string;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const decide = useDecide(what);
  return (
    <>
      <BigButton look="danger" onClick={() => setAsking(true)}>
        <X aria-hidden className="size-6" />
        {children ?? t("app.parents.withdrawApproval")}
      </BigButton>
      <AskFirst
        open={asking}
        title={t("app.simpleParent.withdrawAsk")}
        text={text}
        yes={t("app.common.yesWithdraw")}
        danger
        pending={decide.isPending}
        onYes={() => decide.mutate("revoke", { onSettled: () => setAsking(false) })}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

/** Ein Termin des Kindes, dem die Eltern zugestimmt haben */
export function ChildJobCard({ child, item }: ChildJob) {
  const { t, tm, intl } = useI18n();
  const { job } = item;
  const name = child.childName;
  const when = job.scheduledAt ? whenInWords(job.scheduledAt, undefined, intl) : tm(job.when);
  return (
    <article className={cn(cardClass, "space-y-6 p-5 sm:p-7")}>
      <div className="flex flex-wrap items-start gap-6">
        <CalendarSheet iso={job.scheduledAt} />
        <div className="min-w-[min(100%,18rem)] flex-1 space-y-4">
          <h3 className={heading}>{t("app.simpleParent.worksAt", { name, customer: job.customerName, when })}</h3>
          {job.gigStatus === "pending_helper" && (
            <p className="text-xl">{t("app.simpleParent.notAcceptedYet", { name })}</p>
          )}
          <Facts
            rows={[
              [t("app.parents.typeOfWork"), tm(job.activity)],
              [t("app.common.duration"), tm(job.durationLabel)],
              [t("app.parents.location"), tm(job.location)],
              [t("app.parents.payment"), job.priceCents > 0 ? formatEuros(job.priceCents, intl) : null],
            ]}
          />
        </div>
      </div>
      {canWithdraw(item) && (
        <WithdrawButton
          what={{ type: "job", id: item.requestId, serviceType: job.serviceType }}
          text={t("app.simpleParent.withdrawText", { name, customer: job.customerName })}
        />
      )}
      <CustomerSafety child={child} job={job} />
    </article>
  );
}
