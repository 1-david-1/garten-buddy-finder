import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useLoginOptions } from "@/hooks/use-login-options";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import {
  LOGIN_PREFERENCES,
  readLoginPreference,
  writeLoginPreference,
  type LoginPreference,
} from "@/lib/login-preference";
import { cn } from "@/lib/utils";

const LABEL: Record<LoginPreference, string> = {
  ask: "app.emailLogin.prefAsk",
  email: "app.emailLogin.methodEmail",
  password: "app.emailLogin.methodPassword",
  google: "app.emailLogin.methodGoogle",
};

/** Im Profil und im Eltern-Bereich: Anmeldung per E-Mail ein- oder ausschalten und den bevorzugten Weg wählen. */
export function LoginMethodCard({ isAdmin = false }: { isAdmin?: boolean }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { emailLogin } = useLoginOptions();
  const [preference, setPreference] = useState(readLoginPreference);
  // Gilt im Konto, der Server fragt es bei jeder Anmeldung ab (Migration 20261230210000_email_login.sql).
  const stored = user?.user_metadata?.email_login !== "off";
  const choose = (next: LoginPreference) => {
    writeLoginPreference(next);
    setPreference(next);
  };
  const save = useMutation({
    mutationFn: async (on: boolean) => {
      const { error } = await supabase.auth.updateUser({ data: { email_login: on ? "on" : "off" } });
      if (error) throw error;
    },
    onSuccess: (_, on) => {
      if (!on && preference === "email") choose("ask");
      toast.success(t(on ? "app.emailLogin.turnedOn" : "app.emailLogin.turnedOff"));
    },
    onError: () => toast.error(t("app.common.thatDidntWorkPleaseTry")),
  });
  if (!emailLogin || !user) return null;
  const on = !isAdmin && (save.isPending ? save.variables : stored);

  return (
    <Card id="anmeldung" className="scroll-mt-20 border-border bg-card">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <KeyRound aria-hidden className="size-4" />
          {t("app.emailLogin.cardTitle")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="email-login">{t("app.emailLogin.switch")}</Label>
            <Switch
              id="email-login"
              checked={on}
              disabled={isAdmin || save.isPending}
              onCheckedChange={(next) => save.mutate(next)}
              aria-describedby="email-login-note"
            />
          </div>
          <p id="email-login-note" className="mt-1 text-sm text-muted-foreground">
            {t(isAdmin ? "app.emailLogin.adminNote" : "app.emailLogin.switchNote")}
          </p>
        </div>
        <fieldset>
          <legend className="text-sm font-medium">{t("app.emailLogin.prefTitle")}</legend>
          <div className="mt-1.5 grid gap-2">
            {LOGIN_PREFERENCES.filter((p) => p !== "email" || on).map((p) => (
              <label
                key={p}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-input px-3 text-sm",
                  "has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-2 has-focus-visible:ring-ring",
                )}
              >
                <input
                  type="radio"
                  name="login-preference"
                  checked={preference === p}
                  onChange={() => choose(p)}
                  className="size-4 accent-primary"
                />
                {t(LABEL[p])}
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">{t("app.emailLogin.prefNote")}</p>
        </fieldset>
      </CardContent>
    </Card>
  );
}
