import { useMemo, useRef, useState } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { IdCheckNotice } from "@/components/youth-protection-rules";
import { RedactionDialog } from "@/components/redaction-dialog";
import { ID_CONSENT_TEXT, ID_REDACTION_CONFIRMATION } from "@/lib/consent-texts";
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
export function IdentityDocumentForm({ onSubmitted }: { onSubmitted: () => void }) {
  const { t, intl, locale } = useI18n();
  const { codeQuery, picked, pick, submit, redaction } = useIdentityUpload({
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
      <IdCheckNotice code={codeQuery.data?.code} />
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

      <Button
        className="w-full"
        disabled={!codeQuery.data || !picked || !redacted || !consent || submit.isPending}
        onClick={() => submit.mutate(note)}
      >
        {submit.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
        {t("app.common.submitForReview")}
      </Button>
    </div>
  );
}
