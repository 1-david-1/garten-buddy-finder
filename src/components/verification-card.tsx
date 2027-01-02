import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CheckCircle2, Clock, IdCard, Loader2, MailCheck, ShieldAlert, Users } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { YouthDocumentsForm } from "@/components/youth-documents-form";
import { GuardianInviteStep } from "@/components/guardian-invite-step";
import { IdentityDocumentForm } from "@/components/identity-document-form";
import { YouthProtectionRules } from "@/components/youth-protection-rules";
import { ConsentAcknowledgement } from "@/components/consent-acknowledgement";
import { VERIFICATION_STATUS_LABEL } from "@/lib/verification-status";
import { changeGuardianEmailFn } from "@/lib/guardian.functions";
import {
  getMyVerification,
  type MyVerification,
  type RequestState,
} from "@/lib/verification.functions";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const QUERY_KEY = ["my-verification"] as const;

export function useVerification({ enabled = true }: { enabled?: boolean } = {}) {
  const fn = useServerFn(getMyVerification);
  return useQuery({ queryKey: QUERY_KEY, queryFn: () => fn(), enabled });
}

function formatDate(iso: string | null | undefined, intl: string) {
  return iso ? new Date(iso).toLocaleDateString(intl) : "";
}

function StatusRow({
  icon,
  title,
  detail,
  tone,
}: {
  icon: React.ReactNode;
  title: string;
  detail?: string;
  tone: "ok" | "wait" | "todo";
}) {
  const color =
    tone === "ok" ? "text-primary" : tone === "wait" ? "text-warning" : "text-muted-foreground";
  return (
    <div className="flex items-start gap-3 text-sm">
      <span className={`mt-0.5 ${color}`}>{icon}</span>
      <div className="min-w-0">
        <p className="font-medium">{title}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </div>
    </div>
  );
}

function youthRow(
  g: NonNullable<MyVerification["guardian"]>,
  { t, tm, intl }: Pick<ReturnType<typeof useI18n>, "t" | "tm" | "intl">,
): {
  tone: "ok" | "wait" | "todo";
  detail: string;
} {
  const map: Record<RequestState, { tone: "ok" | "wait" | "todo"; detail: string }> = {
    none: { tone: "todo", detail: t("app.verificationCard.noDocumentsSubmittedYet") },
    pending: {
      tone: "wait",
      detail: t("app.verificationCard.submittedOurTeamIsChecking", { x: g.sentAt ? t("app.verificationCard.on", { sentAt: formatDate(g.sentAt, intl) }) : "" }),
    },
    approved: { tone: "ok", detail: t("app.verificationCard.documentsChecked") },
    declined: {
      tone: "todo",
      detail: g.reason ? t("app.verificationCard.notConfirmed", { reason: tm(g.reason) }) : t("app.verificationCard.notConfirmedPleaseSubmitThe"),
    },
    expired: { tone: "todo", detail: t("app.verificationCard.pleaseSubmitTheDocumentsAgain") },
  };
  return map[g.state];
}

/** Vollständige Karte für die Profilseite. */
export function VerificationCard() {
  const { t, tm, intl } = useI18n();
  const queryClient = useQueryClient();
  const { data, isLoading, isLoadingError: isError } = useVerification();
  const changeEmailFn = useServerFn(changeGuardianEmailFn);
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  const [showIdForm, setShowIdForm] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [guardianEmail, setGuardianEmail] = useState("");

  const changeEmail = useMutation({
    mutationFn: (email: string) => changeEmailFn({ data: { email } }),
    onSuccess: (res) => {
      setEditingEmail(false);
      if (res.emailSent === false) toast.warning(t("app.verificationCard.addressSavedMailFailed"));
      else toast.success(t("app.verificationCard.parentEmailSavedOpenApproval"));
      refresh();
    },
    onError: () => toast.error(t("app.verificationCard.theAddressCouldntBeSaved")),
  });
  const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(guardianEmail.trim());

  return (
    <Card id="verification" data-tour="verification" className="scroll-mt-20 border-border bg-card">
      <CardContent className="space-y-4 pt-[var(--card-pad)]">
        <h2 className="flex items-center gap-2 font-semibold">
          <IdCard aria-hidden className="size-4" />
          {t("app.verificationCard.verification")}
        </h2>

        {isLoading && <p className="text-sm text-muted-foreground">{t("app.common.loading2")}</p>}
        {isError && (
          <p className="text-sm text-muted-foreground">{t("app.verificationCard.theStatusCouldntBeLoaded")}</p>
        )}

        {data && (
          <>
            {data.verifiedAt && data.status !== "reverification_required" ? (
              <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/10 p-3">
                <BadgeCheck className="mt-0.5 size-5 text-primary" />
                <div>
                  <p className="text-sm font-semibold text-primary">{t("app.common.verificationComplete")}</p>
                  <p className="text-xs text-muted-foreground">
                    {data.method === "guardian_consent"
                      ? t("app.verificationCard.identityAndAgeCheckedConsent")
                      : t("app.verificationCard.identityAndAgeChecked")}
                    {" "}
                    {t("app.verificationCard.onDate", { date: formatDate(data.verifiedAt, intl) })}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                {data.kind === "youth"
                  ? t("app.verificationCard.twoSteps1AParent")
                  : t("app.verificationCard.afterASuccessfulCheckThe")}
              </p>
            )}

            <p className="text-xs">
              <span className="text-muted-foreground">{t("app.verificationCard.status")}{" "}</span>
              <strong>{tm(VERIFICATION_STATUS_LABEL[data.status])}</strong>
            </p>

            <div className="space-y-3">
              {data.emailConfirmed !== null && (
                <StatusRow
                  icon={<MailCheck className="size-4" />}
                  title={t("app.verificationCard.email")}
                  detail={data.emailConfirmed ? t("app.common.confirmed") : t("app.verificationCard.notConfirmedYet")}
                  tone={data.emailConfirmed ? "ok" : "todo"}
                />
              )}

              {data.guardianAccount && (
                <StatusRow
                  icon={
                    data.guardianAccount.state === "active" ? (
                      <CheckCircle2 className="size-4" />
                    ) : data.guardianAccount.state === "invited" ? (
                      <Clock className="size-4" />
                    ) : (
                      <Users className="size-4" />
                    )
                  }
                  title={t("app.verificationCard.parentAccount")}
                  detail={
                    data.guardianAccount.state === "active"
                      ? data.guardianAccount.paused
                        ? t("app.verificationCard.linkedPausedByYourParents")
                        : data.guardianAccount.parentConfirmation === "complete"
                          ? t("app.verificationCard.linkedVerifiedConsentGiven")
                          : t("app.verificationCard.parentalConfirmationPendingYourParents")
                      : data.guardianAccount.state === "invited"
                        ? t("app.verificationCard.invitedYourParentsHaventSet")
                        : t("app.verificationCard.notSetUpYetRequired")
                  }
                  tone={
                    data.guardianAccount.state === "active" && data.guardianAccount.parentConfirmation === "complete"
                      ? "ok"
                      : data.guardianAccount.state === "active"
                        ? "wait"
                      : data.guardianAccount.state === "invited"
                        ? "wait"
                        : "todo"
                  }
                />
              )}

              {data.guardian && (
                <StatusRow
                  icon={
                    data.guardian.state === "approved" ? (
                      <CheckCircle2 className="size-4" />
                    ) : data.guardian.state === "pending" ? (
                      <Clock className="size-4" />
                    ) : (
                      <ShieldAlert className="size-4" />
                    )
                  }
                  title={t("app.verificationCard.consentId")}
                  detail={youthRow(data.guardian, { t, tm, intl }).detail}
                  tone={youthRow(data.guardian, { t, tm, intl }).tone}
                />
              )}

              {data.identity && (
                <StatusRow
                  icon={
                    data.verifiedAt ? (
                      <CheckCircle2 className="size-4" />
                    ) : data.identity.state === "pending" ? (
                      <Clock className="size-4" />
                    ) : (
                      <ShieldAlert className="size-4" />
                    )
                  }
                  title={data.kind === "pro" ? t("app.verificationCard.businessProfileChecked") : t("app.verificationCard.profileChecked")}
                  detail={
                    data.verifiedAt
                      ? t("app.verificationCard.checkedByTheGreenmatchTeam")
                      : data.identity.state === "pending"
                        ? t("app.verificationCard.requestFromIsBeingChecked", { sentAt: formatDate(data.identity.sentAt, intl) })
                        : data.kind === "pro"
                          ? t("app.verificationCard.haveYourTradeRegistrationAnd")
                          : t("app.verificationCard.notRequestedYet")
                  }
                  tone={data.verifiedAt ? "ok" : data.identity.state === "pending" ? "wait" : "todo"}
                />
              )}
            </div>

            {/* Jugendliche, Schritt 1: Eltern-Konto (Pflicht) */}
            {data.guardianAccount && data.guardianAccount.state !== "active" && (
              <GuardianInviteStep account={data.guardianAccount} onChanged={refresh} />
            )}

            {/* Die Hauptsache zuerst: Der Knopf stand früher unter den langen Sicherheitsinformationen. */}
            {data.identity && (data.status === "reverification_required" || !data.verifiedAt) && data.identity.state !== "pending" && (
              <>
                {showIdForm ? (
                  <div className="space-y-3">
                    <IdentityDocumentForm
                      allowFace={data.kind === "customer"}
                      onSubmitted={() => {
                        setShowIdForm(false);
                        refresh();
                      }}
                    />
                    <Button variant="ghost" size="sm" onClick={() => setShowIdForm(false)}>
                      {t("app.common.cancel")}
                    </Button>
                  </div>
                ) : (
                  <Button className="w-full" onClick={() => setShowIdForm(true)}>
                    {t("app.verificationCard.startIdCheck")}
                  </Button>
                )}
              </>
            )}

            {/* Sicherheitsinformationen (Helfer) bzw. Kinderschutzregeln (Auftraggeber) */}
            {(data.kind === "youth" || data.kind === "adult" || data.kind === "pro") && (
              <ConsentAcknowledgement
                kind="helper_safety_info"
                accepted={data.consents.helperSafetyAccepted}
                onAccepted={refresh}
              />
            )}
            {data.kind === "customer" && (
              <ConsentAcknowledgement
                kind="customer_child_protection_rules"
                accepted={data.consents.customerRulesAccepted}
                onAccepted={refresh}
              />
            )}

            {/* Jugendliche, Schritt 2: Unterlagen einreichen */}
            {data.guardian &&
              (data.status === "reverification_required" || !data.verifiedAt) &&
              data.guardian.state !== "pending" && (
                <YouthDocumentsForm
                  onSubmitted={refresh}
                  parentIdCovered={
                    data.guardianAccount?.state === "active" && data.guardianAccount.guardianIdentity !== "none"
                  }
                />
              )}

            {/* Eltern-E-Mail: dorthin gehen die Freigabe-Anfragen für einzelne Aufträge */}
            {data.guardian && (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  {t("app.verificationCard.approvalRequestsForIndividualJobs")}{" "}
                  <strong>{data.guardian.emailMasked ?? t("app.verificationCard.theParentAccountsLoginAddress")}</strong>
                  {t("app.verificationCard.decisionsAreMadeInThe", { x: data.guardian.emailMasked && data.guardianAccount?.state === "active"
                    ? t("app.verificationCard.andToTheParentAccounts")
                    : "" })}
                </p>
                {editingEmail ? (
                  <div className="space-y-2">
                    <Input
                      type="email"
                      value={guardianEmail}
                      onChange={(e) => setGuardianEmail(e.target.value)}
                      placeholder={t("app.common.yourParentsEmailAddress")}
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        className="flex-1"
                        disabled={!emailLooksValid || changeEmail.isPending}
                        onClick={() => changeEmail.mutate(guardianEmail.trim())}
                      >
                        {t("app.common.save")}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingEmail(false)}>
                        {t("app.common.cancel")}
                      </Button>
                    </div>
                  </div>
                ) : data.guardianAccount?.state === "active" ? null : (
                  <button
                    type="button"
                    onClick={() => setEditingEmail(true)}
                    className="text-xs text-muted-foreground underline hover:text-foreground"
                  >
                    {t("app.verificationCard.changeParentEmail")}
                  </button>
                )}
              </div>
            )}

            {data.guardianAccount && <YouthProtectionRules />}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Steht oben auf Übersicht und Suche, bis der Ausweis geprüft ist: Vorher lehnt die App Aufträge, Gebote und Nachrichten ab.
 * Führt zur Karte im Profil.
 */
export function IdCheckNotice({ className }: { className?: string }) {
  const { t } = useI18n();
  const { data } = useVerification();
  // Eltern-Konten haben ihren eigenen Ablauf, gesperrten Konten hilft kein neuer Ausweis.
  if (!data?.kind || data.status === "verified" || data.status === "suspended") return null;

  const youth = data.kind === "youth";
  const pending = data.status === "in_review" || (youth && data.guardian?.state === "pending");
  const [title, body] = pending
    ? youth
      ? ["app.verificationCard.wereCheckingYourDocuments", "app.verificationCard.onceOurTeamHasChecked"]
      : ["app.idCheck.reviewTitle", "app.idCheck.reviewBody"]
    : youth
      ? ["app.verificationCard.verificationMissing", "app.verificationCard.inviteYourParentsToThe"]
      : [
          data.status === "rejected"
            ? "app.idCheck.rejectedTitle"
            : data.status === "reverification_required"
              ? "app.idCheck.againTitle"
              : "app.idCheck.missingTitle",
          "app.idCheck.missingBody",
        ];

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border border-warning-line bg-warning-soft p-4 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        {pending ? (
          <Clock aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
        ) : (
          <IdCard aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
        )}
        <div>
          <p className="font-semibold">{t(title)}</p>
          <p className="text-sm">{t(body)}</p>
        </div>
      </div>
      {!pending && (
        <Button asChild className="shrink-0">
          <Link to="/profile" hash="verification">
            {t(youth ? "app.verificationCard.startNow" : "app.idCheck.start")}
          </Link>
        </Button>
      )}
    </div>
  );
}
