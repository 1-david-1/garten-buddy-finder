import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { authErrorText } from "@/lib/auth-errors";
import { useI18n } from "@/lib/i18n";
import { secondStepDone } from "@/lib/second-step";

const CODE_LENGTH = 6;

async function listFactors() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return data;
}

async function removeFactor(factorId: string) {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw error;
}

/** Beginnt die Einrichtung. Angefangene, nie bestätigte Geräte räumt sie weg, Supabase lässt nur wenige zu. */
async function startSetup() {
  for (const old of (await listFactors()).all.filter(
    (f) => f.status !== "verified",
  ))
    await removeFactor(old.id);
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "GreenMatch",
    // Muss je Konto einmalig sein
    friendlyName: `GreenMatch ${new Date().toISOString()}`,
  });
  if (error) throw error;
  // Supabase liefert das Bild unverschlüsselt als data-Adresse. Zeichen wie # würden es dort abschneiden.
  const svg = data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, "");
  return {
    id: data.id,
    secret: data.totp.secret,
    qr: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  };
}

/** Danach steht die Anmeldung auf aal2, useAuth() erfährt es von selbst. */
async function confirmCode(factorId: string, code: string) {
  const { error } = await supabase.auth.mfa.challengeAndVerify({
    factorId,
    code,
  });
  if (error) throw error;
}

function CodeForm({
  disabled = false,
  onCode,
}: {
  disabled?: boolean;
  onCode: (code: string) => Promise<void>;
}) {
  const { t, tm } = useI18n();
  const id = useId();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (value: string) => {
    if (busy || disabled || value.length < CODE_LENGTH) return;
    setBusy(true);
    setError(null);
    try {
      await onCode(value);
    } catch (err) {
      setCode("");
      setError(authErrorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="space-y-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void submit(code);
      }}
    >
      <Label htmlFor={id}>{t("app.secondStep.codeLabel")}</Label>
      <InputOTP
        id={id}
        maxLength={CODE_LENGTH}
        pattern="^[0-9]*$"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={code}
        // Während der Prüfung nicht sperren: Das Feld verlöre sonst den Fokus und man müsste es neu antippen.
        disabled={disabled}
        onChange={(value: string) => {
          if (!busy) setCode(value);
        }}
        onComplete={(value: string) => void submit(value)}
      >
        <InputOTPGroup>
          {Array.from({ length: CODE_LENGTH }, (_, i) => (
            <InputOTPSlot
              key={i}
              index={i}
              className="size-12 bg-card text-xl"
            />
          ))}
        </InputOTPGroup>
      </InputOTP>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {tm(error)}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={busy || disabled || code.length < CODE_LENGTH}
      >
        {busy ? t("common.loading") : t("app.secondStep.confirm")}
      </Button>
    </form>
  );
}

/** Fragt den Code eines schon eingerichteten Geräts ab. */
export function SecondStepCode() {
  const { t } = useI18n();
  return (
    <div className="space-y-5">
      <CodeForm
        onCode={async (code) => {
          let problem: unknown = new Error("mfa_factor_not_found");
          for (const factor of (await listFactors()).totp) {
            try {
              return await confirmCode(factor.id, code);
            } catch (err) {
              problem = err;
            }
          }
          throw problem;
        }}
      />
      <p className="text-sm text-muted-foreground">
        {t("app.secondStep.lost")}
      </p>
    </div>
  );
}

/** QR-Code, Notfallschlüssel und erster Code. Alle anderen Geräte des Kontos gelten danach nicht mehr. */
function SecondStepSetup({
  startLabel,
  onDone,
}: {
  startLabel: string;
  onDone?: () => void;
}) {
  const { t, tm } = useI18n();
  const id = useId();
  const [setup, setSetup] = useState<Awaited<
    ReturnType<typeof startSetup>
  > | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      setSetup(await startSetup());
    } catch (err) {
      setError(authErrorText(err));
    } finally {
      setBusy(false);
    }
  };
  const finish = async (code: string) => {
    await confirmCode(setup!.id, code);
    try {
      for (const old of (await listFactors()).all.filter(
        (f) => f.id !== setup!.id,
      ))
        await removeFactor(old.id);
      toast.success(t("app.secondStep.done"));
    } catch {
      toast.error(t("app.secondStep.oldStillValid"));
    }
    onDone?.();
  };

  if (!setup) {
    return (
      <div className="space-y-3">
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {tm(error)}
          </p>
        )}
        <Button
          size="lg"
          className="w-full"
          disabled={busy}
          onClick={() => void start()}
        >
          {busy ? t("common.loading") : startLabel}
        </Button>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm">{t("app.secondStep.scan")}</p>
        <img
          src={setup.qr}
          alt={t("app.secondStep.qrAlt")}
          className="mt-3 size-48 rounded-md bg-white p-2"
        />
      </div>
      <div className="rounded-md border border-border bg-card p-4">
        <h2 className="text-sm font-semibold">
          {t("app.secondStep.keyTitle")}
        </h2>
        <p className="mt-2 select-all break-all font-mono text-base">
          {setup.secret}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("app.secondStep.keyText")}
        </p>
        <div className="mt-3 flex min-h-11 items-center gap-3">
          <Checkbox
            id={id}
            checked={saved}
            onCheckedChange={(on) => setSaved(on === true)}
          />
          <Label htmlFor={id}>{t("app.secondStep.keySaved")}</Label>
        </div>
      </div>
      <CodeForm disabled={!saved} onCode={finish} />
    </div>
  );
}

/**
 * Steht vor dem Admin-Bereich. Beim ersten Mal wird eingerichtet, danach nur der Code abgefragt.
 * Reine Anzeige: Server und Datenbank geben ohne zweiten Schritt ohnehin nichts heraus.
 */
export function AdminSecondStep({
  hasOtherRole,
  children,
}: {
  hasOtherRole: boolean;
  children: ReactNode;
}) {
  const { t, tm } = useI18n();
  const { session, loading, signOut } = useAuth();
  const done = secondStepDone(session?.access_token);
  const factors = useQuery({
    queryKey: ["second-step", session?.user.id],
    queryFn: async () => (await listFactors()).totp.length,
    enabled: !!session && !done,
    // Ein Wechsel zur Authenticator-App und zurück darf die Einrichtung nicht unterbrechen.
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
  if (done) return <>{children}</>;

  return (
    <AuthLayout progress={0}>
      <h1 className="font-brand text-4xl">{t("app.secondStep.title")}</h1>
      <div className="mt-6 space-y-6">
        {factors.isLoadingError ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">
              {tm(authErrorText(factors.error))}
            </p>
            <Button onClick={() => void factors.refetch()}>
              {t("app.secondStep.retry")}
            </Button>
          </div>
        ) : loading || factors.data === undefined ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : factors.data > 0 ? (
          <SecondStepCode />
        ) : (
          <>
            <p className="text-sm">{t("app.secondStep.intro")}</p>
            <SecondStepSetup startLabel={t("app.secondStep.start")} />
          </>
        )}
        <div className="flex flex-col gap-2">
          {hasOtherRole && (
            <Button asChild variant="outline">
              <Link to="/dashboard">{t("app.secondStep.withoutAdmin")}</Link>
            </Button>
          )}
          <Button variant="ghost" onClick={() => void signOut()}>
            {t("app.common.signOut")}
          </Button>
        </div>
      </div>
    </AuthLayout>
  );
}

/** Einstellungen der Admin-Zentrale: auf ein anderes Handy wechseln. */
export function SecondStepCard() {
  const { t } = useI18n();
  const [round, setRound] = useState(0);
  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-brand text-xl">
          <ShieldCheck aria-hidden className="size-5" />
          {t("app.secondStep.title")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {t("app.secondStep.changeNote")}
        </p>
      </CardHeader>
      <CardContent className="max-w-md">
        <SecondStepSetup
          key={round}
          startLabel={t("app.secondStep.change")}
          onDone={() => setRound(round + 1)}
        />
      </CardContent>
    </Card>
  );
}
