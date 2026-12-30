import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { GuestContext, type GuestMode } from "@/components/guest/guest-context";
import { GuestGate } from "@/components/guest/guest-gate";
import { usePathname } from "@/hooks/use-pathname";
import { GUEST_START, guestLocked, guestMayOpen, rememberGuest, wishFor, type GuestRole, type GuestWish } from "@/lib/guest";
import { GuestClient } from "@/lib/guest-client";
import { useI18n } from "@/lib/i18n";
import { SERVICE_TYPES } from "@/lib/service-types";

/** Die echte App für Gäste: eigener Datenzugang, und wo es ein Konto braucht, öffnet sich das Fenster zum Registrieren. */
export function GuestApp({ role, children }: { role: GuestRole; children: ReactNode }) {
  const { t, tm, locale } = useI18n();
  const navigate = useNavigate();
  const pathname = usePathname();
  const [wish, setWish] = useState<GuestWish | null>(null);

  const client = useMemo(
    () =>
      new GuestClient(
        role,
        { t, service: (type) => tm(SERVICE_TYPES.find((s) => s.value === type)?.label ?? type) },
        () => setWish(wishFor(window.location.pathname, role)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- t und tm ändern sich nur mit der Sprache
    [role, locale],
  );

  useEffect(() => {
    if (guestMayOpen(pathname, role)) rememberGuest(role, pathname);
  }, [pathname, role]);

  const mode = useMemo<GuestMode>(
    () => ({
      role,
      ask: setWish,
      switchRole: (next) => {
        rememberGuest(next);
        void navigate({ to: GUEST_START[next] });
      },
    }),
    [role, navigate],
  );

  /** Verschlossene Links führen nicht zur Anmeldung, sondern erklären sich an Ort und Stelle. */
  const catchLocked = (e: MouseEvent) => {
    const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
    if (!link || link.origin !== window.location.origin || !guestLocked(link.href, role)) return;
    e.preventDefault();
    e.stopPropagation();
    setWish(wishFor(link.href, role));
  };

  return (
    <QueryClientProvider client={client}>
      <GuestContext.Provider value={mode}>
        <div className="contents" onClickCapture={catchLocked}>
          {children}
        </div>
        <GuestGate wish={wish} role={role} onClose={() => setWish(null)} />
      </GuestContext.Provider>
    </QueryClientProvider>
  );
}
