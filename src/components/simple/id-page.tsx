import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Send } from "lucide-react";
import { RedactionDialog } from "@/components/redaction-dialog";
import { goToFirstMissing, Missing, Step, Tick } from "@/components/simple/form-parts";
import { PageTitle } from "@/components/simple/pages";
import {
  BigButton,
  cardClass,
  useNotice,
} from "@/components/simple/simple-parts";
import { useUnsaved } from "@/components/simple/unsaved";
import { IdCheckFacts } from "@/components/youth-protection-rules";
import { useIdentityUpload } from "@/hooks/use-identity-upload";
import { ID_CONSENT_TEXT, ID_REDACTION_CONFIRMATION } from "@/lib/consent-texts";
import { ID_CODE_VALID_HOURS } from "@/lib/id-check";
import { IMAGE_ACCEPT } from "@/lib/image-upload";
import { cn } from "@/lib/utils";
import type { VerificationStatus } from "@/lib/verification-status";
import { useI18n } from "@/lib/i18n";

const COVER = ["cover1", "cover2", "cover3", "cover4", "cover5", "cover6"];

/** Die Ausweisprüfung in vier Schritten, ohne Umweg über das Profil. */
export function IdPage({
  status,
  failed,
  onDone,
}: {
  /** undefined: noch nicht geladen */
  status: VerificationStatus | undefined;
  /** Ließ sich nicht laden. Die Meldung mit „Noch einmal versuchen“ steht dann schon über der Seite. */
  failed: boolean;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const done = {
    verified: "app.simpleView.idVerified",
    in_review: "app.simpleView.wereCheckingYourIdRight",
    suspended: "app.simpleView.suspended",
  }[status as string];
  return (
    <div className="space-y-8">
      <PageTitle
        title={t("app.simpleView.idTitle")}
        text={done || !status ? undefined : t("app.simpleView.idIntro")}
      />
      {failed ? null : !status ? (
        <p className="text-xl">{t("app.simpleView.oneMoment")}</p>
      ) : done ? (
        <p className={cn(cardClass, "p-5 text-xl sm:p-7")}>{t(done)}</p>
      ) : (
        <IdForm onDone={onDone} />
      )}
    </div>
  );
}

function IdForm({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const notify = useNotice();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [redacted, setRedacted] = useState(false);
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const { codeQuery, picked, pick, submit, redaction } = useIdentityUpload({
    onSubmitted: (text) => {
      notify({ tone: "good", text });
      void queryClient.invalidateQueries({ queryKey: ["my-verification"] });
      onDone();
    },
    onProblem: (text) => notify({ tone: "bad", text }),
  });
  const code = codeQuery.data?.code;
  useUnsaved("ausweis", !!picked && (submit.status === "idle" || submit.status === "error"));

  return (
    <form
      noValidate
      className={cn(cardClass, "space-y-10 p-5 sm:p-8")}
      onSubmit={(e) => {
        e.preventDefault();
        if (submit.isPending) return;
        notify(null);
        setTried(true);
        if (!code || !picked || !redacted || !consent) goToFirstMissing(e.currentTarget);
        else submit.mutate("");
      }}
    >
      <Step
        n={1}
        title={t("app.simpleView.idStep1")}
        missing={tried && !code ? t("app.simpleView.idCodeMissing") : null}
      >
        {code ? (
          <p className="whitespace-nowrap rounded-2xl border-2 border-primary px-4 py-5 text-center font-mono text-3xl font-bold sm:text-4xl">
            {code}
          </p>
        ) : codeQuery.isLoading ? (
          <p className="text-xl">{t("app.simpleView.oneMoment")}</p>
        ) : (
          <BigButton look="plain" onClick={() => void codeQuery.refetch()}>
            {t("app.common.tryAgain")}
          </BigButton>
        )}
        <p className="text-xl leading-relaxed">
          {t("app.simpleView.idStep1Text", { days: ID_CODE_VALID_HOURS / 24 })}
        </p>
      </Step>

      <Step n={2} title={t("app.simpleView.idStep2")}>
        <p className="text-xl leading-relaxed">{t("app.simpleView.idStep2Text")}</p>
        <ul className="list-disc space-y-1 pl-7 text-xl">
          {COVER.map((key) => (
            <li key={key}>{t(`app.simpleView.${key}`)}</li>
          ))}
        </ul>
        <p className="text-xl leading-relaxed">
          <strong>{t("app.simpleView.idKeep")}</strong>{" "}
          {t("app.simpleView.idKeepList")}
        </p>
      </Step>

      <Step
        n={3}
        title={t("app.simpleView.idStep3")}
        missing={tried && !picked ? t("app.simpleView.idPhotoMissing") : null}
      >
        <p className="text-xl leading-relaxed">{t("app.simpleView.idStep3Text")}</p>
        {picked && (
          <img
            src={picked.url}
            alt={t("app.simpleView.idPreview")}
            className="max-h-96 max-w-full rounded-2xl border border-border"
          />
        )}
        <input
          ref={input}
          type="file"
          accept={IMAGE_ACCEPT}
          aria-label={t("app.identityDocumentForm.photoOfYourIdRedacted")}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => void pick(e.target)}
        />
        <BigButton
          look={picked ? "plain" : "main"}
          onClick={() => input.current?.click()}
        >
          <Camera aria-hidden className="size-6" />
          {t(picked ? "app.identityDocumentForm.chooseAnotherPhoto" : "app.simpleView.idPick")}
        </BigButton>
        <RedactionDialog {...redaction} />
      </Step>

      <Step n={4} title={t("app.simpleView.idStep4")}>
        <div className="space-y-4 text-lg leading-relaxed [&_a]:inline-block [&_a]:py-1 [&_a]:font-semibold [&_a]:[overflow-wrap:anywhere]">
          <IdCheckFacts />
        </div>
        <Missing>{tried && !redacted ? t("app.simpleView.idTickMissing") : null}</Missing>
        <Tick checked={redacted} onChange={setRedacted}>
          {ID_REDACTION_CONFIRMATION}
        </Tick>
        <Missing>{tried && !consent ? t("app.simpleView.idTickMissing") : null}</Missing>
        <Tick checked={consent} onChange={setConsent}>
          {ID_CONSENT_TEXT}{" "}
          <a
            href="/datenschutz"
            target="_blank"
            rel="noreferrer"
            className="text-primary underline"
          >
            {t("app.common.privacyPolicy")}
          </a>
        </Tick>
        <BigButton
          type="submit"
          disabled={submit.isPending}
          className="w-full sm:w-auto"
        >
          <Send aria-hidden className="size-6" />
          {submit.isPending ? t("app.common.sending") : t("app.simpleView.idSend")}
        </BigButton>
      </Step>
    </form>
  );
}
