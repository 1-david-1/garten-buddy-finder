import { Moon, Sun } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { value: Theme; Icon: typeof Sun }[] = [
  { value: "light", Icon: Sun },
  { value: "dark", Icon: Moon },
];

/** Auswahl „Hell | Dunkel“ mit Beschriftung, für Seitenleiste und Kontomenü. */
export function ThemeSwitch({ className }: { className?: string }) {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  return (
    <div role="group" aria-label={t("theme.label")} className={cn("flex gap-1 rounded-lg bg-muted p-1 text-sm", className)}>
      {OPTIONS.map(({ value, Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={theme === value}
          onClick={() => setTheme(value)}
          className={cn(
            "flex min-h-10 flex-1 items-center justify-center gap-2 rounded-md px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-9 pointer-coarse:min-h-11",
            theme === value ? "bg-card font-medium text-foreground shadow-sm dark:bg-primary/25" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-4" />
          {t(`theme.${value}`)}
        </button>
      ))}
    </div>
  );
}

/** Nur das Symbol, für die Kopfzeile der öffentlichen Seiten. */
export function ThemeButton() {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const next: Theme = theme === "dark" ? "light" : "dark";
  const Icon = theme === "dark" ? Sun : Moon;
  return (
    <button
      type="button"
      aria-label={t(`theme.to.${next}`)}
      title={t(`theme.to.${next}`)}
      onClick={() => setTheme(next)}
      className="flex size-10 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon className="size-5" />
    </button>
  );
}
