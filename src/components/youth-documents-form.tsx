import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ExternalLink, FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import GlassFolder, { GLASS_FOLDER_DE, type FolderFile } from "@/components/ui/glass-folder";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IdCheckNotice, YouthProtectionRules } from "@/components/youth-protection-rules";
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

const MAX_BYTES = 10 * 1024 * 1024;

const LABELS: Record<YouthSubmitKey, { label: string }> = {
  consent: { label: "Einverständniserklärung der Eltern (unterschrieben)" },
  child_id_front: { label: "Dein eigener Ausweis – nur Vorderseite, mit Prüfcode daneben" },
};

/** Kurznamen für die Dateien im Ordner. */
const SHORT: Record<YouthSubmitKey, string> = {
  consent: "Einverständnis Eltern",
  child_id_front: "Dein Ausweis (geschwärzt)",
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
          if (!entry) {
            entry = {
              name: SHORT[k],
              meta: (f.size / 1024 / 1024).toFixed(1).replace(".", ",") + " MB",
              image: previews.current.get(f),
            };
            folderCache.current.set(f, entry);
          }
          return entry;
        }),
    [files, keys],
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
            throw new Error(`Bitte wähle ein anderes Bild (${LABELS[key].label}). ${e.message}`);
          }
          throw e;
        }
        const { error } = await supabase.storage
          .from(YOUTH_DOC_BUCKET)
          .upload(`${uid}/${submissionId}/${key}.${UPLOAD_EXT}`, prepared, {
            contentType: UPLOAD_MIME,
            upsert: false,
          });
        if (error) throw new Error(`Upload fehlgeschlagen (${LABELS[key].label}).`);
      }
      await submitFn({ data: { submissionId, guardianName: guardianName.trim(), consentVersion: YOUTH_ID_CONSENT_VERSION } });
    },
    onSuccess: () => {
      toast.success("Unterlagen eingereicht. Wir prüfen sie und melden uns.");
      onSubmitted();
    },
    onError: (e) => {
      const m = (e as Error).message ?? "";
      console.error("[Jugend-Unterlagen]", e);
      const text = m.includes("already_pending")
        ? "Es liegt bereits eine Einreichung zur Prüfung vor."
        : m.includes("id_code_expired")
          ? "Dein Prüfcode ist abgelaufen. Bitte lade die Seite neu und mach ein neues Foto mit dem neuen Code."
        : m.includes("too_many_attempts")
          ? "Zu viele abgelehnte Versuche. Bitte schreib uns eine E-Mail."
        : m.includes("guardian_id_missing")
          ? "Bitte zuerst: Ein Elternteil muss sich im Eltern-Konto ausweisen."
        : m.includes("verification_schema_outdated")
          ? "Die Verifizierungsfunktion wird gerade eingerichtet. Bitte informiere den Betreiber."
        : m.includes("server_misconfigured")
          ? "Der Server ist noch nicht vollständig eingerichtet (Service-Schlüssel fehlt). Bitte informiere den Betreiber."
          : m.startsWith("Upload") || m.startsWith("Bitte")
            ? m
            : "Das hat nicht geklappt. Bitte versuche es später noch einmal.";
      toast.error(
        text,
        m && text !== m ? { description: m.slice(0, 160) } : undefined,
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
      toast.error(e instanceof ImageValidationError ? e.message : "Die Datei konnte nicht geprüft werden.");
    } finally {
      input.value = "";
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-glass-border p-4">
      <div className="space-y-1">
        <p className="text-sm font-semibold">Schritt 2: Unterlagen einreichen</p>
        <p className="text-xs text-muted-foreground">
          Lass deine Eltern die{" "}
          <a
            href="/einverstaendniserklaerung"
            target="_blank"
            rel="noreferrer"
            className="text-primary underline"
          >
            Einverständniserklärung
          </a>{" "}
          ausfüllen und unterschreiben. Dazu brauchen wir deinen eigenen Ausweis. Deine Eltern weisen sich selbst in
          ihrem Eltern-Konto aus, ihren Ausweis lädst du nicht hoch.
        </p>
      </div>

      <YouthProtectionRules />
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

      <div className="flex flex-col items-center gap-2 rounded-xl border border-glass-border p-4">
        <GlassFolder
          width={250}
          label="Unterlagen"
          meta={folderFiles.length + " von " + keys.length + " Unterlagen"}
          tone="light"
          art="verdant"
          seed={11}
          strings={GLASS_FOLDER_DE}
          controlledFiles={folderFiles}
          action="add"
          onAddRequest={() => {
            const next = keys.find((k) => !files[k]) ?? keys[0];
            inputRefs.current[next]?.click();
          }}
        />
        <p className="text-center text-[11px] text-muted-foreground">
          Jedes Foto, das du unten auswählst, landet in der Mappe. Mit dem Plus öffnest du die nächste fehlende Unterlage.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="guardian-name" className="text-xs">
          Name des Elternteils / Erziehungsberechtigten
        </Label>
        <Input
          id="guardian-name"
          value={guardianName}
          maxLength={100}
          onChange={(e) => setGuardianName(e.target.value)}
        />
      </div>

      {parentIdCovered ? (
        <p className="rounded-lg border border-primary/30 bg-primary/10 p-3 text-xs">
          Dein Elternteil hat sich im Eltern-Konto ausgewiesen. Hier fehlen nur noch die Einverständniserklärung und dein
          eigener Ausweis.
        </p>
      ) : (
        <p className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-xs">
          <strong>Zuerst sind deine Eltern dran:</strong> Ein Elternteil muss sich im Eltern-Konto ausweisen. Danach kannst
          du deine Unterlagen einreichen.
        </p>
      )}

      {keys.map((key) => (
        <div key={key} className="space-y-1.5">
          <Label htmlFor={`doc-${key}`} className="flex items-center gap-1.5 text-xs">
            <FileUp className="size-3.5" />
            {key === "consent" ? (
              <a
                href="/einverstaendniserklaerung"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-primary underline"
                onClick={(e) => e.stopPropagation()}
              >
                {LABELS[key].label}
                <ExternalLink className="size-3" />
              </a>
            ) : (
              LABELS[key].label
            )}
          </Label>
          {key === "consent" && (
            <p className="text-[11px] text-muted-foreground">
              Zum Ausdrucken: auf die Beschriftung klicken, die Vorlage öffnet sich in einem neuen Tab.
            </p>
          )}
          <Input
            ref={(el) => {
              inputRefs.current[key] = el;
            }}
            id={`doc-${key}`}
            type="file"
            accept={IMAGE_ACCEPT}
            onChange={(e) => void pick(key, e.target)}
          />
          <p className="text-[11px] text-muted-foreground">
            Nur Bilder (JPG, PNG, WebP), höchstens 10 MB. Auch die unterschriebene Einverständniserklärung bitte als
            Foto oder Scan-Bild hochladen, nicht als PDF.
          </p>
          {files[key] && (
            <p className="truncate text-[11px] text-muted-foreground">{files[key]!.name}</p>
          )}
        </div>
      ))}

      <div className="flex items-start gap-3">
        <Checkbox
          id="docs-privacy"
          checked={accepted}
          onCheckedChange={(v) => setAccepted(v === true)}
          className="mt-0.5"
        />
        <Label htmlFor="docs-privacy" className="text-xs font-normal leading-relaxed">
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
        <Label htmlFor="docs-id-consent" className="text-xs font-normal leading-relaxed">
          {YOUTH_ID_CONSENT_TEXT}{" "}
          <a href="/datenschutz" target="_blank" rel="noreferrer" className="text-primary underline">
            Datenschutzerklärung
          </a>
          .
        </Label>
      </div>

      <Button
        className="w-full"
        disabled={!complete || !accepted || !idConsent || submit.isPending}
        onClick={() => submit.mutate()}
      >
        {submit.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
        Zur Prüfung einreichen
      </Button>
    </div>
  );
}
