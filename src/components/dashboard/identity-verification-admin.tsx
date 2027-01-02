import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/role-labels";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  EMPTY_FACTS,
  factsComplete,
  IdDocumentViewer,
  IdFactsFields,
  reviewErrorText,
} from "@/components/dashboard/id-review-parts";
import { LiveCheckAdmin } from "@/components/dashboard/live-check-admin";
import {
  decideIdentityVerification,
  listIdentityVerifications,
  type IdentityVerificationItem,
} from "@/lib/identity-verification.functions";
import { FACE_DOC_KEY, type FaceResult } from "@/lib/id-check";

const KEY = ["admin-identity-verifications"] as const;

/** Admin: Ausweisprüfung für Erwachsene, Profis und Auftraggeber. */
export function IdentityVerificationAdmin() {
  const queryClient = useQueryClient();
  const listFn = useServerFn(listIdentityVerifications);
  const query = useQuery({ queryKey: KEY, queryFn: () => listFn() });
  const items = query.data?.items ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold">Ausweisprüfung (Erwachsene, Profis, Auftraggeber)</h3>
        <p className="text-sm text-muted-foreground">
          Vergleiche Name, Geburtsdatum und Prüfcode auf der geschwärzten Kopie. Danach wird sie gelöscht; es bleiben
          nur Ergebnis, Datum und Verfahren. Lade Kopien nie herunter und mach keine Screenshots. Nach 14 Tagen löscht das
          System ungeprüfte Kopien selbst.
        </p>
      </div>
      {query.isLoading && <p className="text-sm text-muted-foreground">Lädt…</p>}
      {!query.isLoading && items.length === 0 && (
        <Card className="border-border bg-card">
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Keine offenen Ausweisprüfungen.
          </CardContent>
        </Card>
      )}
      {items.map((item) => (
        <ReviewCard
          key={item.requestId}
          item={item}
          onDone={() => {
            queryClient.invalidateQueries({ queryKey: KEY });
            queryClient.invalidateQueries({ queryKey: ["admin-attention"] });
            queryClient.invalidateQueries({ queryKey: ["admin-users"] });
            queryClient.invalidateQueries({ queryKey: ["admin-audit"] });
            queryClient.invalidateQueries({ queryKey: ["admin-live-checks"] });
          }}
        />
      ))}
      <LiveCheckAdmin />
    </div>
  );
}

function ReviewCard({ item, onDone }: { item: IdentityVerificationItem; onDone: () => void }) {
  const decideFn = useServerFn(decideIdentityVerification);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [redactionOk, setRedactionOk] = useState(false);
  const [identityOk, setIdentityOk] = useState(false);
  const [facts, setFacts] = useState(EMPTY_FACTS);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [faceResult, setFaceResult] = useState<FaceResult | null>(null);

  const decide = useMutation({
    mutationFn: (v: { decision: "approve" | "reject"; unredacted?: boolean }) =>
      decideFn({
        data: {
          requestId: item.requestId,
          decision: v.decision,
          reason: v.unredacted ? undefined : reason.trim() || undefined,
          redactionChecked: v.decision === "approve" ? redactionOk : undefined,
          identityChecked: v.decision === "approve" ? identityOk : undefined,
          facts: v.decision === "approve" ? facts : undefined,
          allowDuplicate: v.decision === "approve" ? allowDuplicate : undefined,
          faceResult: v.decision === "approve" ? (faceResult ?? undefined) : undefined,
          unredacted: v.unredacted,
        },
      }),
    onSuccess: (_r, v) => {
      toast.success(v.decision === "approve" ? "Verifiziert." : "Abgelehnt – die Person wurde informiert.");
      onDone();
    },
    onError: (e) => toast.error(reviewErrorText(e)),
  });

  return (
    <Card className="border-border bg-card">
      <CardContent className="space-y-4 pt-[var(--card-pad)] text-sm">
        <div className="grid gap-1 sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">Name im Profil: </span>
            <strong>{item.displayName}</strong>
          </p>
          <p>
            <span className="text-muted-foreground">Stadt im Profil: </span>
            {item.city ?? "—"}
          </p>
          <p>
            <span className="text-muted-foreground">Geburtsdatum im Profil: </span>
            {item.birthdate ? new Date(item.birthdate).toLocaleDateString("de-DE") : "nicht angegeben"}
          </p>
          <p>
            <span className="text-muted-foreground">Prüfcode auf dem Foto: </span>
            {item.expectedCode ? <strong className="font-mono">{item.expectedCode}</strong> : "ältere Anfrage, ohne Code"}
          </p>
          <p>
            <span className="text-muted-foreground">Rollen: </span>
            {item.roles.map((r) => ROLE_LABELS[r] ?? r).join(", ") || "—"}
          </p>
          <p className="text-xs text-muted-foreground">
            Eingereicht am {new Date(item.submittedAt).toLocaleString("de-DE")}
          </p>
          {item.note && (
            <p className="sm:col-span-2">
              <span className="text-muted-foreground">Hinweis: </span>
              {item.note}
            </p>
          )}
        </div>

        {item.hasDocument ? (
          <IdDocumentViewer requestId={item.requestId} docKey="identity_id" label="Ausweiskopie" />
        ) : (
          <p className="text-warning">Keine Kopie vorhanden (ältere Anfrage) – bitte nachfordern.</p>
        )}
        {item.hasFace && <IdDocumentViewer requestId={item.requestId} docKey={FACE_DOC_KEY} label="Gesichtsbild" />}

        {rejecting ? (
          <div className="space-y-2">
            <Textarea
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Grund für die Ablehnung (wird der Person angezeigt)"
              className="min-h-20 text-sm"
            />
            <div className="flex gap-2">
              <Button
                variant="destructive"
                disabled={!reason.trim() || decide.isPending}
                onClick={() => decide.mutate({ decision: "reject" })}
              >
                {decide.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                Ablehnen
              </Button>
              <Button variant="ghost" onClick={() => setRejecting(false)}>
                Abbrechen
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <IdFactsFields id={item.requestId} value={facts} onChange={setFacts} />
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={redactionOk}
                onChange={(e) => setRedactionOk(e.target.checked)}
              />
              Auf der Kopie sind keine Ausweisnummer, Seriennummer, CAN, maschinenlesbare Zone oder Anschrift
              sichtbar – nur Name, Geburtsdatum, Gültigkeitsdatum{item.hasFace ? ", Lichtbild" : ""} und Prüfcode.
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={identityOk}
                onChange={(e) => setIdentityOk(e.target.checked)}
              />
              Es ist ein echtes Foto eines Ausweises (kein Bildschirmfoto, keine Bearbeitung an Name oder Datum), der Aufdruck
              „KOPIE“ ist zu sehen
              {item.expectedCode ? ` und der Code ${item.expectedCode} steht auf einem Zettel daneben` : ""}.
            </label>
            {item.hasFace && (
              <fieldset className="space-y-2 rounded-lg border border-border p-3">
                <legend className="px-1 font-medium">Gesichtsbild mit dem Lichtbild vergleichen</legend>
                <label className="flex items-start gap-3">
                  <input
                    type="radio"
                    name={`face-${item.requestId}`}
                    className="mt-1"
                    checked={faceResult === "match"}
                    onChange={() => setFaceResult("match")}
                  />
                  Eindeutig dieselbe Person, frisch aufgenommen (kein abfotografierter Bildschirm), der Code
                  {item.expectedCode ? ` ${item.expectedCode}` : ""} ist auf dem Zettel zu lesen. Das Videogespräch entfällt.
                </label>
                <label className="flex items-start gap-3">
                  <input
                    type="radio"
                    name={`face-${item.requestId}`}
                    className="mt-1"
                    checked={faceResult === "unclear"}
                    onChange={() => setFaceResult("unclear")}
                  />
                  Nicht sicher zu erkennen. Der Ausweis ist in Ordnung, das Videogespräch bleibt nötig.
                </label>
                <p className="text-xs text-muted-foreground">Ist es erkennbar eine andere Person, lehne unten ab.</p>
              </fieldset>
            )}
            {decide.isError && (decide.error as Error).message.includes("identity_duplicate") && (
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={allowDuplicate}
                  onChange={(e) => setAllowDuplicate(e.target.checked)}
                />
                Ich habe geklärt, dass das zweite Konto in Ordnung ist.
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={decide.isPending || !redactionOk || !identityOk || !factsComplete(facts) || (item.hasFace && !faceResult)} onClick={() => decide.mutate({ decision: "approve" })}>
                {decide.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                Verifizieren
              </Button>
              <Button
                variant="destructive"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ decision: "reject", unredacted: true })}
              >
                Ablehnen: Schwärzung unvollständig
              </Button>
              <Button variant="outline" onClick={() => setRejecting(true)}>
                Anderer Ablehnungsgrund …
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
