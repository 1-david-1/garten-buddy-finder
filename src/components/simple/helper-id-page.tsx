import { useQueryClient } from "@tanstack/react-query";
import { ConsentAcknowledgement } from "@/components/consent-acknowledgement";
import { GuardianInviteStep } from "@/components/guardian-invite-step";
import { IdPage } from "@/components/simple/id-page";
import { PageTitle } from "@/components/simple/pages";
import { cardClass, Section } from "@/components/simple/simple-parts";
import { YouthDocumentsForm } from "@/components/youth-documents-form";
import { cn } from "@/lib/utils";
import type { MyVerification } from "@/lib/verification.functions";
import type { VerificationStatus } from "@/lib/verification-status";
import { useI18n } from "@/lib/i18n";

/** Formulare aus dem Profil in der Größe der einfachen Ansicht */
const large =
  "min-w-0 [&_*]:[overflow-wrap:anywhere] [&_button]:h-auto [&_button]:min-h-14 [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:text-xl [&_input]:min-h-14 [&_input]:text-xl [&_input[type=checkbox]]:min-h-0 [&_input[type=checkbox]]:size-7 [&_[role=checkbox]]:min-h-0 [&_[role=checkbox]]:size-7 [&_[role=checkbox]]:shrink-0 [&_a]:text-xl [&_h3]:text-2xl [&_h4]:text-xl [&_label]:text-lg [&_li]:text-lg [&_p]:text-lg [&_strong]:text-[1em]";

/** Ausweis und Sicherheitshinweise. Unter 18 kommen das Eltern-Konto und die Unterlagen der Eltern dazu. */
export function HelperIdPage({
  verification: data,
  status,
  failed,
  onDone,
}: {
  verification: MyVerification | undefined;
  status: VerificationStatus | undefined;
  failed: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["my-verification"] });
  const parents = data?.guardianAccount;
  const safety = data && (
    <Section title={t("app.simpleHelper.safetyTitle")}>
      <div className={large}>
        <ConsentAcknowledgement
          kind="helper_safety_info"
          accepted={data.consents.helperSafetyAccepted}
          onAccepted={refresh}
        />
      </div>
    </Section>
  );
  if (data?.kind !== "youth")
    return (
      <div className="space-y-12">
        <IdPage status={status} failed={failed} onDone={onDone} />
        {safety}
      </div>
    );
  const waiting = status === "in_review" || status === "verified" || status === "suspended";
  return (
    <div className="space-y-12">
      <PageTitle title={t("app.simpleView.idTitle")} text={t("app.simpleHelper.youthIdText")} />
      <Section title={t("app.simpleHelper.parentsAccount")}>
        {parents && parents.state !== "active" ? (
          <div className={large}>
            <GuardianInviteStep account={parents} onChanged={refresh} />
          </div>
        ) : (
          <p className={cn(cardClass, "p-5 text-xl sm:p-7")}>{t("app.simpleHelper.parentsAccountDone")}</p>
        )}
      </Section>
      <Section title={t("app.simpleHelper.papers")}>
        {waiting ? (
          <p className={cn(cardClass, "p-5 text-xl sm:p-7")}>
            {t(
              status === "verified"
                ? "app.simpleView.idVerified"
                : status === "suspended"
                  ? "app.simpleView.suspended"
                  : "app.simpleView.wereCheckingYourIdRight",
            )}
          </p>
        ) : (
          <div className={large}>
            <YouthDocumentsForm
              onSubmitted={refresh}
              parentIdCovered={parents?.state === "active" && parents.guardianIdentity !== "none"}
            />
          </div>
        )}
      </Section>
      {safety}
    </div>
  );
}
