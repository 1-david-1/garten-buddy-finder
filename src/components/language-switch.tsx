import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const LANGUAGES = [
  { value: "de", name: "Deutsch" },
  { value: "en", name: "English" },
] as const;

/** Umschalter DE | EN für die Kopfzeilen. Die aktive Sprache ist gefüllt. */
export function LanguageSwitch({ className }: { className?: string }) {
  const { t, locale, setLocale } = useI18n();
  return (
    <div
      role="group"
      aria-label={t("app.dashboardShell.language")}
      className={cn("flex h-9 shrink-0 rounded-full bg-secondary p-[3px] text-[13px] font-medium", className)}
    >
      {LANGUAGES.map(({ value, name }) => (
        <button
          key={value}
          type="button"
          lang={value}
          aria-label={name}
          aria-pressed={locale === value}
          onClick={() => setLocale(value)}
          className={cn(
            "relative min-w-[1.9rem] rounded-full px-1 pointer-coarse:after:absolute pointer-coarse:after:-inset-y-[7px] pointer-coarse:after:inset-x-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-[430px]:min-w-[2.6rem]",
            locale === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {value.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
