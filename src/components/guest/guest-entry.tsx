import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { readGuest, type GuestRole, type GuestVisit } from "@/lib/guest";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const start = (side: GuestRole): { seite?: "helfen" } => (side === "helper" ? { seite: "helfen" } : {});

/**
 * Anmeldeseite: umsehen statt gleich registrieren, als weiterer Knopf in der Reihe unter "oder". Hat sich jemand gerade
 * umgesehen, geht es von hier auf dieselbe Seite zurück.
 */
export function GuestButton({ side, className }: { side: GuestRole; className?: string }) {
  const { t } = useI18n();
  const [visit, setVisit] = useState<GuestVisit | null>(null);
  useEffect(() => setVisit(readGuest()), []);
  const back = visit?.page;
  return (
    <Button asChild size="lg" variant="outline" className={cn("h-auto min-h-14 w-full flex-col gap-0 whitespace-normal py-2", className)}>
      <Link to={back ?? "/ansehen"} search={back ? {} : start(side)}>
        {t(back ? "guest.entry.back" : "guest.entry.action")}
        <span className="text-center text-sm font-normal leading-snug text-muted-foreground">{t(`guest.entry.${visit?.role ?? side}`)}</span>
      </Link>
    </Button>
  );
}

/** Startseite: derselbe Einstieg als ruhige Zeile unter den großen Knöpfen. Wer angemeldet ist, braucht ihn nicht. */
export function GuestLine({ side = "customer", className }: { side?: GuestRole; className?: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  if (user) return null;
  return (
    <p className={cn("text-sm leading-snug text-muted-foreground", className)}>
      <Link
        to="/ansehen"
        search={start(side)}
        className="inline-flex min-h-11 items-center gap-1.5 text-base font-semibold text-foreground underline underline-offset-4 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("guest.entry.action")}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
      <span className="block">{t(`guest.entry.${side}`)}</span>
    </p>
  );
}
