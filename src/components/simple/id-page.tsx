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
import { FACE_CONSENT_TEXT, ID_CONSENT_TEXT, ID_REDACTION_CONFIRMATION } from "@/lib/consent-texts";
import { ID_CODE_VALID_HOURS } from "@/lib/id-check";
import { IMAGE_ACCEPT } from "@/lib/image-upload";
import { cn } from "@/lib/utils";
import type { VerificationStatus } from "@/lib/verification-status";
import { useI18n } from "@/lib/i18n";

const COVER = ["cover1", "cover2", "cover3", "cover4", "cover5", "cover6"];
const PORTRAIT = "cover3";

/** Die Ausweisprüfung in vier Schritten, ohne Umweg über das Profil. */
export function IdPage({
  status,
  failed,
  allowFace = false,
  onDone,
}: {
  /** undefined: noch nicht geladen */
  status: VerificationStatus | undefined;
  /** Ließ sich nicht laden. Die Meldung mit „Noch einmal versuchen“ steht dann schon über der Seite. */
  failed: boolean;
  /** Gesichtsbild anbieten: nur für Auftraggeber und Eltern */
  allowFace?: boolean;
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
        <IdForm allowFace={allowFace} onDone={onDone} />
      )}
    </div>
  );
}

function IdForm({ allowFace, onDone }: { allowFace: boolean; onDone: () => void }) {
  const { t } = useI18n();
  const notify = useNotice();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const faceInput = useRef<HTMLInputElement>(null);
  const [faceConsent, setFaceConsent] = useState(false);
  const [redacted, setRedacted] = useState(false);
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const { codeQuery, picked, pick, withFace, toggleFace, face, pickFace, submit, redaction } = useIdentityUpload({
    onSubmitted: (text) => {
      notify({ tone: "good", text });
      void queryClient.invalidateQueries({ queryKey: ["my-verification"] });
      onDone();
    },
    onProblem: (text) => notify({ tone: "bad", text }),
  });
  const code = codeQuery.data?.code;
  useUnsaved("ausweis", (!!picked || !!face) && (submit.status === "idle" || submit.status === "error"));

  return (
    <form
      noValidate
      className={cn(cardClass, "space-y-10 p-5 sm:p-8")}
      onSubmit={(e) => {
        e.preventDefault();
        if (submit.isPending) return;
        notify(null);
        setTried(true);
        if (!code || !picked || !redacted || !consent || (withFace && (!face || !faceConsent))) goToFirstMissing(e.currentTarget);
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
        {allowFace && (
          <>
            <Tick
              checked={withFace}
              onChange={(on) => {
                toggleFace(on);
                setFaceConsent(false);
              }}
            >
              {t("app.faceCheck.offer")}
            </Tick>
            <p className="text-xl leading-relaxed">{t("app.faceCheck.why")}</p>
          </>
        )}
        <p className="text-xl leading-relaxed">{t("app.simpleView.idStep2Text")}</p>
        <ul className="list-disc space-y-1 pl-7 text-xl">
          {COVER.filter((key) => !withFace || key !== PORTRAIT).map((key) => (
            <li key={key}>{t(`app.simpleView.${key}`)}</li>
          ))}
        </ul>
        <p className="text-xl leading-relaxed">
          <strong>{t("app.simpleView.idKeep")}</strong>{" "}
          {t("app.simpleView.idKeepList")}
          {withFace && <> {t("app.faceCheck.keepPortrait")}</>}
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
        {withFace && (
          <div className="space-y-4 border-t border-border pt-6">
            <p className="text-xl font-semibold">{t("app.faceCheck.title")}</p>
            <Missing>{tried && !face ? t("app.faceCheck.missing") : null}</Missing>
            <p className="text-xl leading-relaxed">{t("app.faceCheck.how")}</p>
            {face && <img src={face.url} alt={t("app.faceCheck.preview")} className="max-h-96 max-w-full rounded-2xl border border-border" />}
            <input
              ref={faceInput}
              type="file"
              accept={IMAGE_ACCEPT}
              capture="user"
              aria-label={t("app.faceCheck.title")}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => void pickFace(e.target)}
            />
            <BigButton look={face ? "plain" : "main"} onClick={() => faceInput.current?.click()}>
              <Camera aria-hidden className="size-6" />
              {t(face ? "app.faceCheck.retake" : "app.faceCheck.take")}
            </BigButton>
          </div>
        )}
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
        {withFace && (
          <>
            <Missing>{tried && !faceConsent ? t("app.simpleView.idTickMissing") : null}</Missing>
            <Tick checked={faceConsent} onChange={setFaceConsent}>
              {FACE_CONSENT_TEXT}
            </Tick>
          </>
        )}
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
