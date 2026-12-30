import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { AuthLayout } from "@/components/auth/auth-layout";
import { signInWithKey } from "@/components/auth/email-login";
import { Button } from "@/components/ui/button";
import { authErrorText } from "@/lib/auth-errors";
import { openEmailLoginLink } from "@/lib/email-login.functions";
import { useI18n } from "@/lib/i18n";
import { loginNextPath } from "@/lib/login-next";

export const Route = createFileRoute("/anmelden-link")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Anmelden · GreenMatch" },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: LoginLinkPage,
});

/**
 * Ziel des Links aus der Anmelde-Mail. Erst der Knopf löst etwas aus, denn manche Mailprogramme öffnen Links von selbst.
 * Im Browser, der den Link angefordert hat, meldet er an. Überall sonst zeigt er nur den Code.
 */
function LoginLinkPage() {
  const { t, tm } = useI18n();
  const navigate = useNavigate();
  const openFn = useServerFn(openEmailLoginLink);
  const [{ link, next }] = useState(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const value = params.get("link") ?? "";
    return { link: /^[a-f0-9]{64}$/.test(value) ? value : null, next: loginNextPath(params.get("next")) };
  });
  const [step, setStep] = useState<"start" | "code" | "invalid">(link ? "start" : "invalid");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = `${t("auth.signin")} · GreenMatch`;
  }, [t]);

  const start = async () => {
    if (!link || busy) return;
    setBusy(true);
    setError(null);
    try {
      const opened = await openFn({ data: { link } });
      if (opened.result === "login") {
        await signInWithKey(opened.tokenHash);
        await navigate({ href: next ?? "/dashboard", replace: true });
      } else if (opened.result === "code") {
        setCode(opened.code);
        setStep("code");
      } else {
        setStep("invalid");
      }
    } catch (err) {
      setError(authErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout progress={step === "code" ? 1 : 0.5}>
      <h1 className="font-brand text-4xl">
        {t(
          step === "code"
            ? "app.emailLogin.yourCode"
            : step === "invalid"
              ? "app.emailLogin.expiredTitle"
              : "app.emailLogin.linkTitle",
        )}
      </h1>
      {step === "start" && (
        <div className="mt-4 space-y-5">
          <p>{t("app.emailLogin.linkText")}</p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {tm(error)}
            </p>
          )}
          <Button size="lg" className="w-full" disabled={busy} onClick={() => void start()}>
            {busy ? t("common.loading") : t("app.emailLogin.linkButton")}
          </Button>
        </div>
      )}
      {step === "code" && (
        <div className="mt-4 space-y-5">
          <p>{t("app.emailLogin.codeText")}</p>
          <p
            role="status"
            aria-label={code.split("").join(" ")}
            className="rounded-xl border border-border bg-card py-5 text-center font-mono text-4xl font-semibold tracking-[0.2em] text-foreground"
          >
            {code.slice(0, 3)} {code.slice(3)}
          </p>
          <p className="flex gap-3 rounded-lg border border-warning-line bg-warning-soft p-3 text-sm">
            <ShieldAlert aria-hidden className="size-5 shrink-0" />
            {t("app.emailLogin.codeWarning")}
          </p>
          <p className="text-sm text-muted-foreground">{t("app.emailLogin.codeTime")}</p>
        </div>
      )}
      {step === "invalid" && (
        <div className="mt-4 space-y-5">
          <p>{t("app.emailLogin.expired")}</p>
          <Button asChild>
            <Link to="/auth">{t("auth.back")}</Link>
          </Button>
        </div>
      )}
    </AuthLayout>
  );
}
