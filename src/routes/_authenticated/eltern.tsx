import { createFileRoute, Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Clock, Loader2, PauseCircle, PlayCircle, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { SiteNav } from "@/components/site-nav";
import { QueryErrorCard } from "@/components/query-error-card";
import { SafetyActions } from "@/components/safety-actions";
import { YouthProtectionRules } from "@/components/youth-protection-rules";
import { ActivityInfoBanner } from "@/components/hedge-info-banner";
import { RememberChoice, SchoolTimeChoice, type RememberValue } from "@/components/remember-choice";
import { TourStartButton } from "@/components/tour/app-tour";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { IdentityDocumentForm } from "@/components/identity-document-form";
import { Checkbox } from "@/components/ui/checkbox";
import { ACTIVITY_BANNERS, GUARDIAN_CONSENT_TEXT } from "@/lib/consent-texts";
import { requiresParentAcknowledgement } from "@/lib/hedge-rules";
import {
  confirmGuardianConsentFn,
  decideJobAsGuardian,
  endGuardianLinkFn,
  revokeStandingApprovalFn,
  setChildPausedFn,
  setStandingApprovalFn,
} from "@/lib/guardian.functions";
import { VERIFICATION_STATUS_LABEL } from "@/lib/verification-status";
import { useAuth } from "@/lib/auth";
import { GUARDIAN_OVERVIEW_KEY, useGuardianOverview } from "@/hooks/use-guardian-overview";
import { useSimpleRole } from "@/hooks/use-simple-role";
import { decisionError } from "@/lib/guardian-errors";
import { guardianReturnPath } from "@/lib/guardian-return-path";
import { decideOfferAsGuardianFn } from "@/lib/guardian.functions";
import type { GuardianApprovalItem, GuardianChildOverview } from "@/lib/server/guardian.server";
import type { GuardianOfferItem } from "@/lib/server/youth-offers.server";
import { AddressCard } from "@/components/address-choice";
import { LoginMethodCard } from "@/components/auth/login-method-card";
import { useI18n } from "@/lib/i18n";

/**
 * Eltern-Konto: Überblick über Konto und Aufträge des Kindes, Freigaben und Sicherheitsfunktionen
 * (Pausieren, Melden, Blockieren). Pflicht für jugendliche Helfer (13-17).
 */
export const Route = createFileRoute("/_authenticated/eltern")({
  // Links aus der Eltern-Mail: /eltern?request=<id>&aktion=freigeben|ablehnen|melden
  // Entschieden wird erst per Klick hier im Konto - der Link allein ändert nichts.
  validateSearch: (search: Record<string, unknown>): { request?: string; aktion?: string; angebot?: string } => ({
    angebot:
      typeof search.angebot === "string" && /^[0-9a-f-]{36}$/i.test(search.angebot) ? search.angebot : undefined,
    request:
      typeof search.request === "string" && /^[0-9a-f-]{36}$/i.test(search.request) ? search.request : undefined,
    aktion:
      search.aktion === "freigeben" || search.aktion === "ablehnen" || search.aktion === "melden"
        ? search.aktion
        : undefined,
  }),
  head: () => ({ meta: [{ title: "Eltern-Konto · GreenMatch" }] }),
  component: GuardianPage,
});

function GuardianPage() {
  const { t, tm } = useI18n();
  useEffect(() => {
    document.title = t("app.parents.pageTitle");
  }, [t]);
  const query = useGuardianOverview();
  const { role: simpleRole } = useSimpleRole();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      {/* Wer auch Auftraggeber ist, bekäme unter /einfach die Ansicht für Auftraggeber. */}
      {simpleRole === "guardian" && (
        <Link
          to="/einfach"
          className="flex min-h-14 items-center justify-center gap-2 border-b border-border bg-secondary px-4 py-2 text-center font-semibold text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {t("app.simpleView.openSimple")}
        </Link>
      )}
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        <div>
          <h1 className="font-brand text-3xl sm:text-4xl">{t("app.parents.yourChildsSafety")}</h1>
          <p className="mt-2 text-muted-foreground">
            {t("app.parents.hereYouSeeAllJob")}
          </p>
          {query.data && !query.data.isChildAccount && <TourStartButton tour="guardian" className="mt-4" />}
        </div>

        {query.isLoading && <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>}
        {query.isLoadingError && <QueryErrorCard error={query.error} />}

        {query.data && !query.data.isChildAccount && (
          <GuardianVerificationBlock verification={query.data.verification} onChanged={() => query.refetch()} />
        )}

        {query.data && query.data.children.length === 0 && (
          <Card data-tour="guardian-no-child" className="border-border bg-card">
            <CardContent className="space-y-2 py-8 text-center text-sm text-muted-foreground">
              {query.data.isChildAccount ? (
                <p>{t("app.parents.childAccountSignedIn")}</p>
              ) : (
                <>
                  <p>{t("app.parents.noChildIsLinkedTo")}</p>
                  <p>{t("app.parents.toLinkOneOpenYour")}</p>
                </>
              )}
              <SwitchAccount email={user?.email} />
            </CardContent>
          </Card>
        )}

        {query.data?.children.map((child) => (
          <ChildSection key={child.childId} child={child} guardianVerified={query.data.verification.status === "verified"} />
        ))}

        <YouthProtectionRules />
        <p className="text-xs text-muted-foreground">
          {tm("Höchstarbeitszeit und Uhrzeit prüft die Plattform automatisch; den Schulunterricht und die Eignung der Tätigkeit prüfen Sie bei jeder Freigabe. Bei akuter Gefahr: Notruf 112. Beratung für Kinder und Jugendliche: „Nummer gegen Kummer“, 116 111.")}
        </p>
        {query.data && !query.data.isChildAccount && (
          <>
            <AddressCard />
            <LoginMethodCard />
          </>
        )}
      </main>
    </div>
  );
}

/** Zeigt, welches Konto angemeldet ist, und führt nach dem Wechsel zurück zur selben Freigabe. */
function SwitchAccount({ email }: { email: string | undefined }) {
  const { t } = useI18n();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const href = useRouterState({ select: (s) => s.location.href });
  const switchAccount = useMutation({
    mutationFn: async () => {
      const next = guardianReturnPath(href) ?? "/eltern";
      await signOut();
      await navigate({ to: "/auth", search: { next } });
    },
  });
  return (
    <div className="space-y-3 pt-2">
      {email && <p className="break-words">{t("app.parents.signedInAs", { email })}</p>}
      <Button className="h-auto min-h-11 whitespace-normal" disabled={switchAccount.isPending} onClick={() => switchAccount.mutate()}>
        {switchAccount.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
        {t("app.parents.switchAccount")}
      </Button>
    </div>
  );
}

function GuardianVerificationBlock({
  verification,
  onChanged,
}: {
  verification: { status: keyof typeof VERIFICATION_STATUS_LABEL; rejectedReason: string | null; underReview: boolean };
  onChanged: () => void;
}) {
  const { t, tm } = useI18n();
  // Bei einer verlangten erneuten Prüfung bleibt der Status stehen, auch wenn der neue Ausweis schon vorliegt.
  const inReview = verification.status === "in_review" || (verification.status === "reverification_required" && verification.underReview);
  const needsUpload =
    !inReview &&
    (verification.status === "not_started" ||
      verification.status === "rejected" ||
      verification.status === "reverification_required");
  return (
    <Card data-tour="guardian-id" className="border-border bg-card">
      <CardContent className="space-y-4 pt-[var(--card-pad)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">{t("app.parents.verificationOfYourParentAccount")}</p>
          <Badge variant={verification.status === "verified" ? "default" : "outline"}>
            {verification.status === "verified" ? t("app.common.verificationComplete") : tm(VERIFICATION_STATUS_LABEL[inReview ? "in_review" : verification.status])}
          </Badge>
        </div>
        {verification.status === "verified" && (
          <p className="text-xs text-muted-foreground">{t("app.parents.identityAndAgeHaveBeen")}</p>
        )}
        {needsUpload && verification.rejectedReason && (
          <p className="text-sm text-destructive">{t("app.parents.rejected", { rejectedReason: verification.rejectedReason })}</p>
        )}
        {inReview && (
          <p className="text-sm text-muted-foreground">{t("app.parents.wereCheckingYourIdCopy")}</p>
        )}
        {verification.status === "suspended" && (
          <p className="text-sm text-destructive">{t("app.parents.yourAccountIsBlockedPlease")}</p>
        )}
        {needsUpload && (
          <>
            <p className="text-sm text-muted-foreground">
              {t("app.parents.beforeYouCanGiveYour")}
            </p>
            <IdentityDocumentForm allowFace onSubmitted={onChanged} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ConsentBlock({ child, verified, onDone }: { child: GuardianChildOverview; verified: boolean; onDone: () => void }) {
  const { t } = useI18n();
  const confirmFn = useServerFn(confirmGuardianConsentFn);
  const [checked, setChecked] = useState(false);
  const confirm = useMutation({
    mutationFn: () => confirmFn({ data: { childId: child.childId } }),
    onSuccess: () => {
      toast.success(t("app.parents.consentSaved"));
      onDone();
    },
    onError: (e) => toast.error(decisionError(e, t)),
  });
  if (child.consentGiven) return null;
  return (
    <Card className="border-warning-line bg-card">
      <CardContent className="space-y-3 pt-[var(--card-pad)] text-sm">
        <p className="font-semibold">{t("app.parents.consentForToUseGreenmatch", { childName: child.childName })}</p>
        <p className="text-xs leading-relaxed">{GUARDIAN_CONSENT_TEXT}</p>
        {!verified && (
          <p className="text-xs text-warning">
            {t("app.parents.youCanOnlyGiveConsent")}
          </p>
        )}
        <label className="flex items-start gap-3 text-xs">
          <Checkbox
            checked={checked}
            disabled={!verified}
            onCheckedChange={(v) => setChecked(v === true)}
            className="mt-0.5"
          />
          Ich bestätige die Verbindung zu {child.childName} und gebe die Einwilligung ab.
        </label>
        <Button disabled={!verified || !checked || confirm.isPending} onClick={() => confirm.mutate()}>
          {confirm.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
          {t("app.parents.giveConsent")}
        </Button>
      </CardContent>
    </Card>
  );
}

function ChildSection({ child, guardianVerified }: { child: GuardianChildOverview; guardianVerified: boolean }) {
  const { t, tm } = useI18n();
  const queryClient = useQueryClient();
  const pauseFn = useServerFn(setChildPausedFn);
  const refresh = () => queryClient.invalidateQueries({ queryKey: GUARDIAN_OVERVIEW_KEY });

  const pause = useMutation({
    mutationFn: (paused: boolean) => pauseFn({ data: { childId: child.childId, paused } }),
    onSuccess: (_r, paused) => {
      toast.success(paused ? t("app.parents.theAccountHasBeenPaused") : t("app.parents.theAccountIsActiveAgain"));
      refresh();
    },
    onError: () => toast.error(t("app.parents.thatDidntWorkPleaseTry")),
  });

  function togglePause() {
    if (!child.paused) {
      const ok = window.confirm(
        t("app.parents.pauseSAccountYourChild", { childName: child.childName }),
      );
      if (!ok) return;
    }
    pause.mutate(!child.paused);
  }

  const endFn = useServerFn(endGuardianLinkFn);
  const endLink = useMutation({
    mutationFn: () => endFn({ data: { childId: child.childId } }),
    onSuccess: () => {
      toast.success(t("app.parents.theLinkHasBeenEnded"));
      refresh();
    },
    onError: () => toast.error(t("app.parents.thatDidntWorkPleaseTry")),
  });
  function endLinkConfirm() {
    const ok = window.confirm(
      t("app.parents.endTheLinkWithAll", { childName: child.childName, childName2: child.childName }),
    );
    if (ok) endLink.mutate();
  }

  const waiting = child.approvals.filter((a) => a.status === "pending");
  const history = child.approvals.filter((a) => a.status !== "pending");

  return (
    <section className="space-y-4">
      <Card data-tour="guardian-child" className="border-border bg-card">
        <CardContent className="space-y-4 pt-[var(--card-pad)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-brand text-2xl">{child.childName}</h2>
              {child.verifiedAt ? (
                <Badge variant="outline" className="gap-1 border-primary/40 text-primary">
                  <BadgeCheck className="size-3.5" />
                  {t("app.common.verified")}
                </Badge>
              ) : (
                <Badge variant="outline" className="gap-1 border-warning-line text-warning">
                  <Clock className="size-3.5" />
                  {t("app.parents.verificationInProgress")}
                </Badge>
              )}
              {child.paused && (
                <Badge variant="outline" className="gap-1 border-warning-line text-warning">
                  <PauseCircle className="size-3.5" />
                  {t("app.parents.paused")}
                </Badge>
              )}
              {child.suspended && (
                <Badge variant="destructive" className="gap-1">
                  <ShieldAlert className="size-3.5" />
                  {t("app.parents.blockedByTheTeam")}
                </Badge>
              )}
            </div>
            <Button
              variant={child.paused ? "default" : "outline"}
              size="sm"
              className="gap-1.5"
              disabled={pause.isPending}
              onClick={togglePause}
            >
              {pause.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : child.paused ? (
                <PlayCircle className="size-4" />
              ) : (
                <PauseCircle className="size-4" />
              )}
              {child.paused ? t("app.parents.reactivateAccount") : t("app.parents.pauseAccount")}
            </Button>
          </div>
          {child.paused && (
            <p className="text-xs text-muted-foreground">
              {t("app.parents.newJobsArentPossibleRight")}
            </p>
          )}
          {!child.verifiedAt && (
            <p className="text-xs text-muted-foreground">
              {t("app.parents.yourChildIsOnlyActivated")}
            </p>
          )}
        </CardContent>
      </Card>

      <ConsentBlock child={child} verified={guardianVerified} onDone={refresh} />

      <div data-tour="guardian-approvals" className="space-y-3">
        <h3 className="font-brand text-lg">
          {t("app.parents.waitingForYourApproval")}
        </h3>
        {waiting.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("app.parents.noOpenRequestsRightNow")}</p>
        ) : (
          waiting.map((a) => <ApprovalCard key={a.requestId} item={a} child={child} onDone={refresh} />)
        )}
      </div>

      <div data-tour="guardian-offers" className="space-y-3">
        <h3 className="font-brand text-lg">
          {t("app.parents.yourChildsListingsAndBids")}
        </h3>
        <p className="text-xs text-muted-foreground">
          {t("app.parents.listingsThatCreatesAndBids", { childName: child.childName })}
        </p>
        {child.offers.filter((o) => o.status === "pending").length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("app.parents.nothingToReviewRightNow")}</p>
        ) : (
          child.offers
            .filter((o) => o.status === "pending")
            .map((o) => <OfferCard key={o.approvalId} item={o} onDone={refresh} />)
        )}
        {child.offers.filter((o) => o.status !== "pending").length > 0 && (
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-semibold text-muted-foreground">{t("app.parents.decidedSoFar")}</h4>
            {child.offers
              .filter((o) => o.status !== "pending")
              .map((o) => (
                <OfferCard key={o.approvalId} item={o} onDone={refresh} />
              ))}
          </div>
        )}
      </div>
      <StandingApprovals child={child} onDone={refresh} />
      {child.openRequests.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-brand text-lg">
            {t("app.parents.requestsWithMissingDetails")}
          </h3>
          {child.openRequests.map((r) => (
            <Card key={r.gigId} className="border-warning-line bg-card">
              <CardContent className="space-y-1.5 pt-[var(--card-pad)] text-sm">
                <p className="font-medium">
                  {tm(r.job.activity)}: {tm(r.job.title)}
                </p>
                <p className="text-muted-foreground">
                  {t("app.parents.customer", { customerName: r.job.customerName, when: tm(r.job.when) })}
                </p>
                <p className="text-muted-foreground">
                  {r.missing.length > 0
                    ? t("app.parents.asSoonAsHaveBeen", { x: r.missing.map((m) => tm(m)).join(` ${t("app.common.and")} `) })
                    : t("app.parents.wellSendYouTheApproval")}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" className="text-destructive" disabled={endLink.isPending} onClick={endLinkConfirm}>
          {t("app.parents.endLinkWith", { childName: child.childName })}
        </Button>
      </div>

      {history.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-brand text-lg">{t("app.parents.previousJobs")}</h3>
          {history.map((a) => (
            <ApprovalCard key={a.requestId} item={a} child={child} onDone={refresh} />
          ))}
        </div>
      )}
    </section>
  );
}

const STATUS_LABEL: Record<GuardianApprovalItem["status"], string> = {
  pending: "app.parents.waitingForApproval",
  approved: "app.parents.approved",
  declined: "app.parents.notApproved",
  expired: "app.common.expired",
};

function ApprovalCard({
  item,
  child,
  onDone,
}: {
  item: GuardianApprovalItem;
  child: GuardianChildOverview;
  onDone: () => void;
}) {
  const { t, tm, intl } = useI18n();
  const decideFn = useServerFn(decideJobAsGuardian);
  const { request: focusId, aktion } = Route.useSearch();
  const focused = focusId === item.requestId;
  const card = useScrollTo(focused);
  const standingFn = useServerFn(setStandingApprovalFn);
  const [confirmed, setConfirmed] = useState(false);
  const [remember, setRemember] = useState<RememberValue>("none");
  const [askSchoolTime, setAskSchoolTime] = useState(true);
  const [choosingAlways, setChoosingAlways] = useState(false);
  const needsAck = requiresParentAcknowledgement(item.job.serviceType);
  const hasCustomerStanding = child.standing.some((st) => st.scope === "customer" && st.customerId === item.job.customerId);
  const alwaysAllow = useMutation({
    mutationFn: () =>
      standingFn({ data: { childId: child.childId, customerId: item.job.customerId, acknowledgesRisky: needsAck, askSchoolTime } }),
    onSuccess: () => {
      toast.success(t("app.parents.nowSetForAlwaysAllow", { customerName: item.job.customerName }));
      onDone();
    },
    onError: (e) => toast.error(decisionError(e, t)),
  });
  const decide = useMutation({
    // Tätigkeiten mit erhöhtem Risiko: Der Klick auf "Trotzdem erlauben" ist die ausdrückliche Bestätigung der Bedingungen.
    mutationFn: (decision: "approve" | "decline" | "revoke") =>
      decideFn({
        data: {
          requestId: item.requestId,
          decision,
          activityChecked: decision === "approve" && needsAck,
          remember: decision === "approve" ? remember : undefined,
          askSchoolTime,
        },
      }),
    onSuccess: (_r, decision) => {
      toast.success(
        decision === "approve" ? t("app.parents.jobApproved") : decision === "decline" ? t("app.parents.notApproved2") : t("app.parents.approvalWithdrawn"),
      );
      onDone();
    },
    onError: (e) => {
      toast.error(decisionError(e, t));
      onDone();
    },
  });

  const { job } = item;
  const started = job.gigStatus === "in_progress" || job.gigStatus === "completed";

  return (
    <Card
      ref={card}
      id={`request-${item.requestId}`}
      className={`scroll-mt-20 bg-card ${focused ? "border-primary ring-2 ring-primary/40" : "border-border"}`}
    >
      <CardContent className="space-y-4 pt-[var(--card-pad)]">
        {focused && aktion && (
          <p className="rounded-lg bg-primary/10 p-2 text-xs">
            {aktion === "melden"
              ? t("app.parents.toReportSomethingUseReport")
              : t("app.parents.pleaseCheckTheDetailsOnly")}
          </p>
        )}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="font-semibold">{tm(job.title)}</p>
          <Badge variant="outline">{t(STATUS_LABEL[item.status])}</Badge>
        </div>

        <dl className="divide-y divide-border text-sm">
          <Row label={t("app.parents.typeOfWork")} value={tm(job.activity)} />
          {job.description && <Row label={t("app.common.description")} value={job.description} />}
          <Row label={t("app.parents.date")} value={tm(job.dateLabel)} />
          <Row label={t("app.parents.start")} value={tm(job.startLabel)} />
          <Row label={t("app.parents.end")} value={tm(job.endLabel)} />
          <Row label={t("app.common.duration")} value={tm(job.durationLabel)} />
          <Row label={t("app.parents.location")} value={tm(job.location)} />
          <Row
            label={t("app.parents.customer2")}
            value={`${job.customerName}, ${job.customerVerified ? t("app.parents.identityChecked") : t("app.parents.notVerified")}`}
          />
          <Row
            label={t("app.parents.payment")}
            value={
              job.priceCents > 0
                ? (job.priceCents / 100).toLocaleString(intl, { style: "currency", currency: "EUR" })
                : t("app.parents.notSpecified")
            }
          />
          <Row label={t("app.parents.identifiableRisks")} value={job.risks} />
        </dl>
        <p className="text-xs text-muted-foreground">
          {tm("Keine Reaktion gilt nicht als Zustimmung. Ändern sich Ort, Zeit, Tätigkeit, Auftraggeber oder andere wesentliche Bedingungen, ist eine neue Zustimmung nötig. Ihr Kind kann den Auftrag jederzeit abbrechen. Bei akuter Gefahr: Notruf 112.")}
        </p>

        {item.status === "pending" && (
          <div className="space-y-3">
            {item.schoolQuestion && (
              <p className="rounded-lg bg-primary/10 p-3 text-sm font-medium">{tm(item.schoolQuestion)}</p>
            )}
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              Ich habe Ort, Zeit, Auftraggeber und Tätigkeit geprüft und gebe diesen Auftrag für{" "}
              {child.childName} frei.
            </label>
            <RememberChoice
              name={`remember-${item.requestId}`}
              value={remember}
              onChange={setRemember}
              customerName={job.customerName}
              risky={needsAck}
              askSchoolTime={askSchoolTime}
              onAskSchoolTimeChange={setAskSchoolTime}
            />
            {needsAck ? (
              <ActivityInfoBanner serviceType={job.serviceType}>
                <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                  <Button disabled={!confirmed || decide.isPending} onClick={() => decide.mutate("approve")}>
                    {decide.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                    {ACTIVITY_BANNERS.heckenschnitt.allowButton}
                  </Button>
                  <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate("decline")}>
                    {ACTIVITY_BANNERS.heckenschnitt.declineButton}
                  </Button>
                </div>
                {!confirmed && <p className="text-xs text-muted-foreground">{ACTIVITY_BANNERS.heckenschnitt.needsCheckHint}</p>}
              </ActivityInfoBanner>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button disabled={!confirmed || decide.isPending} onClick={() => decide.mutate("approve")}>
                  {decide.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                  {t("app.parents.approveJob")}
                </Button>
                <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate("decline")}>
                  {t("app.parents.dontApprove")}
                </Button>
              </div>
            )}
          </div>
        )}

        {item.status === "approved" && !started && (
          <Button variant="outline" size="sm" disabled={decide.isPending} onClick={() => decide.mutate("revoke")}>
            {t("app.parents.withdrawApproval")}
          </Button>
        )}
        {item.status === "approved" && !hasCustomerStanding && (
          <div className="rounded-lg border border-border p-3 text-sm">
            <p className="font-medium">{tm(`Müssen Sie bei ${job.customerName} jedes Mal neu freigeben?`)}</p>
            <p className="mb-2 text-xs text-muted-foreground">
              {tm(`Sie können ${job.customerName} dauerhaft erlauben, Aufträge für ${child.childName} zu vergeben. Sie werden dann nur noch per E-Mail informiert und können es jederzeit widerrufen.`)}
              {needsAck ? " Gilt auch für Tätigkeiten mit erhöhtem Risiko wie diese, unter denselben Bedingungen." : ""}
            </p>
            {choosingAlways && (
              <div className="mb-3">
                <SchoolTimeChoice name={`always-${item.requestId}-school`} value={askSchoolTime} onChange={setAskSchoolTime} />
              </div>
            )}
            <Button
              size="sm"
              variant={choosingAlways ? "default" : "outline"}
              className="h-auto min-h-9 max-w-full whitespace-normal py-2 text-left"
              disabled={alwaysAllow.isPending}
              onClick={() => (choosingAlways ? alwaysAllow.mutate() : setChoosingAlways(true))}
            >
              {alwaysAllow.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              {choosingAlways ? "Auswahl speichern und immer erlauben" : "Für diesen Auftraggeber immer erlauben"}
            </Button>
          </div>
        )}

        <div className="border-t border-border pt-3">
          <p className="mb-2 text-xs text-muted-foreground">{t("app.common.safetyCustomer")}</p>
          <SafetyActions
            userId={job.customerId}
            userName={job.customerName}
            gigId={job.gigId}
            onBehalfOfChildId={child.childId}
            blockedOverride={child.blockedUserIds.includes(job.customerId)}
            onChanged={onDone}
          />
        </div>
      </CardContent>
    </Card>
  );
}

const OFFER_STATUS_LABEL: Record<GuardianOfferItem["status"], string> = {
  pending: "app.parents.waitingForApproval",
  approved: "app.parents.approved",
  declined: "app.parents.notApproved",
  expired: "app.common.expired",
};

/** Aus einer E-Mail geöffnet: Die gemeinte Karte kann weit unten stehen. */
function useScrollTo(focused: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: "start" });
  }, [focused]);
  return ref;
}

function OfferCard({ item, onDone }: { item: GuardianOfferItem; onDone: () => void }) {
  const { t, tm } = useI18n();
  const decideFn = useServerFn(decideOfferAsGuardianFn);
  const { angebot } = Route.useSearch();
  const focused = angebot === item.approvalId;
  const card = useScrollTo(focused);
  const [confirmed, setConfirmed] = useState(false);
  const [remember, setRemember] = useState<RememberValue>("none");
  const [askSchoolTime, setAskSchoolTime] = useState(true);
  const needsAck = requiresParentAcknowledgement(item.serviceType);
  const decide = useMutation({
    // Tätigkeiten mit erhöhtem Risiko: Der Klick auf "Trotzdem erlauben" ist die ausdrückliche Bestätigung der Bedingungen.
    mutationFn: (decision: "approve" | "decline" | "revoke") =>
      decideFn({
        data: {
          approvalId: item.approvalId,
          decision,
          activityChecked: decision === "approve" && needsAck,
          remember: decision === "approve" && item.kind === "bid" ? remember : undefined,
          askSchoolTime,
        },
      }),
    onSuccess: (_r, decision) => {
      toast.success(
        decision === "approve"
          ? item.kind === "bid"
            ? t("app.parents.bidApprovedAndPlaced")
            : t("app.parents.listingApprovedAndPublished")
          : decision === "decline"
            ? t("app.parents.notApproved2")
            : t("app.parents.approvalWithdrawn"),
      );
      onDone();
    },
    onError: (e) => {
      toast.error(decisionError(e, t));
      onDone();
    },
  });

  return (
    <Card
      ref={card}
      id={`offer-${item.approvalId}`}
      className={`scroll-mt-20 bg-card ${focused ? "border-primary ring-2 ring-primary/40" : "border-border"}`}
    >
      <CardContent className="space-y-4 pt-[var(--card-pad)]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs text-muted-foreground">
              {item.kind === "bid" ? t("app.parents.bidOnAJob") : t("app.parents.ownListing")}
            </p>
            <p className="font-semibold">{tm(item.title)}</p>
          </div>
          <Badge variant="outline">{t(OFFER_STATUS_LABEL[item.status])}</Badge>
        </div>

        <dl className="divide-y divide-border text-sm">
          <Row label={t("app.parents.typeOfWork")} value={tm(item.activity) || "—"} />
          {item.description && <Row label={t("app.common.description")} value={item.description} />}
          <Row label={item.kind === "bid" ? t("app.parents.priceOffered") : t("app.common.price2")} value={tm(item.priceLabel)} />
          {item.location && <Row label={t("app.parents.location")} value={tm(item.location)} />}
          {item.when && <Row label={t("app.common.appointment")} value={tm(item.when)} />}
          {item.customerName && (
            <Row
              label={t("app.parents.customer2")}
              value={`${item.customerName}, ${item.customerVerified ? t("app.parents.identityChecked") : t("app.parents.notVerified")}`}
            />
          )}
          {item.message && <Row label={t("app.parents.messageFromYourChild")} value={item.message} />}
          {item.photoCount > 0 && <Row label={t("app.common.photos")} value={t("app.parents.photosInListing", { count: item.photoCount })} />}
        </dl>

        {item.status === "pending" && (
          <div className="space-y-3">
            {item.schoolQuestion && (
              <p className="rounded-lg bg-primary/10 p-3 text-sm font-medium">{tm(item.schoolQuestion)}</p>
            )}
            <label className="flex items-start gap-3 text-sm">
              <Checkbox checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} className="mt-0.5" />
              <span>
                Ich habe die Angaben gemeinsam mit meinem Kind geprüft und stimme
                {item.kind === "bid" ? " dem Gebot " : " dem Angebot "}zu.
              </span>
            </label>
            {item.kind === "bid" && (
              <RememberChoice
                name={`remember-${item.approvalId}`}
                value={remember}
                onChange={setRemember}
                customerName={item.customerName}
                risky={needsAck}
                askSchoolTime={askSchoolTime}
                onAskSchoolTimeChange={setAskSchoolTime}
              />
            )}
            {needsAck ? (
              <ActivityInfoBanner serviceType={item.serviceType}>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button disabled={!confirmed || decide.isPending} onClick={() => decide.mutate("approve")}>
                    {decide.isPending ? <Loader2 className="size-4 animate-spin" /> : ACTIVITY_BANNERS.heckenschnitt.allowButton}
                  </Button>
                  <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate("decline")}>
                    {ACTIVITY_BANNERS.heckenschnitt.declineButton}
                  </Button>
                </div>
                {!confirmed && <p className="text-xs text-muted-foreground">{ACTIVITY_BANNERS.heckenschnitt.needsCheckHint}</p>}
              </ActivityInfoBanner>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button disabled={!confirmed || decide.isPending} onClick={() => decide.mutate("approve")}>
                  {decide.isPending ? <Loader2 className="size-4 animate-spin" /> : item.kind === "bid" ? t("app.parents.approveBid") : t("app.parents.approveListing")}
                </Button>
                <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate("decline")}>
                  {t("app.parents.dontApprove")}
                </Button>
              </div>
            )}
          </div>
        )}
        {item.autoReason && (
          <p className="rounded-lg bg-primary/10 p-2 text-xs">
            <span className="font-medium">{t("app.parents.approvedAutomatically")}</span> {tm(item.autoReason)}
          </p>
        )}
        {item.status === "approved" && item.kind === "listing" && (
          <Button variant="outline" size="sm" className="h-auto min-h-9 max-w-full whitespace-normal py-2 text-left" disabled={decide.isPending} onClick={() => decide.mutate("revoke")}>
            {t("app.parents.withdrawApprovalListingGoesOffline")}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

/** Dauerfreigaben: bei diesen Aufträgen/Auftraggebern wird nicht mehr nachgefragt. Jederzeit widerrufbar. */
function StandingApprovals({ child, onDone }: { child: GuardianChildOverview; onDone: () => void }) {
  const { t, tm, intl } = useI18n();
  const revokeFn = useServerFn(revokeStandingApprovalFn);
  const setFn = useServerFn(setStandingApprovalFn);
  const revoke = useMutation({
    mutationFn: (id: string) => revokeFn({ data: { id } }),
    onSuccess: () => {
      toast.success(t("app.parents.standingApprovalRevokedYoullBe"));
      onDone();
    },
    onError: (e) => toast.error(decisionError(e, t)),
  });
  const change = useMutation({
    mutationFn: (v: { customerId: string; acknowledgesRisky: boolean; askSchoolTime: boolean }) => setFn({ data: { childId: child.childId, ...v } }),
    onSuccess: onDone,
    onError: (e) => toast.error(decisionError(e, t)),
  });

  return (
    <div className="space-y-3">
      <h3 className="font-brand text-lg">{t("app.parents.standingApprovals")}</h3>
      <p className="text-xs text-muted-foreground">
        {tm("Hier legen Sie fest, wo Sie nicht mehr gefragt werden möchten. Sie bekommen dann nur eine Info-Mail. Uhrzeit- und Dauer-Regeln (08:00–18:00 Uhr, höchstens 2 Stunden) sowie gesperrte Tätigkeiten gelten immer weiter.")}
      </p>
      {child.standing.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {tm("Keine Dauerfreigaben. Sie können sie bei einer Freigabe wählen („Wie soll es weitergehen?“) oder bei einem freigegebenen Auftrag („Für diesen Auftraggeber immer erlauben“).")}
        </p>
      ) : (
        child.standing.map((st) => (
          <Card key={st.id} className="border-border bg-card">
            <CardContent className="flex flex-col gap-3 pt-[var(--card-pad)] text-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="font-medium">
                  {st.scope === "customer"
                    ? t("app.parents.alwaysAllow", { x: st.customerName ?? t("app.parents.customer2") })
                    : t("app.parents.jobDontAskAgain", { x: st.gigTitle ?? t("app.common.job") })}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("app.parents.since", { x: new Date(st.createdAt).toLocaleDateString(intl), x2: st.acknowledgesRisky ? t("app.parents.inclHigherRiskActivitiesE") : "" })}
                </p>
                {st.scope === "customer" && st.customerId && (
                  <>
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={st.acknowledgesRisky}
                        disabled={change.isPending}
                        onChange={(e) =>
                          change.mutate({ customerId: st.customerId!, acknowledgesRisky: e.target.checked, askSchoolTime: st.askSchoolTime })
                        }
                      />
                      Auch Tätigkeiten mit erhöhtem Risiko einschließen (Heckenschnitt, Gartenumgestaltung, Bewässerung)
                    </label>
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={st.askSchoolTime}
                        disabled={change.isPending}
                        onChange={(e) =>
                          change.mutate({ customerId: st.customerId!, acknowledgesRisky: st.acknowledgesRisky, askSchoolTime: e.target.checked })
                        }
                      />
                      Nachfragen, wenn ein Termin in die mögliche Schulzeit fällt (Montag bis Donnerstag nachmittags)
                    </label>
                  </>
                )}
              </div>
              <Button variant="outline" size="sm" disabled={revoke.isPending} onClick={() => revoke.mutate(st.id)}>
                {t("app.parents.revoke")}
              </Button>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
      <dt className="w-40 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
