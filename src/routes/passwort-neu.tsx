import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AuthLayout } from "@/components/auth/auth-layout";
import { SecondStepCode } from "@/components/auth/second-step";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/password-input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { startPage } from "@/lib/start-page";
import { useI18n } from "@/lib/i18n";
import { authErrorText, MIN_PASSWORD_LENGTH } from "@/lib/auth-errors";
import { hasSecondFactor, secondStepDone } from "@/lib/second-step";

export const Route = createFileRoute("/passwort-neu")({
  ssr: false,
  head: () => ({ meta: [{ title: "Neues Passwort · GreenMatch" }, { name: "robots", content: "noindex" }] }),
  component: NewPasswordPage,
});

/** Ziel des Links aus der E-Mail „Passwort vergessen“. Der Link meldet an, hier wird das neue Passwort gesetzt. */
function NewPasswordPage() {
  const { t, tm } = useI18n();
  const { user, session, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.title = `${t("auth.newPassword.title")} · GreenMatch`;
  }, [t]);

  // Unsere Mail-Vorlage (docs/anmeldung) verlinkt direkt hierher und gibt den Einmal-Code als token_hash mit.
  const [checking, setChecking] = useState(() => new URLSearchParams(window.location.search).has("token_hash"));
  const [heldCode, setHeldCode] = useState<string | null>(null);
  // Supabase wirft bei einem verbrauchten Link nicht, sondern meldet den Fehler. Wer schon angemeldet war, käme sonst ins Formular für das
  // falsche Konto.
  const [expired, setExpired] = useState(false);
  const started = useRef(false);
  const redeem = (token_hash: string) => {
    setHeldCode(null);
    setChecking(true);
    supabase.auth
      .verifyOtp({ type: "recovery", token_hash })
      .then(({ error }) => setExpired(!!error))
      .catch(() => setExpired(true))
      .finally(() => setChecking(false));
  };
  useEffect(() => {
    const token_hash = new URLSearchParams(window.location.search).get("token_hash");
    // Der Code gilt nur einmal, deshalb nie doppelt einlösen und danach aus der Adresse nehmen.
    if (!token_hash || loading || started.current) return;
    started.current = true;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    if (user) {
      // Der Link wechselt womöglich das Konto. Wer schon angemeldet ist, muss das bestätigen (ein fremder Link
      // könnte sonst unbemerkt in ein anderes Konto führen).
      setHeldCode(token_hash);
      setChecking(false);
    } else {
      redeem(token_hash);
    }
  }, [loading, user]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== repeat) return setError("Die beiden Passwörter sind nicht gleich.");
    setSaving(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      toast.success(t("auth.newPassword.saved"));
      navigate({ to: startPage(user), replace: true });
    } catch (err) {
      setError(authErrorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthLayout progress={[password, repeat].filter(Boolean).length / 2}>
        <h1 className="font-brand text-4xl">{t("auth.newPassword.title")}</h1>
        {loading || checking ? (
          <p className="mt-6 text-sm text-muted-foreground">{t("auth.newPassword.loading")}</p>
        ) : heldCode ? (
          <div className="mt-6 space-y-4 text-sm">
            <p>{t("auth.newPassword.switch", { email: user?.email ?? "" })}</p>
            <Button onClick={() => redeem(heldCode)}>{t("auth.newPassword.switchConfirm")}</Button>
          </div>
        ) : !user || expired ? (
          <div className="mt-6 space-y-4 text-sm">
            <p>{t("auth.newPassword.expired")}</p>
            <Button asChild>
              <Link to="/auth" search={{ mode: "reset" }}>
                {t("auth.newPassword.newLink")}
              </Link>
            </Button>
          </div>
        ) : hasSecondFactor(user) && !secondStepDone(session?.access_token) ? (
          <div className="mt-6 space-y-5">
            <p className="text-sm">{t("app.secondStep.passwordFirst")}</p>
            <SecondStepCode />
          </div>
        ) : (
          <form
            onSubmit={onSubmit}
            className="mt-6 space-y-5"
          >
            <p className="text-sm text-muted-foreground">{t("auth.newPassword.account", { email: user.email ?? "" })}</p>
            <div>
              <Label htmlFor="new-password">{t("auth.newPassword.title")}</Label>
              <PasswordInput
                id="new-password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 [&_input]:h-12"
              />
              <p className="mt-1 text-sm text-muted-foreground">{t("auth.newPassword.min", { count: MIN_PASSWORD_LENGTH })}</p>
            </div>
            <div>
              <Label htmlFor="repeat-password">{t("auth.newPassword.repeat")}</Label>
              <PasswordInput
                id="repeat-password"
                required
                autoComplete="new-password"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
                className="mt-1.5 [&_input]:h-12"
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {tm(error)}
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={saving}>
              {t("auth.newPassword.save")}
            </Button>
          </form>
        )}
    </AuthLayout>
  );
}
