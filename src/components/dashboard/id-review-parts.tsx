import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { openVerificationDocument } from "@/lib/identity-verification.functions";
import type { IdFacts } from "@/lib/id-check";

const VISIBLE_SECONDS = 60;

/** Zeigt eine Ausweiskopie erst auf Klick, protokolliert den Zugriff und blendet sie nach einer Minute wieder aus. */
export function IdDocumentViewer({
  requestId,
  docKey,
  label,
}: {
  requestId: string;
  docKey: string;
  label: string;
}) {
  const openFn = useServerFn(openVerificationDocument);
  const [doc, setDoc] = useState<{ url: string; isPdf: boolean } | null>(null);
  const open = useMutation({
    mutationFn: () => openFn({ data: { requestId, key: docKey } }),
    onSuccess: setDoc,
    onError: () => toast.error("Das Bild konnte nicht geöffnet werden."),
  });

  useEffect(() => {
    if (!doc) return;
    const timer = setTimeout(() => setDoc(null), VISIBLE_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [doc]);

  if (doc?.isPdf) {
    return (
      <a
        href={doc.url}
        target="_blank"
        rel="noreferrer noopener"
        className="text-sm text-primary underline"
      >
        {label} öffnen
      </a>
    );
  }
  if (doc) {
    return (
      <figure className="space-y-1">
        <img
          src={doc.url}
          alt={label}
          className="max-h-[28rem] w-full rounded-lg object-contain"
        />
        <figcaption className="text-xs text-muted-foreground">
          {label}. Wird nach {VISIBLE_SECONDS} Sekunden ausgeblendet.
        </figcaption>
      </figure>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      className="h-auto min-h-10 whitespace-normal text-left"
      disabled={open.isPending}
      onClick={() => open.mutate()}
    >
      {open.isPending ? (
        <Loader2 className="mr-1.5 size-4 animate-spin" />
      ) : (
        <Eye className="mr-1.5 size-4" />
      )}
      {label} ansehen (wird protokolliert)
    </Button>
  );
}

export const EMPTY_FACTS: IdFacts = { name: "", birthdate: "", expires: "" };
export const factsComplete = (f: IdFacts) =>
  f.name.trim().length >= 3 && !!f.birthdate && !!f.expires;

/** Angaben vom Ausweis abtippen. Der Server vergleicht sie mit dem Profil und rechnet Alter und Gültigkeit nach. */
export function IdFactsFields({
  id,
  value,
  onChange,
}: {
  id: string;
  value: IdFacts;
  onChange: (v: IdFacts) => void;
}) {
  return (
    <fieldset className="grid gap-3 sm:grid-cols-3">
      <legend className="mb-2 text-xs text-muted-foreground">
        Bitte genau vom Ausweis abtippen, nicht aus dem Profil, mit allen
        Vornamen. Gespeichert wird davon nichts im Klartext.
      </legend>
      <div>
        <Label htmlFor={`${id}-name`} className="text-xs">
          Alle Vornamen und Nachname
        </Label>
        <Input
          id={`${id}-name`}
          autoComplete="off"
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </div>
      <div>
        <Label htmlFor={`${id}-birth`} className="text-xs">
          Geburtsdatum
        </Label>
        <Input
          id={`${id}-birth`}
          type="date"
          value={value.birthdate}
          onChange={(e) => onChange({ ...value, birthdate: e.target.value })}
        />
      </div>
      <div>
        <Label htmlFor={`${id}-exp`} className="text-xs">
          Gültig bis
        </Label>
        <Input
          id={`${id}-exp`}
          type="date"
          value={value.expires}
          onChange={(e) => onChange({ ...value, expires: e.target.value })}
        />
      </div>
    </fieldset>
  );
}

/** Verständliche Meldung zu den Fehlercodes der Prüfung. */
export function reviewErrorText(error: unknown): string {
  const m = (error as Error)?.message ?? "";
  const mismatch = m.match(/id_mismatch: (.+)/);
  if (mismatch) return `Freigabe nicht möglich: ${mismatch[1]}`;
  if (m.includes("face_not_viewed"))
    return "Bitte öffne zuerst das Gesichtsbild und vergleiche es mit dem Lichtbild.";
  if (m.includes("identity_blocked"))
    return "Freigabe nicht möglich: Diese Person wurde auf GreenMatch gesperrt.";
  if (m.includes("identity_duplicate"))
    return "Diese Person hat schon ein geprüftes Konto. Ist es wirklich jemand anderes, setze den Haken unten.";
  if (m.includes("guardian_live_check_missing"))
    return "Der Elternteil muss sich zuerst persönlich ausweisen (siehe „Persönlicher Abgleich“ unter Ausweisprüfung).";
  if (m.includes("guardian_id_not_verified"))
    return "Bitte zuerst den Ausweis des Elternteils unter „Ausweisprüfung“ freigeben.";
  if (m.includes("guardian_account_missing"))
    return "Verifizieren nicht möglich: Das Eltern-Konto ist noch nicht verknüpft.";
  return "Das hat nicht geklappt.";
}
