import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BadgeCheck, Clock, Loader2, PauseCircle, PlayCircle, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { SiteNav } from "@/components/site-nav";
import { QueryErrorCard } from "@/components/query-error-card";
import { SafetyActions } from "@/components/safety-actions";
import { YouthProtectionRules } from "@/components/youth-protection-rules";
import { ActivityInfoBanner } from "@/components/hedge-info-banner";
import { RememberChoice, type RememberValue } from "@/components/remember-choice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { IdentityDocumentForm } from "@/components/identity-document-form";
import { Checkbox } from "@/components/ui/checkbox";
import { ACTIVITY_BANNERS, GUARDIAN_CONSENT_TEXT } from "@/lib/consent-texts";
import { requiresParentAcknowledgement } from "@/lib/hedge-rules";
import {
  confirmGuardianConsentFn,
  decideJobAsGuardian,
  endGuardianLinkFn,
  getMyGuardianOverview,
  revokeStandingApprovalFn,
  setChildPausedFn,
  setStandingApprovalFn,
} from "@/lib/guardian.functions";
import { VERIFICATION_STATUS_LABEL } from "@/lib/verification-status";
import { useAuth } from "@/lib/auth";
import { acceptGuardianInviteFn, decideOfferAsGuardianFn } from "@/lib/guardian.functions";
import type { GuardianApprovalItem, GuardianChildOverview } from "@/lib/server/guardian.server";
import type { GuardianOfferItem } from "@/lib/server/youth-offers.server";

/**
 * Eltern-Konto: Überblick über Konto und Aufträge des Kindes, Freigaben und Sicherheitsfunktionen
 * (Pausieren, Melden, Blockieren). Pflicht für jugendliche Helfer (13-17).
 */
export const Route = createFileRoute("/_authenticated/eltern")({
  // Links aus der Eltern-Mail: /eltern?request=<id>&aktion=freigeben|ablehnen|melden
  // Entschieden wird erst per Klick hier im Konto - der Link allein ändert nichts.
  validateSearch: (search: Record<string, unknown>): { request?: string; aktion?: string; angebot?: string } => ({
    angebot:
      typeof search.angebot === "string" && /^[0-9a-f-]{36}$/i.test(search.angebot) ? search.angebot : undefined,
    request:
      typeof search.request === "string" && /^[0-9a-f-]{36}$/i.test(search.request) ? search.request : undefined,
    aktion:
      search.aktion === "freigeben" || search.aktion === "ablehnen" || search.aktion === "melden"
        ? search.aktion
        : undefined,
  }),
  head: () => ({ meta: [{ title: "Eltern-Konto · GreenMatch" }] }),
  component: GuardianPage,
});

const QUERY_KEY = ["guardian-overview"] as const;

function decisionError(e: unknown): string {
  const m = (e as Error)?.message ?? "";
  if (m.includes("job_changed"))
    return "Der Auftrag wurde seit der Anfrage geändert. Ihr Kind muss ihn erneut anfragen, damit Sie die aktuellen Angaben freigeben können.";
  if (m.includes("guardian_not_verified"))
    return "Bitte lassen Sie zuerst Ihr Eltern-Konto verifizieren (Ausweisprüfung).";
  if (m.includes("job_already_started")) return "Der Auftrag läuft bereits und kann nicht mehr zurückgezogen werden.";
  if (m.includes("expired")) return "Die Anfrage ist abgelaufen. Ihr Kind kann den Auftrag in der App erneut anfragen.";
  if (m.includes("already_decided")) return "Über diese Anfrage wurde bereits entschieden.";
  if (m.includes("activity_check_required"))
    return "Diese Tätigkeit braucht Ihre ausdrückliche Bestätigung: Bitte klicken Sie auf „Trotzdem erlauben“.";
  if (m.includes("offer_changed"))
    return "Das Angebot wurde seit der Anfrage geändert. Ihr Kind muss es erneut zur Freigabe senden, damit Sie die aktuellen Angaben sehen.";
  if (m.includes("offer_gone")) return "Das Angebot bzw. der Auftrag ist nicht mehr verfügbar.";
  if (m.includes("account_paused")) return "Das Konto ist pausiert. Bitte aktivieren Sie es zuerst wieder.";
  if (m.includes("forbidden")) return "Dafür haben Sie keine Berechtigung.";
  return "Das hat nicht geklappt. Bitte versuchen Sie es erneut.";
}

function GuardianPage() {
  const overviewFn = useServerFn(getMyGuardianOverview);
  const query = useQuery({ queryKey: QUERY_KEY, queryFn: () => overviewFn() });
  const { user } = useAuth();
  const acceptFn = useServerFn(acceptGuardianInviteFn);

  // Konto wurde automatisch angelegt (Einladungs-Mail): Falls die Weiterleitung auf die Einladungsseite nicht
  // geklappt hat, steht der Einladungs-Token in den Konto-Daten - dann hier verknüpfen.
  const pendingInvite = user?.user_metadata?.guardian_invite as string | undefined;
  const autoLink = useMutation({
    mutationFn: () => acceptFn({ data: { token: pendingInvite! } }),
    onSuccess: () => query.refetch(),
  });
  useEffect(() => {
    if (pendingInvite && query.data && query.data.children.length === 0 && autoLink.isIdle) {
      autoLink.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingInvite, query.data]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        <div>
          <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-primary">
            <ShieldCheck className="size-3.5" />
            Eltern-Konto
          </span>
          <h1 className="font-brand text-3xl">Sicherheit Ihres Kindes</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Hier sehen Sie alle Auftragsdaten, geben jeden Auftrag einzeln frei und können das Konto
            Ihres Kindes jederzeit pausieren.
          </p>
        </div>

        {query.isLoading && <p className="text-sm text-muted-foreground">Lädt…</p>}
        {query.isError && <QueryErrorCard error={query.error} />}

        {query.data && <GuardianVerificationBlock verification={query.data.verification} onChanged={() => query.refetch()} />}

        {query.data && query.data.children.length === 0 && (
          <Card className="border-glass-border bg-glass backdrop-blur">
            <CardContent className="space-y-2 py-8 text-center text-sm text-muted-foreground">
              <p>Mit diesem Konto ist noch kein Kind verknüpft.</p>
              <p>
                Öffnen Sie dazu den Einladungslink Ihres Kindes (per E-Mail oder weitergeleitet) und
                melden Sie sich an.
              </p>
            </CardContent>
          </Card>
        )}

        {query.data?.children.map((child) => (
          <ChildSection key={child.childId} child={child} guardianVerified={query.data.verification.status === "verified"} />
        ))}

        <YouthProtectionRules />
        <p className="text-xs text-muted-foreground">
          Höchstarbeitszeit und Uhrzeit prüft die Plattform automatisch; den Schulunterricht und die
          Eignung der Tätigkeit prüfen Sie bei jeder Freigabe. Bei akuter Gefahr: Notruf 112. Beratung für
          Kinder und Jugendliche: „Nummer gegen Kummer“, 116 111.
        </p>
      </main>
    </div>
  );
}

function GuardianVerificationBlock({
  verification,
  onChanged,
}: {
  verification: { status: keyof typeof VERIFICATION_STATUS_LABEL; rejectedReason: string | null };
  onChanged: () => void;
}) {
  const needsUpload =
    verification.status === "not_started" ||
    verification.status === "rejected" ||
    verification.status === "reverification_required";
  return (
    <Card className="border-glass-border bg-glass backdrop-blur">
      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">Verifizierung Ihres Eltern-Kontos</p>
          <Badge variant={verification.status === "verified" ? "default" : "outline"}>
            {verification.status === "verified" ? "Verifizierung abgeschlossen" : VERIFICATION_STATUS_LABEL[verification.status]}
          </Badge>
        </div>
        {verification.status === "verified" && (
          <p className="text-xs text-muted-foreground">Identität geprüft · Alter geprüft</p>
        )}
        {verification.status === "rejected" && verification.rejectedReason && (
          <p className="text-sm text-destructive">Abgelehnt: {verification.rejectedReason}</p>
        )}
        {verification.status === "in_review" && (
          <p className="text-sm text-muted-foreground">Ihre Ausweiskopie wird geprüft. Wir melden uns per E-Mail.</p>
        )}
        {verification.status === "suspended" && (
          <p className="text-sm text-destructive">Ihr Konto ist gesperrt. Bitte wenden Sie sich an das GreenMatch-Team.</p>
        )}
        {needsUpload && (
          <>
            <p className="text-sm text-muted-foreground">
              Bevor Sie Ihrem Kind zustimmen oder Aufträge freigeben können, muss Ihre Identität und Ihr
              Alter geprüft werden.
            </p>
            <IdentityDocumentForm onSubmitted={onChanged} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ConsentBlock({ child, verified, onDone }: { child: GuardianChildOverview; verified: boolean; onDone: () => void }) {
  const confirmFn = useServerFn(confirmGuardianConsentFn);
  const [checked, setChecked] = useState(false);
  const confirm = useMutation({
    mutationFn: () => confirmFn({ data: { childId: child.childId } }),
    onSuccess: () => {
      toast.success("Einwilligung gespeichert.");
      onDone();
    },
    onError: (e) => toast.error(decisionError(e)),
  });
  if (child.consentGiven) return null;
  return (
    <Card className="border-amber-400/40 bg-glass backdrop-blur">
      <CardContent className="space-y-3 pt-5 text-sm">
        <p className="font-semibold">Einwilligung zur Nutzung durch {child.childName}</p>
        <p className="text-xs leading-relaxed">{GUARDIAN_CONSENT_TEXT}</p>
        {!verified && (
          <p className="text-xs text-amber-400">
            Die Einwilligung ist erst nach der Verifizierung Ihres Eltern-Kontos möglich.
          </p>
        )}
        <label className="flex items-start gap-3 text-xs">
          <Checkbox
            checked={checked}
            disabled={!verified}
            onCheckedChange={(v) => setChecked(v === true)}
            className="mt-0.5"
          />
          Ich bestätige die Verbindung zu {child.childName} und gebe die Einwilligung ab.
        </label>
        <Button disabled={!verified || !checked || confirm.isPending} onClick={() => confirm.mutate()}>
          {confirm.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
          Einwilligung abgeben
        </Button>
      </CardContent>
    </Card>
  );
}

function ChildSection({ child, guardianVerified }: { child: GuardianChildOverview; guardianVerified: boolean }) {
  const queryClient = useQueryClient();
  const pauseFn = useServerFn(setChildPausedFn);
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  const pause = useMutation({
    mutationFn: (paused: boolean) => pauseFn({ data: { childId: child.childId, paused } }),
    onSuccess: (_r, paused) => {
      toast.success(paused ? "Das Konto wurde pausiert." : "Das Konto ist wieder aktiv.");
      refresh();
    },
    onError: () => toast.error("Das hat nicht geklappt. Bitte versuchen Sie es erneut."),
  });

  function togglePause() {
    if (!child.paused) {
      const ok = window.confirm(
        `Konto von ${child.childName} pausieren? Ihr Kind kann dann keine Gebote abgeben und keine Aufträge annehmen, bis Sie es wieder aktivieren.`,
      );
      if (!ok) return;
    }
    pause.mutate(!child.paused);
  }

  const endFn = useServerFn(endGuardianLinkFn);
  const endLink = useMutation({
    mutationFn: () => endFn({ data: { childId: child.childId } }),
    onSuccess: () => {
      toast.success("Die Verknüpfung wurde beendet. Neue Aufträge sind für Ihr Kind gesperrt.");
      refresh();
    },
    onError: () => toast.error("Das hat nicht geklappt. Bitte versuchen Sie es erneut."),
  });
  function endLinkConfirm() {
    const ok = window.confirm(
      `Verknüpfung mit ${child.childName} beenden? Alle offenen und erteilten Freigaben erlöschen, ${child.childName} kann keine neuen Aufträge mehr annehmen.`,
    );
    if (ok) endLink.mutate();
  }

  const waiting = child.approvals.filter((a) => a.status === "pending");
  const history = child.approvals.filter((a) => a.status !== "pending");

  return (
    <section className="space-y-4">
      <Card className="border-glass-border bg-glass backdrop-blur">
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-brand text-2xl">{child.childName}</h2>
              {child.verifiedAt ? (
                <Badge variant="outline" className="gap-1 border-primary/40 text-primary">
                  <BadgeCheck className="size-3.5" />
                  Verifiziert
                </Badge>
              ) : (
                <Badge variant="outline" className="gap-1 border-amber-400/40 text-amber-400">
                  <Clock className="size-3.5" />
                  Verifizierung läuft
                </Badge>
              )}
              {child.paused && (
                <Badge variant="outline" className="gap-1 border-amber-400/40 text-amber-400">
                  <PauseCircle className="size-3.5" />
                  Pausiert
                </Badge>
              )}
              {child.suspended && (
                <Badge variant="destructive" className="gap-1">
                  <ShieldAlert className="size-3.5" />
                  Vom Team gesperrt
                </Badge>
              )}
            </div>
            <Button
              variant={child.paused ? "default" : "outline"}
              size="sm"
              className="gap-1.5"
              disabled={pause.isPending}
              onClick={togglePause}
            >
              {pause.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : child.paused ? (
                <PlayCircle className="size-4" />
              ) : (
                <PauseCircle className="size-4" />
              )}
              {child.paused ? "Konto wieder aktivieren" : "Konto pausieren"}
            </Button>
          </div>
          {child.paused && (
            <p className="text-xs text-muted-foreground">
              Neue Aufträge sind gerade nicht möglich. Entweder haben Sie das Konto pausiert, oder wir haben es nach einer
              Sicherheitsmeldung vorsorglich getan. Dann haben Sie von uns eine E-Mail bekommen. Bitte sprechen Sie mit
              Ihrem Kind, bevor Sie es wieder aktivieren.
            </p>
          )}
          {!child.verifiedAt && (
            <p className="text-xs text-muted-foreground">
              Ihr Kind ist erst nach der Prüfung der Unterlagen (Einverständniserklärung und
              Ausweis) durch unser Team freigeschaltet.
            </p>
          )}
        </CardContent>
      </Card>

      <ConsentBlock child={child} verified={guardianVerified} onDone={refresh} />

      <div className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Wartet auf Ihre Freigabe
        </h3>
        {waiting.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aktuell keine offenen Anfragen.</p>
        ) : (
          waiting.map((a) => <ApprovalCard key={a.requestId} item={a} child={child} onDone={refresh} />)
        )}
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Angebote und Gebote Ihres Kindes
        </h3>
        <p className="text-xs text-muted-foreground">
          Angebote, die {child.childName} einstellt, und Gebote auf Aufträge werden erst veröffentlicht bzw. abgegeben,
          wenn Sie zustimmen.
        </p>
        {child.offers.filter((o) => o.status === "pending").length === 0 ? (
          <p className="text-sm text-muted-foreground">Aktuell nichts zu prüfen.</p>
        ) : (
          child.offers
            .filter((o) => o.status === "pending")
            .map((o) => <OfferCard key={o.approvalId} item={o} onDone={refresh} />)
        )}
        {child.offers.filter((o) => o.status !== "pending").length > 0 && (
          <div className="space-y-3 pt-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bisher entschieden</h4>
            {child.offers
              .filter((o) => o.status !== "pending")
              .map((o) => (
                <OfferCard key={o.approvalId} item={o} onDone={refresh} />
              ))}
          </div>
        )}
      </div>
      <StandingApprovals child={child} onDone={refresh} />
      {child.openRequests.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Anfragen, bei denen noch Angaben fehlen
          </h3>
          {child.openRequests.map((r) => (
            <Card key={r.gigId} className="border-amber-400/30 bg-glass backdrop-blur">
              <CardContent className="space-y-1.5 pt-5 text-sm">
                <p className="font-medium">
                  {r.job.activity}: {r.job.title}
                </p>
                <p className="text-muted-foreground">
                  Auftraggeber: {r.job.customerName} · {r.job.when}
                </p>
                <p className="text-muted-foreground">
                  {r.missing.length > 0
                    ? `Sobald ${r.missing.join(" und ")} feststehen, bitten wir Sie hier um Ihre Freigabe.`
                    : "Wir senden Ihnen die Freigabe-Anfrage in Kürze zu."}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" className="text-destructive" disabled={endLink.isPending} onClick={endLinkConfirm}>
          Verknüpfung mit {child.childName} beenden
        </Button>
      </div>

      {history.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Bisherige Aufträge</h3>
          {history.map((a) => (
            <ApprovalCard key={a.requestId} item={a} child={child} onDone={refresh} />
          ))}
        </div>
      )}
    </section>
  );
}

const STATUS_LABEL: Record<GuardianApprovalItem["status"], string> = {
  pending: "Wartet auf Freigabe",
  approved: "Freigegeben",
  declined: "Nicht freigegeben",
  expired: "Abgelaufen",
};

function ApprovalCard({
  item,
  child,
  onDone,
}: {
  item: GuardianApprovalItem;
  child: GuardianChildOverview;
  onDone: () => void;
}) {
  const decideFn = useServerFn(decideJobAsGuardian);
  const { request: focusId, aktion } = Route.useSearch();
  const focused = focusId === item.requestId;
  const standingFn = useServerFn(setStandingApprovalFn);
  const [confirmed, setConfirmed] = useState(false);
  const [remember, setRemember] = useState<RememberValue>("none");
  const needsAck = requiresParentAcknowledgement(item.job.serviceType);
  const hasCustomerStanding = child.standing.some((st) => st.scope === "customer" && st.customerId === item.job.customerId);
  const alwaysAllow = useMutation({
    mutationFn: () =>
      standingFn({ data: { childId: child.childId, customerId: item.job.customerId, acknowledgesRisky: needsAck } }),
    onSuccess: () => {
      toast.success(`Für ${item.job.customerName} gilt jetzt: immer erlauben.`);
      onDone();
    },
    onError: (e) => toast.error(decisionError(e)),
  });
  const decide = useMutation({
    // Tätigkeiten mit erhöhtem Risiko: Der Klick auf "Trotzdem erlauben" ist die ausdrückliche Bestätigung der Bedingungen.
    mutationFn: (decision: "approve" | "decline" | "revoke") =>
      decideFn({
        data: {
          requestId: item.requestId,
          decision,
          activityChecked: decision === "approve" && needsAck,
          remember: decision === "approve" ? remember : undefined,
        },
      }),
    onSuccess: (_r, decision) => {
      toast.success(
        decision === "approve" ? "Auftrag freigegeben." : decision === "decline" ? "Nicht freigegeben." : "Freigabe zurückgezogen.",
      );
      onDone();
    },
    onError: (e) => {
      toast.error(decisionError(e));
      onDone();
    },
  });

  const { job } = item;
  const started = job.gigStatus === "in_progress" || job.gigStatus === "completed";

  return (
    <Card
      id={`request-${item.requestId}`}
      className={`bg-glass backdrop-blur ${focused ? "border-primary ring-2 ring-primary/40" : "border-glass-border"}`}
    >
      <CardContent className="space-y-4 pt-5">
        {focused && aktion && (
          <p className="rounded-lg bg-primary/10 p-2 text-xs">
            {aktion === "melden"
              ? "Zum Melden nutzen Sie unten „Melden“."
              : "Bitte prüfen Sie die Angaben. Erst Ihr Klick auf den Button unten gilt als Entscheidung."}
          </p>
        )}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="font-semibold">{job.title}</p>
          <Badge variant="outline">{STATUS_LABEL[item.status]}</Badge>
        </div>

        <dl className="divide-y divide-glass-border text-sm">
          <Row label="Art der Tätigkeit" value={job.activity} />
          {job.description && <Row label="Beschreibung" value={job.description} />}
          <Row label="Datum" value={job.dateLabel} />
          <Row label="Beginn" value={job.startLabel} />
          <Row label="Ende" value={job.endLabel} />
          <Row label="Dauer" value={job.durationLabel} />
          <Row label="Ort" value={job.location} />
          <Row
            label="Auftraggeber"
            value={`${job.customerName} · ${job.customerVerified ? "Identität geprüft" : "nicht verifiziert"}`}
          />
          <Row
            label="Vergütung"
            value={
              job.priceCents > 0
                ? (job.priceCents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" })
                : "nicht angegeben"
            }
          />
          <Row label="Erkennbare Risiken" value={job.risks} />
        </dl>
        <p className="text-xs text-muted-foreground">
          Keine Reaktion gilt nicht als Zustimmung. Ändern sich Ort, Zeit, Tätigkeit, Auftraggeber oder andere
          wesentliche Bedingungen, ist eine neue Zustimmung nötig. Ihr Kind kann den Auftrag jederzeit abbrechen.
          Bei akuter Gefahr: Notruf 112.
        </p>

        {item.status === "pending" && (
          <div className="space-y-3">
            <label className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              Ich habe Ort, Zeit, Auftraggeber und Tätigkeit geprüft und gebe diesen Auftrag für{" "}
              {child.childName} frei.
            </label>
            <RememberChoice
              name={`remember-${item.requestId}`}
              value={remember}
              onChange={setRemember}
              customerName={job.customerName}
              risky={needsAck}
            />
            {needsAck ? (
              <ActivityInfoBanner serviceType={job.serviceType}>
                <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                  <Button disabled={!confirmed || decide.isPending} onClick={() => decide.mutate("approve")}>
                    {decide.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                    {ACTIVITY_BANNERS.heckenschnitt.allowButton}
                  </Button>
                  <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate("decline")}>
                    {ACTIVITY_BANNERS.heckenschnitt.declineButton}
                  </Button>
                </div>
                {!confirmed && <p className="text-xs text-muted-foreground">{ACTIVITY_BANNERS.heckenschnitt.needsCheckHint}</p>}
              </ActivityInfoBanner>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button disabled={!confirmed || decide.isPending} onClick={() => decide.mutate("approve")}>
                  {decide.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                  Auftrag freigeben
                </Button>
                <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate("decline")}>
                  Nicht freigeben
                </Button>
              </div>
            )}
          </div>
        )}

        {item.status === "approved" && !started && (
          <Button variant="outline" size="sm" disabled={decide.isPending} onClick={() => decide.mutate("revoke")}>
            Freigabe zurückziehen
          </Button>
        )}
        {item.status === "approved" && !hasCustomerStanding && (
          <div className="rounded-lg border border-glass-border p-3 text-sm">
            <p className="font-medium">Müssen Sie bei {job.customerName} jedes Mal neu freigeben?</p>
            <p className="mb-2 text-xs text-muted-foreground">
              Sie können {job.customerName} dauerhaft erlauben, Aufträge für {child.childName} zu vergeben. Sie werden dann nur noch
              per E-Mail informiert und können es jederzeit widerrufen.
              {needsAck ? " Gilt auch für Tätigkeiten mit erhöhtem Risiko wie diese, unter denselben Bedingungen." : ""}
            </p>
            <Button size="sm" variant="outline" disabled={alwaysAllow.isPending} onClick={() => alwaysAllow.mutate()}>
              {alwaysAllow.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Für diesen Auftraggeber immer erlauben
            </Button>
          </div>
        )}

        <div className="border-t border-glass-border pt-3">
          <p className="mb-2 text-xs text-muted-foreground">Sicherheit: Auftraggeber</p>
          <SafetyActions
            userId={job.customerId}
            userName={job.customerName}
            gigId={job.gigId}
            onBehalfOfChildId={child.childId}
            blockedOverride={child.blockedUserIds.includes(job.customerId)}
            onChanged={onDone}
          />
        </div>
      </CardContent>
    </Card>
  );
}

const OFFER_STATUS_LABEL: Record<GuardianOfferItem["status"], string> = {
  pending: "Wartet auf Freigabe",
  approved: "Freigegeben",
  declined: "Nicht freigegeben",
  expired: "Abgelaufen",
};

function OfferCard({ item, onDone }: { item: GuardianOfferItem; onDone: () => void }) {
  const decideFn = useServerFn(decideOfferAsGuardianFn);
  const { angebot } = Route.useSearch();
  const focused = angebot === item.approvalId;
  const [confirmed, setConfirmed] = useState(false);
  const [remember, setRemember] = useState<RememberValue>("none");
  const needsAck = requiresParentAcknowledgement(item.serviceType);
  const decide = useMutation({
    // Tätigkeiten mit erhöhtem Risiko: Der Klick auf "Trotzdem erlauben" ist die ausdrückliche Bestätigung der Bedingungen.
    mutationFn: (decision: "approve" | "decline" | "revoke") =>
      decideFn({
        data: {
          approvalId: item.approvalId,
          decision,
          activityChecked: decision === "approve" && needsAck,
          remember: decision === "approve" && item.kind === "bid" ? remember : undefined,
        },
      }),
    onSuccess: (_r, decision) => {
      toast.success(
        decision === "approve"
          ? item.kind === "bid"
            ? "Gebot freigegeben und abgegeben."
            : "Angebot freigegeben und veröffentlicht."
          : decision === "decline"
            ? "Nicht freigegeben."
            : "Freigabe zurückgezogen.",
      );
      onDone();
    },
    onError: (e) => {
      toast.error(decisionError(e));
      onDone();
    },
  });

  return (
    <Card
      id={`offer-${item.approvalId}`}
      className={`bg-glass backdrop-blur ${focused ? "border-primary ring-2 ring-primary/40" : "border-glass-border"}`}
    >
      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {item.kind === "bid" ? "Gebot auf einen Auftrag" : "Eigenes Angebot"}
            </p>
            <p className="font-semibold">{item.title}</p>
          </div>
          <Badge variant="outline">{OFFER_STATUS_LABEL[item.status]}</Badge>
        </div>

        <dl className="divide-y divide-glass-border text-sm">
          <Row label="Art der Tätigkeit" value={item.activity || "—"} />
          {item.description && <Row label="Beschreibung" value={item.description} />}
          <Row label={item.kind === "bid" ? "Gebotener Preis" : "Preis"} value={item.priceLabel} />
          {item.location && <Row label="Ort" value={item.location} />}
          {item.when && <Row label="Termin" value={item.when} />}
          {item.customerName && (
            <Row
              label="Auftraggeber"
              value={`${item.customerName} · ${item.customerVerified ? "Identität geprüft" : "nicht verifiziert"}`}
            />
          )}
          {item.message && <Row label="Nachricht Ihres Kindes" value={item.message} />}
          {item.photoCount > 0 && <Row label="Fotos" value={`${item.photoCount} Foto(s) im Angebot`} />}
        </dl>

        {item.status === "pending" && (
          <div className="space-y-3">
            <label className="flex items-start gap-3 text-sm">
              <Checkbox checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} className="mt-0.5" />
              <span>
                Ich habe die Angaben gemeinsam mit meinem Kind geprüft und stimme
                {item.kind === "bid" ? " dem Gebot " : " dem Angebot "}zu.
              </span>
            </label>
            {item.kind === "bid" && (
              <RememberChoice
                name={`remember-${item.approvalId}`}
                value={remember}
                onChange={setRemember}
                customerName={item.customerName}
                risky={needsAck}
              />
            )}
            {needsAck ? (
              <ActivityInfoBanner serviceType={item.serviceType}>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button disabled={!confirmed || decide.isPending} onClick={() => decide.mutate("approve")}>
                    {decide.isPending ? <Loader2 className="size-4 animate-spin" /> : ACTIVITY_BANNERS.heckenschnitt.allowButton}
                  </Button>
                  <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate("decline")}>
                    {ACTIVITY_BANNERS.heckenschnitt.declineButton}
                  </Button>
                </div>
                {!confirmed && <p className="text-xs text-muted-foreground">{ACTIVITY_BANNERS.heckenschnitt.needsCheckHint}</p>}
              </ActivityInfoBanner>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button disabled={!confirmed || decide.isPending} onClick={() => decide.mutate("approve")}>
                  {decide.isPending ? <Loader2 className="size-4 animate-spin" /> : item.kind === "bid" ? "Gebot freigeben" : "Angebot freigeben"}
                </Button>
                <Button variant="outline" disabled={decide.isPending} onClick={() => decide.mutate("decline")}>
                  Nicht freigeben
                </Button>
              </div>
            )}
          </div>
        )}
        {item.autoReason && (
          <p className="rounded-lg bg-primary/10 p-2 text-xs">
            <span className="font-medium">Automatisch freigegeben.</span> {item.autoReason}
          </p>
        )}
        {item.status === "approved" && item.kind === "listing" && (
          <Button variant="outline" size="sm" disabled={decide.isPending} onClick={() => decide.mutate("revoke")}>
            Freigabe zurückziehen (Angebot wird offline genommen)
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

/** Dauerfreigaben: bei diesen Aufträgen/Auftraggebern wird nicht mehr nachgefragt. Jederzeit widerrufbar. */
function StandingApprovals({ child, onDone }: { child: GuardianChildOverview; onDone: () => void }) {
  const revokeFn = useServerFn(revokeStandingApprovalFn);
  const setFn = useServerFn(setStandingApprovalFn);
  const revoke = useMutation({
    mutationFn: (id: string) => revokeFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Dauerfreigabe widerrufen. Sie werden wieder wie gewohnt gefragt.");
      onDone();
    },
    onError: (e) => toast.error(decisionError(e)),
  });
  const toggleRisky = useMutation({
    mutationFn: (v: { customerId: string; acknowledgesRisky: boolean }) => setFn({ data: { childId: child.childId, ...v } }),
    onSuccess: onDone,
    onError: (e) => toast.error(decisionError(e)),
  });

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Dauerfreigaben</h3>
      <p className="text-xs text-muted-foreground">
        Hier legen Sie fest, wo Sie nicht mehr gefragt werden möchten. Sie bekommen dann nur eine Info-Mail. Uhrzeit-
        und Dauer-Regeln (08:00–18:00 Uhr, höchstens 2 Stunden) sowie gesperrte Tätigkeiten gelten immer weiter.
      </p>
      {child.standing.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Keine Dauerfreigaben. Sie können sie bei einer Freigabe wählen („Wie soll es weitergehen?“) oder bei einem
          freigegebenen Auftrag („Für diesen Auftraggeber immer erlauben“).
        </p>
      ) : (
        child.standing.map((st) => (
          <Card key={st.id} className="border-glass-border bg-glass backdrop-blur">
            <CardContent className="flex flex-col gap-3 pt-5 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="font-medium">
                  {st.scope === "customer"
                    ? `${st.customerName ?? "Auftraggeber"}: immer erlauben`
                    : `Auftrag „${st.gigTitle ?? "Auftrag"}“: nicht mehr fragen`}
                </p>
                <p className="text-xs text-muted-foreground">
                  Seit {new Date(st.createdAt).toLocaleDateString("de-DE")}
                  {st.acknowledgesRisky ? " · inkl. Tätigkeiten mit erhöhtem Risiko (z. B. Heckenschnitt)" : ""}
                </p>
                {st.scope === "customer" && st.customerId && (
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={st.acknowledgesRisky}
                      disabled={toggleRisky.isPending}
                      onChange={(e) => toggleRisky.mutate({ customerId: st.customerId!, acknowledgesRisky: e.target.checked })}
                    />
                    Auch Tätigkeiten mit erhöhtem Risiko einschließen (Heckenschnitt, Gartenumgestaltung, Bewässerung)
                  </label>
                )}
              </div>
              <Button variant="outline" size="sm" disabled={revoke.isPending} onClick={() => revoke.mutate(st.id)}>
                Widerrufen
              </Button>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
      <dt className="w-40 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
