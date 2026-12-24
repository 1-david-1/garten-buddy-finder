import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { checkName } from "@/lib/sanitize";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAppStatus } from "@/lib/app-status.functions";
import { authErrorText, MIN_PASSWORD_LENGTH } from "@/lib/auth-errors";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { SiteNav } from "@/components/site-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Anmelden · GreenMatch" }] }),
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    mode?: "signin" | "signup" | "reset";
    role?: "helper" | "customer" | "guardian";
    invite?: string;
  } => ({
    mode: search.mode === "signup" || search.mode === "reset" ? search.mode : undefined,
    role:
      search.role === "helper" || search.role === "customer" || search.role === "guardian"
        ? search.role
        : undefined,
    // Einladungslink der Eltern (Eltern-Konto): danach geht es zurück zur Einladung.
    invite:
      typeof search.invite === "string" && /^[a-f0-9]{64}$/.test(search.invite)
        ? search.invite
        : undefined,
  }),
  component: AuthPage,
});

function AuthPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { mode: initialMode, role: initialRole, invite } = Route.useSearch();
  // Kommt jemand von der Startseite mit vorgewählter Rolle, geht es direkt zur Registrierung.
  const [mode, setMode] = useState<"signin" | "signup" | "reset">(
    initialMode === "reset" ? "reset" : initialMode === "signup" || initialRole ? "signup" : "signin",
  );
  const statusFn = useServerFn(getAppStatus);
  const status = useQuery({ queryKey: ["app-status"], queryFn: () => statusFn(), staleTime: 60_000 });
  // Eingeladene Eltern dürfen sich auch bei geschlossener Registrierung anmelden (prüft die Datenbank).
  const signupClosed = status.data?.registrationEnabled === false && !invite;
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"helper" | "customer" | "guardian" | null>(initialRole ?? null);
  const isGuardianSignup = role === "guardian";
  const afterAuthUrl = invite ? `/eltern-einladung/${invite}` : "/dashboard";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    if (invite) navigate({ to: "/eltern-einladung/$token", params: { token: invite } });
    else navigate({ to: "/dashboard" });
  }, [user, navigate, invite]);

  // Kommt jemand von Google oder aus einer E-Mail mit einem Fehler zurück, steht der Grund hinter dem #.
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
    const code = params.get("error_code") ?? params.get("error");
    if (code) setError(authErrorText({ code, message: params.get("error_description") ?? "" }));
  }, []);

  const switchMode = (next: "signin" | "signup" | "reset") => {
    setMode(next);
    setError(null);
    setSuccessMessage(null);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMessage(null);
    try {
      if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/passwort-neu`,
        });
        if (error) throw error;
        // Bewusst gleich, egal ob es das Konto gibt: Sonst ließe sich abfragen, wer angemeldet ist.
        setSuccessMessage(t("auth.reset.sent"));
      } else if (mode === "signup") {
        if (!fullName.trim()) throw new Error("Bitte gib deinen Namen an.");
        // Nur ein echter Name: keine Sonderzeichen, kein HTML/Code, keine Web-Adressen (XSS-Schutz)
        const nameCheck = checkName(fullName, "displayName");
        if (!nameCheck.ok) {
          setError(nameCheck.error);
          return;
        }
        if (!role) throw new Error("Bitte wähle, ob du helfen oder Hilfe finden möchtest.");
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin + afterAuthUrl,
            data: { full_name: nameCheck.value, signup_role: role },
          },
        });
        if (error) throw error;

        // When email confirmations are enabled Supabase may return a user
        // with an empty identities array instead of an error when the email
        // is already taken (to prevent enumeration). Detect that case.
        if (data.user && data.user.identities && data.user.identities.length === 0) {
          throw { code: "user_already_exists" };
        }

        if (data.user && !data.session) {
          setSuccessMessage(
            "Fast geschafft! Wir haben dir eine E-Mail geschickt. Bitte klicke auf den Link darin, um dein Konto zu bestätigen. Schau auch im Spam-Ordner nach.",
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      setError(authErrorText(err));
    } finally {
      setLoading(false);
    }
  };

  const onGoogle = async () => {
    setError(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: window.location.origin + afterAuthUrl },
      });
      if (error) throw error;
    } catch (err) {
      setError(authErrorText(err));
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      <div className="mx-auto flex max-w-md flex-col px-4 py-16">
        <h1 className="font-brand text-3xl">
          {t(`auth.title.${mode}`)}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t(`auth.subtitle.${mode}`)}
        </p>

        <form
          onSubmit={onSubmit}
          className="mt-8 space-y-4 rounded-2xl border border-glass-border bg-glass p-6 backdrop-blur"
        >
          {mode === "signup" && signupClosed && (
            <p role="status" className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-sm">
              {t("auth.closed")}
            </p>
          )}
          {mode === "signup" && (
            <div>
              <Label htmlFor="fullName">{t("auth.fullName")}</Label>
              <Input
                id="fullName"
                type="text"
                required
                maxLength={60}
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1"
              />
            </div>
          )}
          {mode === "signup" && isGuardianSignup && (
            <p className="rounded-lg border border-primary/30 bg-primary/10 p-3 text-xs">
              Du legst ein <strong>Eltern-Konto</strong> an. Damit gibst du Aufträge deines Kindes frei
              und siehst alle Auftragsdaten. Bitte bestätige danach deine E-Mail-Adresse.
            </p>
          )}
          {mode === "signup" && !isGuardianSignup && (
            <div>
              <Label>{t("auth.role")}</Label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <RoleOption
                  active={role === "helper"}
                  onClick={() => setRole("helper")}
                  label={t("auth.role.helper")}
                />
                <RoleOption
                  active={role === "customer"}
                  onClick={() => setRole("customer")}
                  label={t("auth.role.customer")}
                />
              </div>
              {role === "helper" && (
                <p className="mt-2 text-xs text-muted-foreground">{t("auth.hint.helper")}</p>
              )}
            </div>
          )}
          <div>
            <Label htmlFor="email">{t("auth.email")}</Label>
            <Input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1"
            />
          </div>
          {mode !== "reset" && (
            <div>
              <Label htmlFor="password">{t("auth.password")}</Label>
              <Input
                id="password"
                type="password"
                required
                // Nur bei neuen Konten: Wer noch ein kürzeres Passwort hat, muss sich weiter anmelden können.
                minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : undefined}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1"
              />
              {mode === "signup" ? (
                <p className="mt-1 text-xs text-muted-foreground">{t("auth.passwordHint")}</p>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode("reset")}
                  className="mt-1 text-xs text-primary underline-offset-2 hover:underline"
                >
                  {t("auth.forgot")}
                </button>
              )}
            </div>
          )}
          {successMessage && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-400">
              {successMessage}
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={loading || (mode === "signup" && signupClosed)}>
            {loading
              ? t("common.loading")
              : mode === "reset"
                ? t("auth.reset.send")
                : mode === "signin"
                  ? t("auth.signin")
                  : t("auth.signup")}
          </Button>
          {mode !== "reset" && !(mode === "signup" && signupClosed) && (
            <>
              <div className="relative py-2 text-center text-xs text-muted-foreground">
                <span className="bg-glass px-2 relative z-10">{t("auth.or")}</span>
                <div className="absolute left-0 right-0 top-1/2 -z-0 h-px bg-glass-border" />
              </div>
              <Button type="button" variant="outline" className="w-full" onClick={onGoogle}>
                {t("auth.google")}
              </Button>
            </>
          )}
          <button
            type="button"
            onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
            className="w-full pt-2 text-center text-xs text-muted-foreground hover:text-foreground"
          >
            {mode === "signin" ? t("auth.toggleToSignup") : t("auth.toggleToSignin")}
          </button>
        </form>
      </div>
    </div>
  );
}

function RoleOption({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
        active
          ? "border-primary bg-primary/15 text-primary"
          : "border-input bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      }`}
    >
      {label}
    </button>
  );
}
