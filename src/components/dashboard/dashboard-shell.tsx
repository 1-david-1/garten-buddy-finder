import { createContext, useContext, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { usePathname } from "@/hooks/use-pathname";
import { ArrowLeft, Bell, ClipboardList, Footprints, Home, LogOut, Menu, MessageSquare, UserRound, Wallet, ZoomIn } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { GuestAccountButtons, GuestBar } from "@/components/guest/guest-bar";
import { useGuest } from "@/components/guest/guest-context";
import { NotificationBell } from "@/components/notification-bell";
import { LanguageSwitch } from "@/components/language-switch";
import { ThemeSwitch } from "@/components/theme-switch";
import { useAppTour } from "@/components/tour/app-tour";
import { useSimpleRole } from "@/hooks/use-simple-role";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { usesSimpleView } from "@/lib/simple-choice";

/** Unterpunkt im Menü, z. B. ein einzelner Kunde oder Helfer */
export interface DashboardNavSubItem {
  key: string;
  label: string;
  href: string;
  /** Zahl, die auf etwas hinweist, das auf dich wartet (z. B. offene Anfragen) */
  badge?: number;
}

export interface DashboardNavItem {
  key: string;
  label: string;
  href: string;
  /** Stelle auf der Seite, zu der es geht */
  hash?: string;
  icon: ReactNode;
  /** Aufklappbare Unterpunkte (unter dem Hauptpunkt eingerückt) */
  children?: DashboardNavSubItem[];
  /** Zahl am Hauptpunkt, z. B. Summe der offenen Aufgaben */
  badge?: number;
  /** Kurzer Name für die Leiste am Handy. Nur Punkte mit diesem Namen erscheinen dort. */
  tab?: string;
  /** Hebt den Punkt in der Leiste am Handy hervor (die eine Hauptaktion). */
  tabPrimary?: boolean;
  /** Selten gebraucht: steht in der Seitenleiste abgesetzt weiter unten. */
  secondary?: boolean;
}

const DashboardShellContext = createContext(false);

/** Führt Auftraggeber und Helfer zur einfachen Ansicht mit großer Schrift. Eltern haben den Weg auf ihrer eigenen Seite. */
function SimpleViewLink() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { role: simpleRole } = useSimpleRole();
  if (!simpleRole || usesSimpleView(user?.id)) return null;
  return (
    <Link
      to="/einfach"
      className="flex min-h-10 items-center rounded-md px-1 text-sm leading-tight max-[429px]:text-xs max-sm:w-min sm:whitespace-nowrap font-medium text-primary underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-[389px]:hidden"
    >
      {t("nav.tooComplicated")}
    </Link>
  );
}

/**
 * Derselbe Weg als breite Zeile unter der Kopfzeile: auf schmalen Bildschirmen (auch bei vergrößerter Anzeige), wo der Link
 * oben keinen Platz hat, und überall für alle, die sonst die einfache Ansicht benutzen.
 */
function SimpleViewBar() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { role: simpleRole } = useSimpleRole();
  if (!simpleRole) return null;
  const back = usesSimpleView(user?.id);
  return (
    <Link
      to="/einfach"
      className={cn(
        "flex items-center justify-center gap-2 border-b border-border bg-secondary px-4 py-2 text-center font-semibold text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        back ? "min-h-14 text-xl" : "min-h-12 text-base min-[390px]:hidden",
      )}
    >
      {back && <ArrowLeft aria-hidden className="size-6 shrink-0" />}
      {t(back ? "app.simpleView.backToSimple" : "app.simpleView.openSimple")}
    </Link>
  );
}

function useSignOutToHome() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  return async () => {
    await signOut();
    navigate({ to: "/" });
  };
}

/** Abmelden steht sichtbar im Menü links (am Handy unter "Mehr"), nicht nur hinter dem Konto-Kreis. */
function SignOutItem() {
  const { t } = useI18n();
  const signOutToHome = useSignOutToHome();
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          tooltip={t("nav.signout")}
          className="h-11 md:h-9"
          onClick={() => {
            setOpenMobile(false);
            void signOutToHome();
          }}
        >
          <LogOut />
          <span>{t("nav.signout")}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/** Alles rund um das eigene Konto an einer Stelle: Profil, einfache Ansicht, Abmelden. */
function AccountMenu() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { role: simpleRole } = useSimpleRole();
  const { audience, start: startTour } = useAppTour();
  const signOutToHome = useSignOutToHome();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("app.dashboardShell.myAccount")}
        data-tour="account"
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-primary hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {(user?.email ?? "?").slice(0, 2).toUpperCase()}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="truncate font-normal text-muted-foreground">{user?.email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="min-h-10">
          <Link to="/profile">
            <UserRound />
            {t("app.common.myProfile")}
          </Link>
        </DropdownMenuItem>
        {simpleRole && (
          <DropdownMenuItem asChild className="min-h-10">
            <Link to="/einfach">
              <ZoomIn />
              {t("app.dashboardShell.simpleView")}
            </Link>
          </DropdownMenuItem>
        )}
        {audience && (
          <DropdownMenuItem className="min-h-10" onSelect={() => startTour()}>
            <Footprints />
            {t("app.tour.start")}
          </DropdownMenuItem>
        )}
        <div className="p-2">
          <ThemeSwitch />
        </div>
        <DropdownMenuItem
          className="min-h-10"
          onSelect={() => void signOutToHome()}
        >
          <LogOut />
          {t("nav.signout")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const countBadge =
  "flex h-5 min-w-5 items-center justify-center rounded-full bg-sun px-1.5 text-xs font-semibold tabular-nums text-foreground";

/** Feste Leiste am unteren Rand (nur Handy): die vier wichtigsten Punkte und "Mehr" für alles Übrige. */
function MobileTabBar({ items, activeKey }: { items: DashboardNavItem[]; activeKey: string }) {
  const { t } = useI18n();
  const { setOpenMobile, openMobile } = useSidebar();
  const tabs = items.filter((i) => i.tab).slice(0, 4);
  const hidden = items.filter((i) => !tabs.includes(i));
  const waiting = hidden.reduce((n, i) => n + (i.badge ?? 0), 0);
  const cell =
    "relative flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[12px] tracking-tight font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&_svg]:size-[22px]";
  return (
    <nav
      aria-label={t("app.dashboardShell.mainSections")}
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {tabs.map((item) => {
        const active = item.key === activeKey;
        return (
          <Link
            key={item.key}
            to={item.href}
            data-tour={`nav-${item.key}`}
            aria-current={active ? "page" : undefined}
            className={cn(cell, active ? "text-primary" : "text-muted-foreground")}
          >
            <span
              className={cn(
                "flex h-7 w-12 items-center justify-center rounded-full",
                active && !item.tabPrimary && "bg-sidebar-accent",
                item.tabPrimary && "bg-primary text-primary-foreground",
              )}
            >
              {item.icon}
            </span>
            <span className="max-w-full truncate max-[359px]:text-[11px] max-[359px]:tracking-tight">{item.tab}</span>
            {item.badge ? <span className={cn(countBadge, "absolute right-2 top-1")}>{item.badge}</span> : null}
          </Link>
        );
      })}
      <button
        type="button"
        data-tour="nav-more"
        aria-expanded={openMobile}
        onClick={() => setOpenMobile(true)}
        className={cn(cell, hidden.some((i) => i.key === activeKey) ? "text-primary" : "text-muted-foreground")}
      >
        <span
          className={cn(
            "flex h-7 w-12 items-center justify-center rounded-full",
            hidden.some((i) => i.key === activeKey) && "bg-sidebar-accent",
          )}
        >
          <Menu />
        </span>
        {t("app.dashboardShell.more")}
        {waiting > 0 && (
          <span className={cn(countBadge, "absolute right-2 top-1")} aria-label={t("app.dashboardShell.open", { waiting })}>
            {waiting}
          </span>
        )}
      </button>
    </nav>
  );
}

function NavList({ items, activeKey }: { items: DashboardNavItem[]; activeKey: string }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const close = () => setOpenMobile(false);
  return (
    <SidebarMenu>
      {items.map((item) => (
        <SidebarMenuItem key={item.key}>
          <SidebarMenuButton asChild isActive={item.key === activeKey} tooltip={item.label} className="h-11 md:h-9">
            <Link to={item.href} hash={item.hash} data-tour={`nav-${item.key}`} onClick={close}>
              {item.icon}
              <span>{item.label}</span>
            </Link>
          </SidebarMenuButton>
          {item.badge ? (
            <SidebarMenuBadge className="top-3 rounded-full bg-sun text-foreground md:top-2 peer-hover/menu-button:text-foreground peer-data-[active=true]/menu-button:text-foreground">
              {item.badge}
            </SidebarMenuBadge>
          ) : null}
          {item.children && item.children.length > 0 && (
            <SidebarMenuSub>
              {item.children.map((child) => (
                <SidebarMenuSubItem key={child.key}>
                  <SidebarMenuSubButton asChild isActive={pathname === child.href} className="h-10 md:h-8">
                    <Link to={child.href} onClick={close}>
                      <span>{child.label}</span>
                      {child.badge ? <span className={cn(countBadge, "ml-auto")}>{child.badge}</span> : null}
                    </Link>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ))}
            </SidebarMenuSub>
          )}
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

export function DashboardShell({
  navItems,
  activeKey = "dashboard",
  children,
}: {
  /** Name der Seite. Sichtbar steht er als Überschrift auf der Seite selbst. */
  title?: string;
  navItems?: DashboardNavItem[];
  activeKey?: string;
  children: ReactNode;
}) {
  const isInsideShell = useContext(DashboardShellContext);
  const guest = useGuest();
  const { t } = useI18n();

  if (isInsideShell) {
    return <>{children}</>;
  }

  const defaultNavItems: DashboardNavItem[] = [
    { key: "dashboard", label: t("dashboard.nav.dashboard"), tab: t("dashboard.nav.dashboard"), href: "/dashboard", icon: <Home /> },
    { key: "orders", label: t("dashboard.nav.orders"), tab: t("app.common.jobs"), href: "/gigs", icon: <ClipboardList /> },
    { key: "messages", label: t("app.common.messages"), tab: t("app.common.messages"), href: "/messages", icon: <MessageSquare /> },
    { key: "earnings", label: t("dashboard.nav.earnings"), href: "/earnings", icon: <Wallet /> },
    { key: "inbox", label: t("app.common.notifications"), href: "/inbox", icon: <Bell />, secondary: true },
  ];

  const items = navItems ?? defaultNavItems;
  const secondary = items.filter((i) => i.secondary);

  return (
    <DashboardShellContext.Provider value={true}>
      <SidebarProvider>
        <Sidebar collapsible="icon">
          <SidebarHeader className="h-16 justify-center px-3 group-data-[collapsible=icon]:hidden">
            <Link to="/" className="w-fit rounded-md px-1 font-brand text-xl text-primary">
              GreenMatch
            </Link>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <NavList items={items.filter((i) => !i.secondary)} activeKey={activeKey} />
            </SidebarGroup>
            <SidebarGroup className="gap-1 border-t border-sidebar-border pt-3">
              {secondary.length > 0 && <NavList items={secondary} activeKey={activeKey} />}
              {!guest && <SignOutItem />}
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter className="px-4 pb-4 group-data-[collapsible=icon]:hidden">
            <ThemeSwitch />
          </SidebarFooter>
        </Sidebar>

        <SidebarInset className="min-w-0">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-border bg-background px-4 md:h-16">
            <SidebarTrigger className="-ml-2 hidden size-10 md:inline-flex" />
            <Link to="/dashboard" className="font-brand text-base text-primary min-[430px]:text-lg md:hidden">
              GreenMatch
            </Link>
            <div className="flex items-center gap-1 min-[430px]:gap-2 sm:gap-3">
              {!guest && <SimpleViewLink />}
              <LanguageSwitch />
              {guest ? (
                <GuestAccountButtons />
              ) : (
                <>
                  <NotificationBell />
                  <AccountMenu />
                </>
              )}
            </div>
          </header>
          <GuestBar />
          {!guest && <SimpleViewBar />}
          <main className="mx-auto w-full max-w-6xl px-4 py-6 md:px-6 md:py-8">{children}</main>
          <footer className="mx-auto w-full max-w-6xl px-4 pb-tabbar text-sm text-muted-foreground md:px-6 md:pb-8">
            <p className="max-w-2xl border-t border-border pt-4">
              {t("app.free.note")} {t("app.pay.soon")}
            </p>
          </footer>
        </SidebarInset>
        <MobileTabBar items={items} activeKey={activeKey} />
      </SidebarProvider>
    </DashboardShellContext.Provider>
  );
}
