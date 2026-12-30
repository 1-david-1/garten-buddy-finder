import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { authErrorText } from "@/lib/auth-errors";
import { useI18n } from "@/lib/i18n";

/** Extracts a readable message from whatever react-query hands us as `error`. */
export function errorMessage(error: unknown, { t, tm }: Pick<ReturnType<typeof useI18n>, "t" | "tm">): string {
  // Kein Netz oder Anmeldung gerade nicht mitgeschickt: Die Technik dahinter (englisch) hilft niemandem.
  const raw = (error as { message?: unknown } | null)?.message;
  if (typeof raw === "string" && /failed to fetch|networkerror|load failed/i.test(raw)) return tm(authErrorText(error));
  if (typeof raw === "string" && /^Unauthorized/.test(raw)) return t("app.queryErrorCard.signInAgain");
  if (error instanceof Error) return tm(error.message);
  if (typeof error === "string") return tm(error);

  // Supabase's PostgrestError (and errors serialized across the server-fn
  // boundary) are plain objects like { message, code, details, hint } —
  // NOT instances of Error, so the check above misses them.
  if (error && typeof error === "object") {
    const obj = error as Record<string, unknown>;
    const parts = [obj.message, obj.details, obj.hint].filter(
      (p): p is string => typeof p === "string" && p.length > 0,
    );
    if (parts.length > 0) {
      const text = parts.map((p) => tm(p)).join(" — ");
      return obj.code ? `${text} (${obj.code})` : text;
    }
    // Last resort: dump the object so at least something debuggable shows
    // up instead of a generic, useless message.
    try {
      const json = JSON.stringify(obj);
      if (json && json !== "{}") return json;
    } catch {
      // ignore, fall through
    }
  }

  return t("app.queryErrorCard.unknownErrorWhileLoadingThe");
}

export function QueryErrorCard({ error }: { error: unknown }) {
  const { t, tm } = useI18n();
  const queryClient = useQueryClient();
  return (
    <Card className="border-destructive/40 bg-destructive/10">
      <CardContent className="flex items-start gap-3 py-4">
        <AlertTriangle className="size-5 text-destructive shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-destructive">{t("app.queryErrorCard.errorWhileLoading")}</p>
          <p className="text-sm text-muted-foreground mt-0.5">
            {errorMessage(error, { t, tm })}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() =>
              void queryClient.refetchQueries({ type: "active", predicate: (q) => q.state.status === "error" })
            }
          >
            {t("app.common.tryAgain")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
