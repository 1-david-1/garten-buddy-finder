import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { IdCheckNotice } from "@/components/youth-protection-rules";
import { RedactionDialog } from "@/components/redaction-dialog";
import { ID_CONSENT_TEXT, ID_CONSENT_VERSION, ID_REDACTION_CONFIRMATION } from "@/lib/consent-texts";
import {
  IMAGE_ACCEPT,
  ImageValidationError,
  UPLOAD_EXT,
  UPLOAD_MIME,
  assertImageFile,
} from "@/lib/image-upload";
import { Button } from "@/components/ui/button";
import GlassFolder, { GLASS_FOLDER_DE, type FolderFile } from "@/components/ui/glass-folder";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import {
  IDENTITY_DOC_BUCKET,
  IDENTITY_DOC_KEY,
  getMyIdCheckCode,
  requestIdentityVerification,
} from "@/lib/verification.functions";
import { useI18n } from "@/lib/i18n";

const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Ausweisprüfung für Erwachsene, Profis und Auftraggeber:
 * geschwärzte Ausweiskopie hochladen (Hinweistext siehe IdCheckNotice).
 */
export function IdentityDocumentForm({ onSubmitted }: { onSubmitted: () => void }) {
  const { t, tm, intl, locale } = useI18n();
  const requestFn = useServerFn(requestIdentityVerification);
  // Gewähltes Foto samt Vorschau-URL (nur im Browser, wird nach dem Wechsel wieder freigegeben)
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const file = picked?.file ?? null;
  // Frisch gewähltes Original: bleibt im Browser, bis es geschwärzt und als Kopie gekennzeichnet ist
  const [original, setOriginal] = useState<File | null>(null);
  const codeFn = useServerFn(getMyIdCheckCode);
  const codeQuery = useQuery({ queryKey: ["my-id-check-code"], queryFn: () => codeFn(), staleTime: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const pickedUrlRef = useRef<string | null>(null);
  const [note, setNote] = useState("");
  const [redacted, setRedacted] = useState(false);
  const [consent, setConsent] = useState(false);

  const submit = useMutation({
    mutationFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid || !file) throw new Error("Bitte melde dich erneut an.");

      // `file` ist schon das fertige Bild aus dem Schwärzungs-Dialog: neu erzeugt (ohne EXIF), geschwärzt, als Kopie gekennzeichnet.
      const submissionId = crypto.randomUUID();
      const { error } = await supabase.storage
        .from(IDENTITY_DOC_BUCKET)
        .upload(`${uid}/${submissionId}/${IDENTITY_DOC_KEY}.${UPLOAD_EXT}`, file, {
          contentType: UPLOAD_MIME,
          upsert: false,
        });
      if (error) throw new Error("Upload fehlgeschlagen.");
      return requestFn({
        data: { submissionId, note: note.trim() || undefined, consentVersion: ID_CONSENT_VERSION },
      });
    },
    onSuccess: (res) => {
      toast.success(
        res.alreadyPending
          ? t("app.identityDocumentForm.weAlreadyHaveYourRequest")
          : t("app.identityDocumentForm.idCopySubmittedWellCheck"),
      );
      onSubmitted();
    },
    onError: (e) => {
      const m = (e as Error).message ?? "";
      console.error("[Ausweisprüfung]", e);
      if (m.includes("id_code_expired")) {
        void codeQuery.refetch();
        replacePicked(null);
      }
      const text = m.includes("id_code_expired")
        ? t("app.identityDocumentForm.yourCheckCodeHasExpired")
        : m.includes("too_many_attempts")
        ? t("app.identityDocumentForm.tooManyRejectedAttemptsPlease")
        : m.includes("server_misconfigured")
        ? t("app.common.theServerIsntFullySet")
        : m.startsWith("Upload") || m.startsWith("Bitte")
          ? tm(m)
          : t("app.common.thatDidntWorkPleaseTry2");
      toast.error(text, m && text !== tm(m) ? { description: tm(m).slice(0, 160) } : undefined);
    },
  });

  function replacePicked(next: { file: File; url: string } | null) {
    if (pickedUrlRef.current) URL.revokeObjectURL(pickedUrlRef.current);
    pickedUrlRef.current = next?.url ?? null;
    setPicked(next);
  }

  // Beim Verlassen der Seite die Vorschau-URL freigeben
  useEffect(
    () => () => {
      if (pickedUrlRef.current) URL.revokeObjectURL(pickedUrlRef.current);
    },
    [],
  );

  async function pick(input: HTMLInputElement) {
    const f = input.files?.[0];
    if (!f) return;
    try {
      await assertImageFile(f, MAX_BYTES);
      setOriginal(f);
    } catch (e) {
      replacePicked(null);
      toast.error(e instanceof ImageValidationError ? tm(e.message) : t("app.common.theFileCouldntBeChecked"));
    } finally {
      input.value = ""; // dieselbe Datei soll sich noch einmal wählen lassen
    }
  }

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
      <RedactionDialog
        file={original}
        maxBytes={MAX_BYTES}
        onCancel={() => setOriginal(null)}
        onDone={(result) => {
          setOriginal(null);
          replacePicked({ file: result, url: URL.createObjectURL(result) });
        }}
      />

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
        disabled={!codeQuery.data || !file || !redacted || !consent || submit.isPending}
        onClick={() => submit.mutate()}
      >
        {submit.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
        {t("app.common.submitForReview")}
      </Button>
    </div>
  );
}
