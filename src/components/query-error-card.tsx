import { AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";

/** Extracts a readable message from whatever react-query hands us as `error`. */
export function errorMessage(error: unknown, { t, tm }: Pick<ReturnType<typeof useI18n>, "t" | "tm">): string {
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
  return (
    <Card className="border-destructive/40 bg-destructive/10">
      <CardContent className="flex items-start gap-3 py-4">
        <AlertTriangle className="size-5 text-destructive shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-destructive">{t("app.queryErrorCard.errorWhileLoading")}</p>
          <p className="text-sm text-muted-foreground mt-0.5">
            {errorMessage(error, { t, tm })}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
