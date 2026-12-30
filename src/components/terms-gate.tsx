import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";
import { OPERATOR } from "@/lib/operator";
import { acceptConsent, getMyConsents } from "@/lib/consents.functions";
import { useI18n } from "@/lib/i18n";

const KEY = ["my-consents"] as const;

/**
 * Fragt jede angemeldete Person einmal je Fassung nach der Zustimmung zu den Nutzungsbedingungen. Deckt alle Wege ab
 * (E-Mail, Google, Eltern-Einladung, bestehende Konten). Die Zustimmung wird mit Textversion und Zeitpunkt gespeichert.
 * Lässt sich der Stand nicht laden, blockiert die Abfrage nicht.
 */
export function TermsGate({ children }: { children: ReactNode }) {
  const { t, tm } = useI18n();
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  const getFn = useServerFn(getMyConsents);
  const acceptFn = useServerFn(acceptConsent);
  const [checked, setChecked] = useState(false);
  const { data } = useQuery({ queryKey: KEY, queryFn: () => getFn(), staleTime: Infinity });

  const accept = useMutation({
    mutationFn: () => acceptFn({ data: { kind: "terms_of_use" } }),
    onSuccess: () => queryClient.setQueryData(KEY, (old: typeof data) => old && { ...old, termsAccepted: true }),
    onError: () => toast.error(t("app.common.thatDidntWorkPleaseTry")),
  });

  if (!data || data.termsAccepted) return <>{children}</>;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-lg space-y-5">
        <h1 className="font-brand text-3xl">{t("app.termsGate.beforeYouStart")}</h1>
        <p lang="de" className="text-sm leading-relaxed">Das Wichtigste aus unseren Nutzungsbedingungen:</p>
        <ul lang="de" className="list-disc space-y-2 pl-5 text-sm leading-relaxed">
          <li>Den Auftrag schließt ihr direkt miteinander. GreenMatch ist nicht Arbeitgeber und nicht Vertragspartner.</li>
          <li>Bezahlt wird direkt untereinander. GreenMatch verwahrt kein Geld.</li>
          <li>Für Helfer unter 18 gelten feste Grenzen, auch wenn alle Beteiligten einverstanden sind.</li>
          <li>GreenMatch bietet keine Versicherung an. Klärt vorher, welche Haftpflicht greift.</li>
        </ul>
        <div className="flex items-start gap-3">
          <Checkbox
            id="terms-accept"
            checked={checked}
            onCheckedChange={(v) => setChecked(v === true)}
            className="mt-0.5"
          />
          <Label lang="de" htmlFor="terms-accept" className="text-sm font-normal leading-relaxed">
            Ich stimme den{" "}
            <Link to="/nutzungsbedingungen" target="_blank" className="text-primary underline">
              Nutzungsbedingungen
            </Link>{" "}
            zu. Bin ich unter 18, sind meine Eltern einverstanden.
          </Label>
        </div>
        <p className="text-xs text-muted-foreground">
          {tm("Wie wir mit deinen Daten umgehen, steht in der")}{" "}
          <Link to="/datenschutz" target="_blank" className="underline">
            {t("app.common.privacyPolicy")}
          </Link>
          {tm(". Du möchtest nicht zustimmen? Schreib an")}{" "}
          <a href={`mailto:${OPERATOR.email}`} className="underline">
            {OPERATOR.email}
          </a>
          {tm(", wir schließen laufende Aufträge mit dir ab oder löschen dein Konto.")}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!checked || accept.isPending} onClick={() => accept.mutate()}>
            {accept.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            {t("app.termsGate.agreeAndContinue")}
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              await signOut();
              window.location.href = "/";
            }}
          >
            {t("app.common.signOut")}
          </Button>
        </div>
      </div>
    </main>
  );
}
