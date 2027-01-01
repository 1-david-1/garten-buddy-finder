import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { ID_CONSENT_VERSION } from "@/lib/consent-texts";
import {
  ImageValidationError,
  UPLOAD_EXT,
  UPLOAD_MIME,
  assertImageFile,
} from "@/lib/image-upload";
import {
  IDENTITY_DOC_BUCKET,
  IDENTITY_DOC_KEY,
  getMyIdCheckCode,
  requestIdentityVerification,
} from "@/lib/verification.functions";
import { useI18n } from "@/lib/i18n";

export const ID_PHOTO_MAX_BYTES = 10 * 1024 * 1024;

/** Ablauf der Ausweisprüfung (Prüfcode, Foto, Hochladen) für das Formular im Profil und die Seite in der einfachen Ansicht. */
export function useIdentityUpload({
  onSubmitted,
  onProblem,
}: {
  onSubmitted: (text: string) => void;
  onProblem: (text: string, detail?: string) => void;
}) {
  const { t, tm } = useI18n();
  const requestFn = useServerFn(requestIdentityVerification);
  const codeFn = useServerFn(getMyIdCheckCode);
  const codeQuery = useQuery({ queryKey: ["my-id-check-code"], queryFn: () => codeFn(), staleTime: 0 });
  // Gewähltes Foto samt Vorschau-URL (nur im Browser, wird nach dem Wechsel wieder freigegeben)
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  // Frisch gewähltes Original: bleibt im Browser, bis es geschwärzt und als Kopie gekennzeichnet ist
  const [original, setOriginal] = useState<File | null>(null);
  const pickedUrlRef = useRef<string | null>(null);

  const replacePicked = useCallback((next: { file: File; url: string } | null) => {
    if (pickedUrlRef.current) URL.revokeObjectURL(pickedUrlRef.current);
    pickedUrlRef.current = next?.url ?? null;
    setPicked(next);
  }, []);

  // Beim Verlassen der Seite die Vorschau-URL freigeben
  useEffect(
    () => () => {
      if (pickedUrlRef.current) URL.revokeObjectURL(pickedUrlRef.current);
    },
    [],
  );

  const submit = useMutation({
    mutationFn: async (note: string) => {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      const file = picked?.file;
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
    onSuccess: (res) =>
      onSubmitted(
        res.alreadyPending
          ? t("app.identityDocumentForm.weAlreadyHaveYourRequest")
          : t("app.identityDocumentForm.idCopySubmittedWellCheck"),
      ),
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
      onProblem(text, m && text !== tm(m) ? tm(m).slice(0, 160) : undefined);
    },
  });

  async function pick(input: HTMLInputElement) {
    const f = input.files?.[0];
    if (!f) return;
    try {
      await assertImageFile(f, ID_PHOTO_MAX_BYTES);
      setOriginal(f);
    } catch (e) {
      replacePicked(null);
      onProblem(e instanceof ImageValidationError ? tm(e.message) : t("app.common.theFileCouldntBeChecked"));
    } finally {
      input.value = ""; // dieselbe Datei soll sich noch einmal wählen lassen
    }
  }

  return {
    codeQuery,
    picked,
    pick,
    submit,
    /** Für <RedactionDialog> */
    redaction: {
      file: original,
      maxBytes: ID_PHOTO_MAX_BYTES,
      onCancel: () => setOriginal(null),
      onDone: (result: File) => {
        setOriginal(null);
        replacePicked({ file: result, url: URL.createObjectURL(result) });
      },
    },
  };
}
