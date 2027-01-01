import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { checkName } from "@/lib/sanitize";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, KeyRound, Mail, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAppStatus } from "@/lib/app-status.functions";
import { requestPasswordReset } from "@/lib/password-reset";
import { sendPasswordResetMail } from "@/lib/password-reset.functions";
import { authErrorText, MIN_PASSWORD_LENGTH } from "@/lib/auth-errors";
import { useAuth } from "@/lib/auth";
import { startPage } from "@/lib/start-page";
import { guardianReturnPath } from "@/lib/guardian-return-path";
import { useI18n } from "@/lib/i18n";
import { GuestButton } from "@/components/guest/guest-entry";
import { AddressChoice } from "@/components/address-choice";
import { AuthLayout } from "@/components/auth/auth-layout";
import { EmailLogin } from "@/components/auth/email-login";
import { SecurityCheck, useSecurityCheck } from "@/components/auth/security-check";
import { isCheckError } from "@/lib/turnstile";
import { useLoginOptions } from "@/hooks/use-login-options";
import { readLoginPreference, type LoginPreference } from "@/lib/login-preference";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/password-input";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Anmelden · GreenMatch" }] }),
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    mode?: "signin" | "signup" | "reset";
    role?: "helper" | "customer" | "guardian";
    invite?: string;
    next?: string;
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
    // Zurück zum Eltern-Dashboard, wenn die Anmeldung von dort (oder aus einer Eltern-Mail) kam.
    next: guardianReturnPath(search.next),
  }),
  component: AuthPage,
});

const MAIL_PAUSE_S = 60;

function AuthPage() {
  // Die Anrede gilt schon beim Ausfüllen: So hört man gleich, wie es klingt.
  const { t, tm, locale, address, setAddress } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { mode: initialMode, role: initialRole, invite, next } = Route.useSearch();
  // Kommt jemand von der Startseite mit vorgewählter Rolle, geht es direkt zur Registrierung.
  const [mode, setMode] = useState<"signin" | "signup" | "reset">(
    initialMode === "reset" ? "reset" : initialMode === "signup" || initialRole ? "signup" : "signin",
  );
  // Anmelden: erst die Wahl des Weges (oder der auf diesem Gerät bevorzugte). Ohne Anmeldung per E-Mail bleibt es beim Formular.
  const options = useLoginOptions();
  const [method, setMethod] = useState<LoginPreference>("ask");
  useEffect(() => setMethod(readLoginPreference()), []);
  const chooser = mode === "signin" && options.emailLogin;
  const statusFn = useServerFn(getAppStatus);
  const status = useQuery({ queryKey: ["app-status"], queryFn: () => statusFn(), staleTime: 60_000 });
  // Eingeladene Eltern dürfen sich auch bei geschlossener Registrierung anmelden (prüft die Datenbank).
  const signupClosed = status.data?.registrationEnabled === false && !invite;
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"helper" | "customer" | "guardian" | null>(initialRole ?? null);
  const isGuardianSignup = role === "guardian";
  const afterAuthUrl = invite ? `/eltern-einladung/${invite}` : (next ?? "/dashboard");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Nach dem Absenden zählt nur noch das Postfach: Das Formular weicht einer Seite mit dem nächsten Schritt.
  const [sent, setSent] = useState(false);
  const [sentAgain, setSentAgain] = useState(false);
  // Das Formular ist weg, also geht es für Tastatur und Screenreader bei der neuen Überschrift weiter.
  const sentTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (sent) sentTitle.current?.focus();
  }, [sent]);

  useEffect(() => {
    if (!user) return;
    if (invite) navigate({ to: "/eltern-einladung/$token", params: { token: invite } });
    else if (next) navigate({ href: next });
    else navigate({ to: startPage(user) });
  }, [user, navigate, invite, next]);

  // Kommt jemand von Google oder aus einer E-Mail mit einem Fehler zurück, steht der Grund hinter dem #.
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
    const code = params.get("error_code") ?? params.get("error");
    if (code) setError(authErrorText({ code, message: params.get("error_description") ?? "" }));
  }, []);

  const switchMode = (next: "signin" | "signup" | "reset") => {
    setMode(next);
    setError(null);
    setSent(false);
    setSentAgain(false);
  };

  // Nach jeder Mail eine Minute Pause, so lange lehnt der Anmeldedienst ohnehin ab. Das spart Fehlermeldungen beim Doppeltippen.
  const [pause, setPause] = useState(0);
  useEffect(() => {
    if (!pause) return;
    const id = setTimeout(() => setPause(pause - 1), 1000);
    return () => clearTimeout(id);
  }, [pause]);

  const check = useSecurityCheck();
  const fail = (err: unknown) => {
    // An der Prüfung gescheitert: Es ging keine Mail raus, also auch keine Wartezeit.
    if (isCheckError(err)) setPause(0);
    setError(authErrorText(err));
  };

  const resetMailFn = useServerFn(sendPasswordResetMail);
  const sendReset = async () => {
    setPause(MAIL_PAUSE_S);
    await requestPasswordReset(
      async () => resetMailFn({ data: { email, check: await check.take() } }),
      async () => {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/passwort-neu`,
          captchaToken: await check.take(),
        });
        if (error) throw error;
      },
    );
  };

  const sendAgain = async () => {
    setLoading(true);
    setError(null);
    setSentAgain(false);
    try {
      if (mode === "reset") {
        await sendReset();
      } else {
        setPause(MAIL_PAUSE_S);
        const { error } = await supabase.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: window.location.origin + afterAuthUrl, captchaToken: await check.take() },
        });
        if (error) throw error;
      }
      setSentAgain(true);
    } catch (err) {
      fail(err);
    } finally {
      check.renew();
      setLoading(false);
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === "reset") {
        await sendReset();
        // Bewusst gleich, egal ob es das Konto gibt: Sonst ließe sich abfragen, wer angemeldet ist.
        setSent(true);
      } else if (mode === "signup") {
        if (!fullName.trim()) throw new Error("Bitte gib deinen Namen an.");
        // Nur ein echter Name: keine Sonderzeichen, kein HTML/Code, keine Web-Adressen (XSS-Schutz)
        const nameCheck = checkName(fullName, "displayName");
        if (!nameCheck.ok) {
          setError(nameCheck.error);
          return;
        }
        if (!role) throw new Error("Bitte wähle, ob du helfen oder Hilfe finden möchtest.");
        if (locale === "de" && !address) {
          setError(t("address.missing"));
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin + afterAuthUrl,
            captchaToken: await check.take(),
            data: { full_name: nameCheck.value, signup_role: role, ...(address && { address }) },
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
          setSent(true);
          setPause(MAIL_PAUSE_S);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
          options: { captchaToken: await check.take() },
        });
        if (error) throw error;
      }
    } catch (err) {
      fail(err);
    } finally {
      check.renew();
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

  if (sent) {
    return (
      <AuthLayout progress={1}>
          <MailCheck className="size-10 text-primary" strokeWidth={1.5} />
          <h1 ref={sentTitle} tabIndex={-1} className="mt-4 font-brand text-4xl outline-none">{t("auth.sent.title")}</h1>
          <p className="mt-3" role="status">
            {mode === "reset" ? t("auth.reset.sent") : t("auth.sent.signup")}
          </p>
          <p className="mt-4 text-sm text-muted-foreground">
            {t("auth.sent.to")} <strong className="break-all text-foreground">{email}</strong>
          </p>
          {mode === "signup" && <p className="mt-2 text-sm text-muted-foreground">{t("auth.sent.spam")}</p>}
          {sentAgain && <p role="status" className="mt-4 text-sm font-medium text-success">{t("auth.sent.againDone")}</p>}
          {error && (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {tm(error)}
            </p>
          )}
          <div className="mt-4">
            <SecurityCheck gate={check} action={mode === "reset" ? "password-reset" : "signup"} quiet />
          </div>
          <div className="mt-6 flex flex-col gap-2">
            <Button onClick={() => switchMode("signin")}>{t("auth.back")}</Button>
            <Button variant="outline" disabled={loading || pause > 0} onClick={sendAgain}>
              {loading ? t("common.loading") : pause ? t("auth.sent.wait", { count: pause }) : t("auth.sent.again")}
            </Button>
            <Button variant="ghost" onClick={() => switchMode(mode)}>
              {t("auth.sent.other")}
            </Button>
          </div>
      </AuthLayout>
    );
  }

  const choose = (next: LoginPreference) => {
    setMethod(next);
    setError(null);
  };
  const otherWay = method !== "ask" && (
    <Button type="button" variant="ghost" className="w-full" onClick={() => choose("ask")}>
      {t("app.emailLogin.otherWay")}
    </Button>
  );

  // Mit jedem ausgefüllten Feld blüht im Garten eine Blume auf, am Ende öffnet sich die Haustür.
  const steps =
    mode === "reset"
      ? [email]
      : mode === "signin"
        ? [email, password]
        : [...(locale === "de" ? [address] : []), ...(isGuardianSignup ? [] : [role]), fullName, email, password];
  const progress = steps.filter(Boolean).length / steps.length;

  return (
    <AuthLayout progress={progress}>
        {mode === "reset" ? (
          <button
            type="button"
            onClick={() => switchMode("signin")}
            className="-ml-1 mb-3 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="size-4" />
            {t("auth.back")}
          </button>
        ) : (
          <ModeTabs mode={mode} onChange={switchMode} />
        )}
        <h1 className="font-brand text-4xl">{t(`auth.title.${mode}`)}</h1>
        <p className="mt-2 text-muted-foreground">{t(`auth.subtitle.${mode}`)}</p>

        {mode === "signin" && options.loading ? (
          <p role="status" className="mt-6 min-h-60 text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : chooser && method !== "password" ? (
          <div className="mt-6 space-y-3">
            {method === "email" ? (
              <EmailLogin email={email} onEmail={setEmail} next={afterAuthUrl === "/dashboard" ? undefined : afterAuthUrl} />
            ) : (
              <>
                {method === "ask" && (
                  <>
                    <Button type="button" size="lg" className="w-full" onClick={() => choose("email")}>
                      <Mail aria-hidden />
                      {t("app.emailLogin.methodEmail")}
                    </Button>
                    <Button type="button" size="lg" variant="outline" className="w-full" onClick={() => choose("password")}>
                      <KeyRound aria-hidden />
                      {t("app.emailLogin.methodPassword")}
                    </Button>
                  </>
                )}
                <Button type="button" size="lg" variant="outline" className="w-full" onClick={onGoogle}>
                  <GoogleMark />
                  {t("auth.google")}
                </Button>
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {tm(error)}
                  </p>
                )}
              </>
            )}
            {otherWay}
          </div>
        ) : (
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          {mode === "signup" && signupClosed && (
            <p role="status" className="rounded-lg border border-warning-line bg-warning-soft p-3 text-sm">
              {t("auth.closed")}
            </p>
          )}
          {mode === "signup" && <AddressChoice value={address} onChange={setAddress} />}
          {mode === "signup" && isGuardianSignup && (
            <p className="rounded-lg border border-primary/30 bg-card/70 p-3 text-sm">{t("auth.guardianHint")}</p>
          )}
          {mode === "signup" && !isGuardianSignup && (
            <fieldset>
              <legend className="text-sm font-medium">{t("auth.role")}</legend>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <RoleOption
                  active={role === "customer"}
                  onClick={() => setRole("customer")}
                  label={t("auth.role.customer")}
                />
                <RoleOption
                  active={role === "helper"}
                  onClick={() => setRole("helper")}
                  label={t("auth.role.helper")}
                />
              </div>
              {role === "helper" && (
                <p className="mt-2 text-sm text-muted-foreground">{t("auth.hint.helper")}</p>
              )}
            </fieldset>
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
                className="mt-1.5 h-12"
              />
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
              className="mt-1.5 h-12"
            />
          </div>
          {mode !== "reset" && (
            <div>
              <Label htmlFor="password">{t("auth.password")}</Label>
              <PasswordInput
                id="password"
                required
                // Nur bei neuen Konten: Wer noch ein kürzeres Passwort hat, muss sich weiter anmelden können.
                minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : undefined}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 [&_input]:h-12"
              />
              {mode === "signup" ? (
                <p className="mt-1 text-sm text-muted-foreground">{t("auth.passwordHint")}</p>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode("reset")}
                  className="-mb-2 inline-flex min-h-11 items-center text-sm text-primary underline underline-offset-4 hover:no-underline"
                >
                  {t("auth.forgot")}
                </button>
              )}
            </div>
          )}
          <SecurityCheck gate={check} action={mode === "reset" ? "password-reset" : mode} />
          {error && (
            <p role="alert" className="text-sm text-destructive max-lg:-mx-2 max-lg:rounded-lg max-lg:bg-(--s-sky) max-lg:px-2 max-lg:py-1">
              {tm(error)}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={loading || (mode === "signup" && signupClosed) || (mode === "reset" && pause > 0)}>
            {loading
              ? t("common.loading")
              : mode === "reset"
                ? pause
                  ? t("auth.sent.wait", { count: pause })
                  : t("auth.reset.send")
                : mode === "signin"
                  ? t("auth.signin")
                  : t("auth.signup")}
          </Button>
          {/* Ein neues Eltern-Konto über Google wüsste nichts von den Eltern und fragte nach Helfer oder Kunde. */}
          {mode !== "reset" && !chooser && !(mode === "signup" && (signupClosed || isGuardianSignup)) && (
            <>
              {/* Am Handy kann hier schon der Baum dahinter stehen: statt Linien ein kleiner Fleck Himmel hinter dem Wort. */}
              <div className="flex items-center justify-center gap-3 text-sm text-muted-foreground lg:before:h-px lg:before:flex-1 lg:before:bg-current lg:before:opacity-40 lg:after:h-px lg:after:flex-1 lg:after:bg-current lg:after:opacity-40">
                <span className="max-lg:rounded-full max-lg:bg-(--s-sky) max-lg:px-3">{t("auth.or")}</span>
              </div>
              <Button type="button" size="lg" variant="outline" className="w-full" onClick={onGoogle}>
                <GoogleMark />
                {t("auth.google")}
              </Button>
            </>
          )}
          {chooser && otherWay}
        </form>
        )}
        {/* Eltern kommen mit einem festen Anliegen aus einer Einladung oder Mail, für sie ist das nichts. */}
        {mode !== "reset" && !invite && !next && !isGuardianSignup && (
          <GuestButton side={role === "helper" ? "helper" : "customer"} className="mt-4" />
        )}
    </AuthLayout>
  );
}

function ModeTabs({ mode, onChange }: { mode: "signin" | "signup"; onChange: (mode: "signin" | "signup") => void }) {
  const { t } = useI18n();
  return (
    <div className="relative mb-6 grid grid-cols-2 rounded-xl bg-card/55 p-1">
      <span
        aria-hidden="true"
        className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-card shadow-sm transition-transform dark:bg-primary/25 duration-200 motion-reduce:transition-none ${
          mode === "signup" ? "translate-x-full" : ""
        }`}
      />
      {(["signin", "signup"] as const).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          onClick={() => onChange(m)}
          className={`relative min-h-11 rounded-lg px-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            mode === m ? "text-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {t(`auth.${m}`)}
        </button>
      ))}
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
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
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-12 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-input bg-card text-foreground hover:border-primary"
      }`}
    >
      {label}
    </button>
  );
}
