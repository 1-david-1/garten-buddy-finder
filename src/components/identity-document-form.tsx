import { useMemo, useRef, useState } from "react";
import { Camera, FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { IdCheckNotice } from "@/components/youth-protection-rules";
import { RedactionDialog } from "@/components/redaction-dialog";
import { FACE_CONSENT_TEXT, ID_CONSENT_TEXT, ID_REDACTION_CONFIRMATION } from "@/lib/consent-texts";
import { IMAGE_ACCEPT } from "@/lib/image-upload";
import { Button } from "@/components/ui/button";
import GlassFolder, { GLASS_FOLDER_DE, type FolderFile } from "@/components/ui/glass-folder";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useIdentityUpload } from "@/hooks/use-identity-upload";
import { useI18n } from "@/lib/i18n";

/**
 * Ausweisprüfung für Erwachsene, Profis und Auftraggeber:
 * geschwärzte Ausweiskopie hochladen (Hinweistext siehe IdCheckNotice).
 */
export function IdentityDocumentForm({
  onSubmitted,
  allowFace = false,
}: {
  onSubmitted: () => void;
  /** Gesichtsbild anbieten: nur für Auftraggeber und Eltern, alle anderen brauchen keinen persönlichen Abgleich */
  allowFace?: boolean;
}) {
  const { t, intl, locale } = useI18n();
  const { codeQuery, picked, pick, withFace, toggleFace, face, pickFace, submit, redaction } = useIdentityUpload({
    onSubmitted: (text) => {
      toast.success(text);
      onSubmitted();
    },
    onProblem: (text, detail) => toast.error(text, detail ? { description: detail } : undefined),
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const [redacted, setRedacted] = useState(false);
  const [consent, setConsent] = useState(false);
  const [faceConsent, setFaceConsent] = useState(false);
  const faceRef = useRef<HTMLInputElement>(null);

  // Der Ordner zeigt das gewählte Foto als Datei. Das Objekt bleibt gleich, solange das Foto gleich bleibt.
  const folderFiles = useMemo<FolderFile[]>(
    () =>
      picked
        ? [
            {
              name: t("app.identityDocumentForm.idRedacted"),
              meta: (picked.file.size / 1024 / 1024).toLocaleString(intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " MB",
              image: picked.url,
            },
          ]
        : [],
    [picked, t, intl],
  );

  return (
    <div className="space-y-4">
      {allowFace && (
        <div className="flex items-start gap-3 rounded-xl border border-border p-4">
          <Checkbox
            id="identity-with-face"
            checked={withFace}
            onCheckedChange={(v) => {
              toggleFace(v === true);
              setFaceConsent(false);
            }}
            className="mt-0.5"
          />
          <div className="space-y-1">
            <Label htmlFor="identity-with-face" className="text-sm leading-relaxed">
              {t("app.faceCheck.offer")}
            </Label>
            <p className="text-xs leading-relaxed text-muted-foreground">{t("app.faceCheck.why")}</p>
          </div>
        </div>
      )}
      <IdCheckNotice code={codeQuery.data?.code} keepPortrait={withFace} />
      <RedactionDialog {...redaction} />

      <div className="flex flex-col items-center gap-3 rounded-xl border border-border p-4">
        <GlassFolder
          width={250}
          label={t("app.identityDocumentForm.id")}
          meta={picked ? t("app.identityDocumentForm.photoReady") : t("app.identityDocumentForm.stillEmpty")}
          tone="light"
          art="verdant"
          seed={7}
          strings={locale === "de" ? GLASS_FOLDER_DE : undefined}
          controlledFiles={folderFiles}
          action="add"
          onAddRequest={() => inputRef.current?.click()}
        />
        <p className="text-center text-xs text-muted-foreground">
          {picked
            ? t("app.identityDocumentForm.yourPhotoIsInThe")
            : t("app.identityDocumentForm.tapThePlusToPut")}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
          <FileUp className="mr-1.5 size-3.5" />
          {picked ? t("app.identityDocumentForm.chooseAnotherPhoto") : t("app.identityDocumentForm.choosePhoto")}
        </Button>
        <Label htmlFor="identity-file" className="sr-only">
          {t("app.identityDocumentForm.photoOfYourIdRedacted")}
        </Label>
        <Input
          ref={inputRef}
          id="identity-file"
          type="file"
          accept={IMAGE_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => void pick(e.target)}
        />
        <p className="text-center text-xs text-muted-foreground">
          {t("app.identityDocumentForm.imagesOnlyJpgPngWebp")}
        </p>
      </div>

      {withFace && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-border p-4">
          <p className="text-sm font-semibold">{t("app.faceCheck.title")}</p>
          <p className="text-center text-xs leading-relaxed text-muted-foreground">{t("app.faceCheck.how")}</p>
          {face && <img src={face.url} alt={t("app.faceCheck.preview")} className="max-h-60 max-w-full rounded-lg border border-border" />}
          <Button type="button" variant="outline" size="sm" onClick={() => faceRef.current?.click()}>
            <Camera className="mr-1.5 size-3.5" />
            {t(face ? "app.faceCheck.retake" : "app.faceCheck.take")}
          </Button>
          <input
            ref={faceRef}
            type="file"
            accept={IMAGE_ACCEPT}
            capture="user"
            aria-label={t("app.faceCheck.title")}
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => void pickFace(e.target)}
          />
        </div>
      )}

      <Textarea
        value={note}
        maxLength={500}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t("app.identityDocumentForm.optionalNoteForOurTeam")}
        className="min-h-20 text-sm"
      />

      <div className="flex items-start gap-3">
        <Checkbox
          id="identity-redacted"
          checked={redacted}
          onCheckedChange={(v) => setRedacted(v === true)}
          className="mt-0.5"
        />
        <Label htmlFor="identity-redacted" className="text-xs font-normal leading-relaxed">
          {ID_REDACTION_CONFIRMATION}
        </Label>
      </div>

      <div className="flex items-start gap-3">
        <Checkbox
          id="identity-consent"
          checked={consent}
          onCheckedChange={(v) => setConsent(v === true)}
          className="mt-0.5"
        />
        <Label htmlFor="identity-consent" className="text-xs font-normal leading-relaxed">
          {ID_CONSENT_TEXT}{" "}
          <a href="/datenschutz" target="_blank" rel="noreferrer" className="text-primary underline">
            {t("app.common.privacyPolicy")}
          </a>
        </Label>
      </div>

      {withFace && (
        <div className="flex items-start gap-3">
          <Checkbox
            id="identity-face-consent"
            checked={faceConsent}
            onCheckedChange={(v) => setFaceConsent(v === true)}
            className="mt-0.5"
          />
          <Label htmlFor="identity-face-consent" className="text-xs font-normal leading-relaxed">
            {FACE_CONSENT_TEXT}
          </Label>
        </div>
      )}

      <Button
        className="w-full"
        disabled={!codeQuery.data || !picked || !redacted || !consent || (withFace && (!face || !faceConsent)) || submit.isPending}
        onClick={() => submit.mutate(note)}
      >
        {submit.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
        {t("app.common.submitForReview")}
      </Button>
    </div>
  );
}
