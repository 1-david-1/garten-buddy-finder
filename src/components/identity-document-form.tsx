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

const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Ausweisprüfung für Erwachsene, Profis und Auftraggeber:
 * geschwärzte Ausweiskopie hochladen (Hinweistext siehe IdCheckNotice).
 */
export function IdentityDocumentForm({ onSubmitted }: { onSubmitted: () => void }) {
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
          ? "Deine Anfrage liegt bereits bei uns."
          : "Ausweiskopie eingereicht. Wir prüfen sie und melden uns.",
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
        ? "Dein Prüfcode ist abgelaufen. Bitte mach ein neues Foto mit dem neuen Code."
        : m.includes("too_many_attempts")
        ? "Zu viele abgelehnte Versuche. Bitte schreib uns eine E-Mail, dann prüfen wir deinen Ausweis persönlich."
        : m.includes("server_misconfigured")
        ? "Der Server ist noch nicht vollständig eingerichtet (Service-Schlüssel fehlt). Bitte informiere den Betreiber."
        : m.startsWith("Upload") || m.startsWith("Bitte")
          ? m
          : "Das hat nicht geklappt. Bitte versuche es später noch einmal.";
      toast.error(text, m && text !== m ? { description: m.slice(0, 160) } : undefined);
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
      toast.error(e instanceof ImageValidationError ? e.message : "Die Datei konnte nicht geprüft werden.");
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
              name: "Ausweis (geschwärzt)",
              meta: (picked.file.size / 1024 / 1024).toFixed(1).replace(".", ",") + " MB",
              image: picked.url,
            },
          ]
        : [],
    [picked],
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

      <div className="flex flex-col items-center gap-3 rounded-xl border border-glass-border p-4">
        <GlassFolder
          width={250}
          label="Ausweis"
          meta={picked ? "Foto bereit" : "Noch leer"}
          tone="light"
          art="verdant"
          seed={7}
          strings={GLASS_FOLDER_DE}
          controlledFiles={folderFiles}
          action="add"
          onAddRequest={() => inputRef.current?.click()}
        />
        <p className="text-center text-[11px] text-muted-foreground">
          {picked
            ? "Dein Foto liegt im Ordner. Klicke auf den Ordner, um es dir anzusehen."
            : "Tippe auf das Plus, um das Foto deines Ausweises in den Ordner zu legen."}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
          <FileUp className="mr-1.5 size-3.5" />
          {picked ? "Anderes Foto wählen" : "Foto auswählen"}
        </Button>
        <Label htmlFor="identity-file" className="sr-only">
          Foto deines Ausweises (geschwärzt, nur JPG, PNG oder WebP)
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
        <p className="text-center text-[11px] text-muted-foreground">
          Nur Bilder (JPG, PNG, WebP), höchstens 10 MB. Nach der Auswahl kannst du alles schwärzen, was wir
          nicht brauchen. Das Original und Standortdaten (EXIF) verlassen deinen Browser nicht.
        </p>
      </div>

      <Textarea
        value={note}
        maxLength={500}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Optional: Hinweis für unser Team (z. B. Link zu deiner Website)"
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
            Datenschutzerklärung
          </a>
        </Label>
      </div>

      <Button
        className="w-full"
        disabled={!codeQuery.data || !file || !redacted || !consent || submit.isPending}
        onClick={() => submit.mutate()}
      >
        {submit.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
        Zur Prüfung einreichen
      </Button>
    </div>
  );
}
