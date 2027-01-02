import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import GlassFolder, { GLASS_FOLDER_DE, type FolderFile } from "@/components/ui/glass-folder";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IdCheckNotice } from "@/components/youth-protection-rules";
import { RedactionDialog } from "@/components/redaction-dialog";
import { ID_REDACTION_CONFIRMATION, YOUTH_ID_CONSENT_TEXT, YOUTH_ID_CONSENT_VERSION } from "@/lib/consent-texts";
import {
  IMAGE_ACCEPT,
  ImageValidationError,
  UPLOAD_EXT,
  UPLOAD_MIME,
  assertImageFile,
  prepareImageForUpload,
} from "@/lib/image-upload";
import { getMyIdCheckCode } from "@/lib/verification.functions";
import { supabase } from "@/integrations/supabase/client";
import {
  submitYouthVerification,
  YOUTH_DOC_BUCKET,
  YOUTH_SUBMIT_KEYS,
  type YouthSubmitKey,
} from "@/lib/youth-verification.functions";
import { useI18n } from "@/lib/i18n";

const MAX_BYTES = 10 * 1024 * 1024;

const LABELS: Record<YouthSubmitKey, { label: string }> = {
  consent: { label: "app.youthDocumentsForm.parentalConsentFormSigned" },
  child_id_front: { label: "app.youthDocumentsForm.yourOwnIdFrontSide" },
};

/** Kurznamen für die Dateien im Ordner. */
const SHORT: Record<YouthSubmitKey, string> = {
  consent: "app.youthDocumentsForm.parentalConsent",
  child_id_front: "app.youthDocumentsForm.yourIdRedacted",
};

/**
 * Unterlagen für die Verifizierung Jugendlicher: Einverständniserklärung + eigener Ausweis.
 * Der Ausweis der Eltern wird NICHT vom Kind hochgeladen: Eine Ausweiskopie darf nur die Person selbst weitergeben
 * (§ 20 Abs. 2 PAuswG). Die Eltern weisen sich deshalb in ihrem eigenen Eltern-Konto aus.
 */
export function YouthDocumentsForm({
  onSubmitted,
  parentIdCovered = false,
}: {
  onSubmitted: () => void;
  /** Ein Elternteil hat sich im Eltern-Konto schon ausgewiesen (eingereicht oder geprüft) */
  parentIdCovered?: boolean;
}) {
  const { t, tm, intl, locale } = useI18n();
  const submitFn = useServerFn(submitYouthVerification);
  const [guardianName, setGuardianName] = useState("");
  const [files, setFiles] = useState<Partial<Record<YouthSubmitKey, File>>>({});
  const [accepted, setAccepted] = useState(false);
  const [idConsent, setIdConsent] = useState(false);
  // Frisch gewähltes Ausweisfoto: bleibt im Browser, bis es geschwärzt und als Kopie gekennzeichnet ist
  const [original, setOriginal] = useState<File | null>(null);
  const codeFn = useServerFn(getMyIdCheckCode);
  const codeQuery = useQuery({ queryKey: ["my-id-check-code"], queryFn: () => codeFn(), staleTime: 0 });

  const keys = YOUTH_SUBMIT_KEYS;

  // Vorschau-URLs und stabile Ordner-Dateien je gewähltem Foto (nur im Browser)
  const previews = useRef(new Map<File, string>());
  const folderCache = useRef(new WeakMap<File, FolderFile>());
  const inputRefs = useRef<Partial<Record<YouthSubmitKey, HTMLInputElement | null>>>({});
  useEffect(() => {
    const map = previews.current;
    return () => {
      map.forEach((url) => URL.revokeObjectURL(url));
      map.clear();
    };
  }, []);

  const folderFiles = useMemo<FolderFile[]>(
    () =>
      keys
        .filter((k) => files[k])
        .map((k) => {
          const f = files[k]!;
          let entry = folderCache.current.get(f);
          const name = t(SHORT[k]);
          if (!entry || entry.name !== name) {
            entry = {
              name,
              meta: (f.size / 1024 / 1024).toLocaleString(intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " MB",
              image: previews.current.get(f),
            };
            folderCache.current.set(f, entry);
          }
          return entry;
        }),
    [files, keys, t, intl],
  );

  const complete = keys.every((k) => files[k]) && guardianName.trim().length >= 2 && parentIdCovered;

  const submit = useMutation({
    mutationFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) throw new Error("Bitte melde dich erneut an.");

      const submissionId = crypto.randomUUID();
      for (const key of keys) {
        // Nur echte Bilder: Typ + Magic Bytes prüfen, Bild neu erzeugen (entfernt versteckte Daten/EXIF).
        let prepared: File;
        try {
          prepared = await prepareImageForUpload(files[key]!, { maxBytes: MAX_BYTES });
        } catch (e) {
          if (e instanceof ImageValidationError) {
            throw new Error(`Bitte wähle ein anderes Bild (${t(LABELS[key].label)}). ${e.message}`);
          }
          throw e;
        }
        const { error } = await supabase.storage
          .from(YOUTH_DOC_BUCKET)
          .upload(`${uid}/${submissionId}/${key}.${UPLOAD_EXT}`, prepared, {
            contentType: UPLOAD_MIME,
            upsert: false,
            cacheControl: "0", // nicht im Zwischenspeicher des Prüfers liegen lassen
          });
        if (error) throw new Error(`Upload fehlgeschlagen (${t(LABELS[key].label)}).`);
      }
      await submitFn({ data: { submissionId, guardianName: guardianName.trim(), consentVersion: YOUTH_ID_CONSENT_VERSION } });
    },
    onSuccess: () => {
      toast.success(t("app.youthDocumentsForm.documentsSubmittedWellCheckThem"));
      onSubmitted();
    },
    onError: (e) => {
      const m = (e as Error).message ?? "";
      console.error("[Jugend-Unterlagen]", e);
      if (m.includes("id_code_expired")) {
        // Der alte Code steht auf dem Foto. Mit dem neuen Code braucht es ein neues Foto, sonst müsste das Team ablehnen.
        void codeQuery.refetch();
        setFiles(({ child_id_front: _old, ...rest }) => rest);
      }
      const text = m.includes("already_pending")
        ? t("app.youthDocumentsForm.aSubmissionIsAlreadyBeing")
        : m.includes("id_code_expired")
          ? t("app.youthDocumentsForm.yourCheckCodeHasExpired")
        : m.includes("too_many_attempts")
          ? t("app.youthDocumentsForm.tooManyRejectedAttemptsPlease")
        : m.includes("guardian_id_missing")
          ? t("app.youthDocumentsForm.firstAParentHasTo")
        : m.includes("verification_schema_outdated")
          ? t("app.youthDocumentsForm.theVerificationFeatureIsStill")
        : m.includes("server_misconfigured")
          ? t("app.common.theServerIsntFullySet")
          : m.startsWith("Upload") || m.startsWith("Bitte")
            ? tm(m)
            : t("app.common.thatDidntWorkPleaseTry2");
      toast.error(
        text,
        m && text !== tm(m) ? { description: tm(m).slice(0, 160) } : undefined,
      );
    },
  });

  function store(key: YouthSubmitKey, file: File) {
    previews.current.set(file, URL.createObjectURL(file));
    setFiles((prev) => {
      const old = prev[key];
      if (old) {
        const url = previews.current.get(old);
        if (url) URL.revokeObjectURL(url);
        previews.current.delete(old);
      }
      return { ...prev, [key]: file };
    });
  }

  async function pick(key: YouthSubmitKey, input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    try {
      await assertImageFile(file, MAX_BYTES);
      if (key === "child_id_front") setOriginal(file);
      else store(key, file);
    } catch (e) {
      setFiles((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      toast.error(e instanceof ImageValidationError ? tm(e.message) : t("app.common.theFileCouldntBeChecked"));
    } finally {
      input.value = "";
    }
  }

  // Solange sich kein Elternteil ausgewiesen hat, lässt sich nichts einreichen. Dann reicht ein Satz statt des ganzen Formulars.
  if (!parentIdCovered) {
    return (
      <div className="space-y-2 border-t border-border pt-5">
        <p className="text-sm font-semibold">{t("app.youthDocumentsForm.step2SubmitDocuments")}</p>
        <p className="text-sm text-muted-foreground">
          <strong className="text-foreground">{t("app.youthDocumentsForm.yourParentsGoFirst")}</strong>{" "}{t("app.youthDocumentsForm.aParentHasToProve")}
        </p>
        <a
          href="/einverstaendniserklaerung"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-10 items-center text-sm text-primary underline underline-offset-4"
        >
          {t("app.youthDocumentsForm.viewAndPrintTheConsent")}
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-4 border-t border-border pt-5">
      <div className="space-y-1">
        <p className="text-sm font-semibold">{t("app.youthDocumentsForm.step2SubmitDocuments")}</p>
        <p className="text-sm text-muted-foreground">
          {t("app.youthDocumentsForm.haveYourParentsFillIn")}{" "}
          <a
            href="/einverstaendniserklaerung"
            target="_blank"
            rel="noreferrer"
            className="text-primary underline"
          >
            {t("app.youthDocumentsForm.consentForm")}
          </a>{" "}{t("app.youthDocumentsForm.weAlsoNeedYourOwn")}
        </p>
      </div>

      <IdCheckNotice code={codeQuery.data?.code} />
      <RedactionDialog
        file={original}
        maxBytes={MAX_BYTES}
        onCancel={() => setOriginal(null)}
        onDone={(result) => {
          setOriginal(null);
          store("child_id_front", result);
        }}
      />

      <div className="flex flex-col items-center gap-2 rounded-xl border border-border p-4">
        <GlassFolder
          width={250}
          label={t("app.youthDocumentsForm.documents")}
          meta={t("app.youthDocumentsForm.progress", { done: folderFiles.length, total: keys.length })}
          tone="light"
          art="verdant"
          seed={11}
          strings={locale === "de" ? GLASS_FOLDER_DE : undefined}
          controlledFiles={folderFiles}
          action="add"
          onAddRequest={() => {
            const next = keys.find((k) => !files[k]) ?? keys[0];
            inputRefs.current[next]?.click();
          }}
        />
        <p className="text-center text-xs text-muted-foreground">
          {t("app.youthDocumentsForm.everyPhotoYouChooseBelow")}
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="guardian-name">
          {t("app.youthDocumentsForm.nameOfParentLegalGuardian")}
        </Label>
        <Input
          id="guardian-name"
          value={guardianName}
          maxLength={100}
          onChange={(e) => setGuardianName(e.target.value)}
        />
      </div>

      {keys.map((key) => (
        <div key={key} className="space-y-1.5">
          <Label htmlFor={`doc-${key}`}>{t(LABELS[key].label)}</Label>
          {key === "consent" && (
            <a
              href="/einverstaendniserklaerung"
              target="_blank"
              rel="noreferrer"
              className="block text-sm text-primary underline underline-offset-4"
            >
              {t("app.youthDocumentsForm.openAndPrintTheForm")}
            </a>
          )}
          <Input
            ref={(el) => {
              inputRefs.current[key] = el;
            }}
            id={`doc-${key}`}
            type="file"
            accept={IMAGE_ACCEPT}
            className="pt-2.5"
            onChange={(e) => void pick(key, e.target)}
          />
          {files[key] && (
            <p className="truncate text-xs text-muted-foreground">{files[key]!.name}</p>
          )}
        </div>
      ))}
      <p className="text-sm text-muted-foreground">
        {t("app.youthDocumentsForm.imagesOnlyJpgPngWebp")}
      </p>

      <div className="flex items-start gap-3">
        <Checkbox
          id="docs-privacy"
          checked={accepted}
          onCheckedChange={(v) => setAccepted(v === true)}
          className="mt-0.5"
        />
        <Label htmlFor="docs-privacy" className="text-sm font-normal leading-relaxed">
          {ID_REDACTION_CONFIRMATION}
        </Label>
      </div>
      <div className="flex items-start gap-3">
        <Checkbox
          id="docs-id-consent"
          checked={idConsent}
          onCheckedChange={(v) => setIdConsent(v === true)}
          className="mt-0.5"
        />
        <Label htmlFor="docs-id-consent" className="text-sm font-normal leading-relaxed">
          {YOUTH_ID_CONSENT_TEXT}{" "}
          <a href="/datenschutz" target="_blank" rel="noreferrer" className="text-primary underline">
            {t("app.common.privacyPolicy")}
          </a>
          .
        </Label>
      </div>

      <Button
        className="w-full"
        disabled={!codeQuery.data || !complete || !accepted || !idConsent || submit.isPending}
        onClick={() => submit.mutate()}
      >
        {submit.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
        {t("app.common.submitForReview")}
      </Button>
    </div>
  );
}
