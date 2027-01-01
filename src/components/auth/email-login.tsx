import { useEffect, useRef, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MailCheck } from "lucide-react";
import { SecurityCheck, useSecurityCheck } from "@/components/auth/security-check";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { authErrorText } from "@/lib/auth-errors";
import { requestEmailLogin, submitEmailLoginCode } from "@/lib/email-login.functions";
import { useI18n } from "@/lib/i18n";

const MAIL_PAUSE_S = 60;
const CODE_LENGTH = 6;

/** Tauscht den Einmal-Schlüssel vom Server gegen die Anmeldung. Weiter geht es, sobald useAuth() die Person kennt. */
export async function signInWithKey(tokenHash: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash });
  if (error) throw error;
}

/** Anmeldung per E-Mail: Adresse eingeben, dann auf den Link warten oder den Code vom anderen Gerät eintippen. */
export function EmailLogin({
  email,
  onEmail,
  next,
}: {
  email: string;
  onEmail: (email: string) => void;
  /** Eigene Seite, zu der es nach der Anmeldung geht */
  next?: string;
}) {
  const { t, tm } = useI18n();
  const requestFn = useServerFn(requestEmailLogin);
  const submitFn = useServerFn(submitEmailLoginCode);
  const check = useSecurityCheck();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(false);
  const [pause, setPause] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (sent) title.current?.focus();
  }, [sent]);
  useEffect(() => {
    if (!pause) return;
    const id = setTimeout(() => setPause(pause - 1), 1000);
    return () => clearTimeout(id);
  }, [pause]);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setAgain(false);
    try {
      await action();
    } catch (err) {
      setError(authErrorText(err));
    } finally {
      check.renew();
      setBusy(false);
    }
  };
  const send = () =>
    run(async () => {
      await requestFn({ data: { email, check: await check.take(), ...(next ? { next } : {}) } });
      setPause(MAIL_PAUSE_S);
      setAgain(sent);
      setSent(true);
    });
  const submit = (value: string) =>
    run(async () => {
      const { tokenHash } = await submitFn({ data: { code: value } });
      if (!tokenHash) {
        setCode("");
        setError(t("app.emailLogin.codeWrong"));
        return;
      }
      await signInWithKey(tokenHash);
    });

  const problem = error && (
    <p role="alert" className="text-sm text-destructive">
      {tm(error)}
    </p>
  );

  if (!sent) {
    return (
      <form
        className="space-y-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void send();
        }}
      >
        <div>
          <Label htmlFor="login-email">{t("auth.email")}</Label>
          <Input
            id="login-email"
            type="email"
            required
            maxLength={200}
            autoComplete="email"
            value={email}
            onChange={(e) => onEmail(e.target.value)}
            className="mt-1.5 h-12"
          />
          <p className="mt-1 text-sm text-muted-foreground">{t("app.emailLogin.how")}</p>
        </div>
        <SecurityCheck gate={check} action="login-link" />
        {problem}
        <Button type="submit" size="lg" className="w-full" disabled={busy || pause > 0}>
          {busy ? t("common.loading") : pause ? t("auth.sent.wait", { count: pause }) : t("app.emailLogin.send")}
        </Button>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 ref={title} tabIndex={-1} className="flex items-center gap-2 text-xl font-semibold outline-none">
          <MailCheck aria-hidden className="size-6 shrink-0 text-primary" />
          {t("auth.sent.title")}
        </h2>
        <p className="mt-2 text-sm" role="status">
          {t(again ? "auth.sent.againDone" : "app.emailLogin.sent")}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("auth.sent.to")} <strong className="break-all text-foreground">{email}</strong>
        </p>
      </div>
      <form
        className="space-y-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (code.length === CODE_LENGTH) void submit(code);
        }}
      >
        <Label htmlFor="login-code">{t("app.emailLogin.codeLabel")}</Label>
        <InputOTP
          id="login-code"
          maxLength={CODE_LENGTH}
          pattern="^[0-9]*$"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          disabled={busy}
          onChange={setCode}
          onComplete={(value: string) => void submit(value)}
        >
          <InputOTPGroup>
            {Array.from({ length: CODE_LENGTH }, (_, i) => (
              <InputOTPSlot key={i} index={i} className="size-12 bg-card text-xl" />
            ))}
          </InputOTPGroup>
        </InputOTP>
        {problem}
        <Button type="submit" size="lg" className="w-full" disabled={busy || code.length < CODE_LENGTH}>
          {busy ? t("common.loading") : t("auth.signin")}
        </Button>
      </form>
      <SecurityCheck gate={check} action="login-link" quiet />
      <div className="flex flex-col gap-2">
        <Button variant="outline" disabled={busy || pause > 0} onClick={() => void send()}>
          {pause ? t("auth.sent.wait", { count: pause }) : t("auth.sent.again")}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setSent(false);
            setCode("");
            setError(null);
          }}
        >
          {t("auth.sent.other")}
        </Button>
      </div>
    </div>
  );
}
