import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useGuest } from "@/components/guest/guest-context";
import type { GuestRole } from "@/lib/guest";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const SIDES: GuestRole[] = ["customer", "helper"];

/** Zeile unter der Kopfzeile: sagt, dass man Gast ist, und wechselt zwischen den beiden Seiten der App. */
export function GuestBar() {
  const { t } = useI18n();
  const guest = useGuest();
  if (!guest) return null;
  return (
    <div className="border-b border-border bg-secondary text-secondary-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 md:px-6">
        <p className="min-w-0 flex-1 basis-72 text-sm leading-snug">
          <strong className="font-semibold">{t("guest.bar.title")}</strong> {t(`guest.bar.${guest.role}`)}
        </p>
        <div role="group" aria-label={t("guest.side")} className="flex w-full rounded-lg border border-border bg-card p-1 sm:w-auto">
          {SIDES.map((side) => (
            <button
              key={side}
              type="button"
              aria-pressed={guest.role === side}
              onClick={() => guest.role !== side && guest.switchRole(side)}
              className={cn(
                "min-h-11 flex-1 whitespace-nowrap rounded-md px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                guest.role === side ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(`guest.side.${side}`)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Statt Glocke und Konto-Kreis */
export function GuestAccountButtons() {
  const { t } = useI18n();
  const guest = useGuest();
  if (!guest) return null;
  return (
    <>
      <Button asChild variant="outline" className="hidden min-h-11 sm:inline-flex">
        <Link to="/auth">{t("guest.signin")}</Link>
      </Button>
      <Button asChild className="min-h-11">
        <Link to="/auth" search={{ mode: "signup", role: guest.role }}>
          {t("guest.signup")}
        </Link>
      </Button>
    </>
  );
}
