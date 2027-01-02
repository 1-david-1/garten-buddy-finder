import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FACE_CONSENT_VERSION, ID_CONSENT_VERSION } from "@/lib/consent-texts";
import { FACE_DOC_KEY, idWatermarkText } from "@/lib/id-check";
import {
  ImageValidationError,
  UPLOAD_EXT,
  UPLOAD_MIME,
  assertImageFile,
  prepareImageForUpload,
} from "@/lib/image-upload";
import {
  IDENTITY_DOC_BUCKET,
  IDENTITY_DOC_KEY,
  getMyIdCheckCode,
  requestIdentityVerification,
} from "@/lib/verification.functions";
import { useI18n } from "@/lib/i18n";

export const ID_PHOTO_MAX_BYTES = 10 * 1024 * 1024;

type Photo = { file: File; url: string };

/** Fertiges Bild samt Vorschau-URL (nur im Browser). Die URL wird beim Wechsel und beim Verlassen der Seite freigegeben. */
function usePhoto() {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const urlRef = useRef<string | null>(null);
  const replace = useCallback((file: File | null) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = file ? URL.createObjectURL(file) : null;
    setPhoto(file && urlRef.current ? { file, url: urlRef.current } : null);
  }, []);
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );
  return [photo, replace] as const;
}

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
  const [picked, replacePicked] = usePhoto();
  // Freiwilliges Gesichtsbild für Auftraggeber und Eltern
  const [withFace, setWithFace] = useState(false);
  const [face, replaceFace] = usePhoto();
  // Frisch gewähltes Original: bleibt im Browser, bis es geschwärzt und als Kopie gekennzeichnet ist
  const [original, setOriginal] = useState<File | null>(null);

  const submit = useMutation({
    mutationFn: async (note: string) => {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      const file = picked?.file;
      if (!uid || !file || (withFace && !face)) throw new Error("Bitte melde dich erneut an.");

      // `file` ist schon das fertige Bild aus dem Schwärzungs-Dialog: neu erzeugt (ohne EXIF), geschwärzt, als Kopie gekennzeichnet.
      const submissionId = crypto.randomUUID();
      const upload = async (key: string, image: File) => {
        const { error } = await supabase.storage
          .from(IDENTITY_DOC_BUCKET)
          .upload(`${uid}/${submissionId}/${key}.${UPLOAD_EXT}`, image, {
            contentType: UPLOAD_MIME,
            upsert: false,
            cacheControl: "0", // nicht im Zwischenspeicher des Prüfers liegen lassen
          });
        if (error) throw new Error("Upload fehlgeschlagen.");
      };
      await upload(IDENTITY_DOC_KEY, file);
      if (withFace && face) await upload(FACE_DOC_KEY, face.file);
      return requestFn({
        data: {
          submissionId,
          note: note.trim() || undefined,
          consentVersion: ID_CONSENT_VERSION,
          faceConsentVersion: withFace ? FACE_CONSENT_VERSION : undefined,
        },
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
        replaceFace(null); // auch hier steht der alte Code auf dem Zettel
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

  /** Gesichtsbild: neu erzeugt (ohne Standortdaten), verkleinert und als Kopie gekennzeichnet. */
  async function pickFace(input: HTMLInputElement) {
    const f = input.files?.[0];
    if (!f) return;
    try {
      replaceFace(await prepareImageForUpload(f, { maxBytes: ID_PHOTO_MAX_BYTES, maxDimension: 1600, watermark: idWatermarkText() }));
    } catch (e) {
      replaceFace(null);
      onProblem(e instanceof ImageValidationError ? tm(e.message) : t("app.common.theFileCouldntBeChecked"));
    } finally {
      input.value = "";
    }
  }

  /** Mit Gesichtsbild bleibt das Lichtbild sichtbar, ohne wird es geschwärzt: Beim Wechsel braucht es ein neues Ausweisfoto. */
  function toggleFace(on: boolean) {
    setWithFace(on);
    replacePicked(null);
    replaceFace(null);
  }

  return {
    codeQuery,
    picked,
    pick,
    withFace,
    toggleFace,
    face,
    pickFace,
    submit,
    /** Für <RedactionDialog> */
    redaction: {
      file: original,
      maxBytes: ID_PHOTO_MAX_BYTES,
      keepPortrait: withFace,
      onCancel: () => setOriginal(null),
      onDone: (result: File) => {
        setOriginal(null);
        replacePicked(result);
      },
    },
  };
}
