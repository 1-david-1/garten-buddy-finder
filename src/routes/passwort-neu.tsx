import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { SiteNav } from "@/components/site-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { authErrorText, MIN_PASSWORD_LENGTH } from "@/lib/auth-errors";

export const Route = createFileRoute("/passwort-neu")({
  ssr: false,
  head: () => ({ meta: [{ title: "Neues Passwort · GreenMatch" }, { name: "robots", content: "noindex" }] }),
  component: NewPasswordPage,
});

/** Ziel des Links aus der E-Mail „Passwort vergessen“. Der Link meldet an, hier wird das neue Passwort gesetzt. */
function NewPasswordPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== repeat) return setError("Die beiden Passwörter sind nicht gleich.");
    setSaving(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      toast.success("Dein neues Passwort ist gespeichert.");
      navigate({ to: "/dashboard", replace: true });
    } catch (err) {
      setError(authErrorText(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      <main className="mx-auto flex max-w-md flex-col px-4 py-16">
        <h1 className="font-brand text-3xl">Neues Passwort</h1>
        {loading ? (
          <p className="mt-6 text-sm text-muted-foreground">Lädt…</p>
        ) : !user ? (
          <div className="mt-6 space-y-4 text-sm">
            <p>Der Link ist abgelaufen oder wurde schon benutzt.</p>
            <Button asChild>
              <Link to="/auth" search={{ mode: "reset" }}>
                Neuen Link anfordern
              </Link>
            </Button>
          </div>
        ) : (
          <form
            onSubmit={onSubmit}
            className="mt-8 space-y-4 rounded-2xl border border-glass-border bg-glass p-6 backdrop-blur"
          >
            <p className="text-sm text-muted-foreground">Für das Konto {user.email}</p>
            <div>
              <Label htmlFor="new-password">Neues Passwort</Label>
              <Input
                id="new-password"
                type="password"
                required
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1"
              />
              <p className="mt-1 text-xs text-muted-foreground">Mindestens {MIN_PASSWORD_LENGTH} Zeichen.</p>
            </div>
            <div>
              <Label htmlFor="repeat-password">Passwort wiederholen</Label>
              <Input
                id="repeat-password"
                type="password"
                required
                autoComplete="new-password"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
                className="mt-1"
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={saving}>
              Passwort speichern
            </Button>
          </form>
        )}
      </main>
    </div>
  );
}
