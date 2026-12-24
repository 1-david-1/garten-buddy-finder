import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  EMPTY_FACTS,
  factsComplete,
  IdDocumentViewer,
  IdFactsFields,
  reviewErrorText,
} from "@/components/dashboard/id-review-parts";
import {
  decideYouthVerification,
  listYouthVerifications,
  type YouthDocKey,
  type YouthVerificationItem,
} from "@/lib/youth-verification.functions";

const DOC_LABELS: Record<YouthDocKey, string> = {
  consent: "Einverständniserklärung",
  parent_id_front: "Ausweis Elternteil – vorne",
  parent_id_back: "Ausweis Elternteil – hinten",
  child_id_front: "Ausweis Kind – vorne",
  child_id_back: "Ausweis Kind – hinten",
};

/** Admin-Tab: Unterlagen Jugendlicher prüfen und verifizieren oder ablehnen. */
export function YouthVerificationAdmin() {
  const queryClient = useQueryClient();
  const listFn = useServerFn(listYouthVerifications);
  const query = useQuery({
    queryKey: ["admin-youth-verifications"],
    queryFn: () => listFn(),
    // Signed-URLs laufen nach 10 Minuten ab.
    staleTime: 5 * 60 * 1000,
  });

  const items = query.data?.items ?? [];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Prüfe, ob Einverständniserklärung und Ausweise zusammenpassen (Namen, Geburtsdatum des
        Kindes, Unterschrift). Die Dateien werden nach deiner Entscheidung gelöscht.
      </p>
      {query.isLoading && <p className="text-sm text-muted-foreground">Lädt…</p>}
      {query.isError && <p className="text-sm text-destructive">Konnte nicht geladen werden.</p>}
      {!query.isLoading && items.length === 0 && (
        <Card className="border-glass-border bg-glass backdrop-blur">
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Keine offenen Prüfungen.
          </CardContent>
        </Card>
      )}
      {items.map((item) => (
        <ReviewCard
          key={item.requestId}
          item={item}
          onDone={() => {
            queryClient.invalidateQueries({ queryKey: ["admin-youth-verifications"] });
            queryClient.invalidateQueries({ queryKey: ["admin-attention"] });
            queryClient.invalidateQueries({ queryKey: ["admin-users"] });
            queryClient.invalidateQueries({ queryKey: ["admin-audit"] });
          }}
        />
      ))}
    </div>
  );
}

function ReviewCard({ item, onDone }: { item: YouthVerificationItem; onDone: () => void }) {
  const decideFn = useServerFn(decideYouthVerification);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [identityOk, setIdentityOk] = useState(false);
  const [facts, setFacts] = useState(EMPTY_FACTS);
  const [allowDuplicate, setAllowDuplicate] = useState(false);

  const decide = useMutation({
    mutationFn: (decision: "approve" | "reject") =>
      decideFn({ data: {
          requestId: item.requestId,
          decision,
          reason: reason.trim() || undefined,
          identityChecked: decision === "approve" ? identityOk : undefined,
          facts: decision === "approve" ? facts : undefined,
          allowDuplicate: decision === "approve" ? allowDuplicate : undefined,
        },
      }),
    onSuccess: (_r, decision) => {
      toast.success(decision === "approve" ? "Verifiziert." : "Abgelehnt – das Kind wurde informiert.");
      onDone();
    },
    onError: (e) =>
      toast.error(reviewErrorText(e)),
  });

  return (
    <Card className="border-glass-border bg-glass backdrop-blur">
      <CardContent className="space-y-4 pt-5">
        <div className="grid gap-1 text-sm sm:grid-cols-2">
          <p>
            <span className="text-muted-foreground">Kind: </span>
            <strong>{item.childName}</strong>
          </p>
          <p>
            <span className="text-muted-foreground">Angegebenes Geburtsdatum: </span>
            {item.statedBirthdate ? new Date(item.statedBirthdate).toLocaleDateString("de-DE") : "—"}
          </p>
          <p>
            <span className="text-muted-foreground">Elternteil: </span>
            {item.guardianName}
          </p>
          <p>
            <span className="text-muted-foreground">Eltern-E-Mail: </span>
            {item.guardianEmail ?? "—"}
          </p>
          <p className="sm:col-span-2">
            <span className="text-muted-foreground">Eltern-Konto: </span>
            {item.guardianAccount ? (
              <>
                <strong>{item.guardianAccount.name}</strong>
                {item.guardianAccount.email ? ` (${item.guardianAccount.email})` : ""}
                <span className="text-xs text-muted-foreground">
                  {" "}
                  – Name mit dem Ausweis des Elternteils abgleichen
                </span>
              </>
            ) : (
              <span className="text-amber-400">noch nicht verknüpft – Verifizieren erst danach möglich</span>
            )}
          </p>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            Eingereicht am {new Date(item.submittedAt).toLocaleString("de-DE")}
          </p>
        </div>

        {item.parentIdInGuardianAccount && (
          <p className="rounded-lg border border-primary/30 bg-primary/10 p-3 text-xs">
            Ausweis des Elternteils: wurde im <strong>Eltern-Konto</strong> eingereicht (
            {item.parentIdInGuardianAccount === "verified"
              ? "bereits geprüft und freigegeben"
              : "dort noch in Prüfung – unter „Ausweisprüfung“ prüfen"}
            ). Name des Eltern-Kontos mit der Einverständniserklärung abgleichen.
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          {item.documents.map((d) =>
            d.available ? (
              <IdDocumentViewer key={d.key} requestId={item.requestId} docKey={d.key} label={DOC_LABELS[d.key]} />
            ) : (
              <p key={d.key} className="text-xs text-amber-400">
                {DOC_LABELS[d.key]}: fehlt
              </p>
            ),
          )}
        </div>

        {rejecting ? (
          <div className="space-y-2">
            <Textarea
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Grund für die Ablehnung (wird dem Jugendlichen angezeigt)"
              className="min-h-20 text-sm"
            />
            <div className="flex gap-2">
              <Button
                variant="destructive"
                disabled={!reason.trim() || decide.isPending}
                onClick={() => decide.mutate("reject")}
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
            {!item.guardianLiveChecked && (
              <p className="text-xs text-amber-400">
                Der Elternteil hat sich noch nicht persönlich ausgewiesen. Bitte zuerst unter „Ausweisprüfung“ den
                persönlichen Abgleich erledigen und dabei fragen, ob die Unterschrift stimmt.
              </p>
            )}
            <IdFactsFields id={item.requestId} value={facts} onChange={setFacts} />
            <label className="flex items-start gap-3 text-xs">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={identityOk}
                onChange={(e) => setIdentityOk(e.target.checked)}
              />
              Name und Geburtsdatum stimmen mit Profil und Erklärung überein, die Erklärung ist unterschrieben, und die
              Unterschrift stammt von der Person aus dem Eltern-Konto
              {item.expectedCode ? `. Der Code ${item.expectedCode} ist auf dem Ausweisfoto zu sehen` : ""}.
            </label>
            {decide.isError && (decide.error as Error).message.includes("identity_duplicate") && (
              <label className="flex items-start gap-3 text-xs">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={allowDuplicate}
                  onChange={(e) => setAllowDuplicate(e.target.checked)}
                />
                Ich habe geklärt, dass das zweite Konto in Ordnung ist.
              </label>
            )}
            <div className="flex gap-2">
            <Button
              disabled={
                decide.isPending ||
                !item.guardianAccount ||
                !identityOk ||
                !item.guardianLiveChecked ||
                !factsComplete(facts) ||
                item.parentIdInGuardianAccount === "pending"
              }
              onClick={() => decide.mutate("approve")}
            >
              {decide.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Verifizieren
            </Button>
            <Button variant="outline" onClick={() => setRejecting(true)}>
              Ablehnen …
            </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
