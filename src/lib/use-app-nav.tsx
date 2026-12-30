import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  CalendarCheck,
  ClipboardList,
  Home,
  IdCard,
  MessageSquare,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Tags,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import type { DashboardNavItem } from "@/components/dashboard/dashboard-shell";
import { useGuest } from "@/components/guest/guest-context";
import { useVerification } from "@/components/verification-card";
import { useI18n } from "@/lib/i18n";
import { getMyRoles } from "@/lib/roles.functions";
import { getMyPartners } from "@/lib/partners.functions";

/** So viele Personen zeigt das Unterfenster der Seitenleiste direkt an (der Rest über "Alle anzeigen"). */
const SIDEBAR_PARTNER_LIMIT = 6;

/**
 * Single source of truth for the sidebar navigation on every authenticated
 * page. Previously every route defined its own local `navItems` array, so
 * items would appear/disappear depending on which page you were on (e.g.
 * "Verdienst" showing on /gigs but not on /sell). Every page should use this
 * hook instead of a local array.
 *
 * The underlying `getMyRoles` query is shared (same queryKey) across every
 * page that uses this hook, so react-query serves it from cache when
 * navigating between pages instead of refetching every time.
 */
export function useAppNavItems(): {
  navItems: DashboardNavItem[];
  isLoading: boolean;
} {
  const { t } = useI18n();
  const getRolesFn = useServerFn(getMyRoles);
  const rolesQuery = useQuery({
    queryKey: ["my-roles"],
    queryFn: () => getRolesFn(),
  });

  const roles = rolesQuery.data?.roles ?? [];
  const isHelper = roles.some((r) => r.startsWith("helper_"));
  const isAdmin = roles.includes("admin");
  const hasMarketRoleForPartners = isHelper || roles.includes("customer");

  // Kunden (für Helfer) bzw. Helfer (für Auftraggeber) für das Unterfenster der Seitenleiste
  const getPartnersFn = useServerFn(getMyPartners);
  const partnersQuery = useQuery({
    queryKey: ["my-partners"],
    queryFn: () => getPartnersFn(),
    enabled: rolesQuery.isSuccess && hasMarketRoleForPartners,
    staleTime: 60_000,
  });
  const partners = partnersQuery.data?.partners ?? [];
  const partnersItem: DashboardNavItem[] = hasMarketRoleForPartners
    ? [
        {
          key: "partners",
          label: isHelper ? t("app.nav.customers") : t("app.nav.myHelpers"),
          href: "/partner",
          icon: <Users />,
          badge: partners.reduce((sum, p) => sum + p.needsActionCount, 0) || undefined,
          children: [
            ...partners.slice(0, SIDEBAR_PARTNER_LIMIT).map((p) => ({
              key: p.id,
              label: p.name,
              href: `/partner/${p.id}`,
              badge: p.needsActionCount || undefined,
            })),
            ...(partners.length > SIDEBAR_PARTNER_LIMIT
              ? [{ key: "all-partners", label: t("app.nav.showAll", { count: partners.length }), href: "/partner" }]
              : []),
          ],
        },
      ]
    : [];
  // Reine Admin-Konten haben weder Kunden- noch Helfer-Menüs.
  const hasMarketRole = isHelper || roles.includes("customer");

  // Reihenfolge nach Häufigkeit. Punkte mit "tab" stehen am Handy in der festen Leiste unten.
  const overview: DashboardNavItem = {
    key: "dashboard",
    label: t("app.nav.overview"),
    tab: t("app.nav.overview"),
    href: "/dashboard",
    icon: <Home />,
  };
  const messages: DashboardNavItem = {
    key: "messages",
    label: t("app.nav.messages"),
    tab: t("app.nav.messages"),
    href: "/messages",
    icon: <MessageSquare />,
  };

  const adminItems: DashboardNavItem[] = isAdmin
    ? [{ key: "admin", label: t("app.nav.admin"), tab: t("app.nav.adminShort"), href: "/admin", icon: <ShieldCheck /> }]
    : [];

  // Erst wenn die Rolle bekannt ist, erscheinen die passenden Punkte - sonst blitzen kurz die falschen auf.
  const showRoleItems = !rolesQuery.isLoading && !(isAdmin && !hasMarketRole);
  const roleItems: DashboardNavItem[] = !showRoleItems
    ? [messages]
    : isHelper
      ? [
          { key: "marketplace", label: t("app.nav.findJobs"), tab: t("app.nav.findJobsShort"), href: "/marketplace", icon: <Search /> },
          { key: "orders", label: t("app.nav.myBookings"), tab: t("app.nav.myBookingsShort"), href: "/gigs", icon: <CalendarCheck /> },
          messages,
          ...partnersItem,
          { key: "earnings", label: t("app.nav.earnings"), href: "/earnings", icon: <Wallet /> },
          { key: "sell", label: t("app.nav.myListings"), href: "/sell", icon: <Package /> },
        ]
      : [
          // Zwei gleichwertige Wege zum Helfer: selbst suchen und buchen oder einen Auftrag einstellen.
          {
            key: "find-helpers",
            label: t("app.nav.findHelpers"),
            tab: t("app.nav.findHelpersShort"),
            tabPrimary: true,
            href: "/helpers",
            icon: <Search />,
          },
          {
            key: "create-gig",
            label: t("app.nav.postJob"),
            tab: t("app.nav.postJobShort"),
            tabPrimary: true,
            href: "/create-gig",
            icon: <Plus />,
          },
          { key: "my-gigs", label: t("app.nav.myJobs"), tab: t("app.nav.myJobsShort"), href: "/my-gigs", icon: <ClipboardList /> },
          // Kein Platz in der Leiste am Handy, dort unter "Mehr"
          { ...messages, tab: undefined },
          ...partnersItem,
          { key: "service-listings", label: t("app.nav.helperListings"), href: "/service-listings", icon: <Tags /> },
        ];

  // Bis der Ausweis geprüft ist, steht die Prüfung als eigener Punkt im Menü. Danach reicht das Profil.
  const guest = useGuest();
  const idStatus = useVerification({ enabled: !guest && hasMarketRole }).data?.status;
  const idItem: DashboardNavItem[] =
    idStatus && idStatus !== "verified" && idStatus !== "suspended"
      ? [
          {
            key: "id-check",
            label: t("app.verificationCard.verification"),
            href: "/profile",
            hash: "verification",
            icon: <IdCard />,
            badge: idStatus === "in_review" ? undefined : 1,
            secondary: true,
          },
        ]
      : [];

  const secondary: DashboardNavItem[] = [
    ...idItem,
    { key: "inbox", label: t("app.nav.notifications"), href: "/inbox", icon: <Bell />, secondary: true },
    ...(isHelper || !showRoleItems
      ? [
          {
            key: "service-listings",
            label: t("app.nav.helperListings"),
            href: "/service-listings",
            icon: <Tags />,
            secondary: true,
          },
        ]
      : []),
    { key: "profile", label: t("app.nav.profile"), href: "/profile", icon: <UserRound />, secondary: true },
  ];

  return {
    navItems: [...adminItems, overview, ...roleItems, ...secondary],
    isLoading: rolesQuery.isLoading,
  };
}
