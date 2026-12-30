import { createFileRoute, redirect } from "@tanstack/react-router";
import { GUEST_START, rememberGuest } from "@/lib/guest";
import { guestDe } from "@/lib/i18n-guest";

/** Eingang zum Umsehen ohne Konto. Merkt sich den Gast in diesem Tab und führt in die App (Schranke: _authenticated/route.tsx). */
export const Route = createFileRoute("/ansehen")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { seite?: "helfen" } =>
    search.seite === "helfen" ? { seite: "helfen" } : {},
  head: () => ({ meta: [{ title: guestDe["guest.pageTitle"] }, { name: "robots", content: "noindex" }] }),
  beforeLoad: ({ search }) => {
    const role = search.seite === "helfen" ? "helper" : "customer";
    rememberGuest(role);
    throw redirect({ to: GUEST_START[role], replace: true });
  },
});
