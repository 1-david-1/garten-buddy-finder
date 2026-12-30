import { useRef } from "react";
import { Link } from "@tanstack/react-router";
import { Bell, CalendarCheck, MessageSquare, Package, Plus, Search, UserRound, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useReturnFocus } from "@/components/guest/use-return-focus";
import { alsoPossible, type GuestRole, type GuestWish } from "@/lib/guest";
import { useI18n } from "@/lib/i18n";

/** Dieselben Zeichen wie in der Navigation (lib/use-app-nav.tsx) */
const ICONS: Partial<Record<GuestWish, LucideIcon>> = {
  person: Search,
  customer: Search,
  post: Plus,
  message: MessageSquare,
  listing: Package,
  availability: CalendarCheck,
  inbox: Bell,
  profile: UserRound,
};

/** Wofür es ein Konto braucht: im Titel das, was jemand gerade wollte, darunter, was damit sonst noch geht. */
export function GuestGate({ wish, role, onClose }: { wish: GuestWish | null; role: GuestRole; onClose: () => void }) {
  const { t } = useI18n();
  const focus = useReturnFocus();
  // Beim Schließen bleibt der Text stehen, bis das Fenster ausgeblendet ist.
  const last = useRef<GuestWish>("account");
  if (wish) last.current = wish;
  const shown = wish ?? last.current;
  return (
    <Dialog open={!!wish} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        {...focus}
        className="gap-5 motion-reduce:animate-none! sm:max-w-md [&>[data-close]>button]:size-11"
      >
        <DialogTitle className="pr-10 font-brand text-2xl leading-tight text-balance">{t(`guest.gate.${shown}`)}</DialogTitle>
        <DialogDescription asChild>
          <div className="space-y-4 text-base text-foreground">
            <div>
              <p className="font-medium">{t("guest.gate.also")}</p>
              <ul className="mt-2 space-y-2.5">
                {alsoPossible(shown, role).map((w) => {
                  const Icon = ICONS[w];
                  return (
                    <li key={w} className="flex gap-3 leading-snug">
                      {Icon && <Icon aria-hidden="true" className="mt-px size-5 shrink-0 text-primary" />}
                      {t(`guest.can.${w}`)}
                    </li>
                  );
                })}
              </ul>
            </div>
            <p className="text-sm text-muted-foreground">{t(`guest.gate.note.${role}`)}</p>
          </div>
        </DialogDescription>
        <div className="grid gap-2">
          <Button asChild size="lg">
            <Link to="/auth" search={{ mode: "signup", role }}>
              {t("guest.signup")}
            </Link>
          </Button>
          <Button size="lg" variant="outline" onClick={onClose}>
            {t("guest.gate.stay")}
          </Button>
          <Button asChild variant="link" className="min-h-11">
            <Link to="/auth">{t("guest.gate.signin")}</Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
