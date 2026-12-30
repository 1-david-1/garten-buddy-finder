import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { startPage } from "@/lib/start-page";
import { LogOut } from "lucide-react";
import { LanguageSwitch } from "@/components/language-switch";
import { ThemeButton } from "@/components/theme-switch";
import { Button } from "@/components/ui/button";

/** hideLogo: auf der Startseite, solange dort der große Schriftzug zu sehen ist */
export function SiteNav({ hideLogo = false }: { hideLogo?: boolean }) {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  // Auf der Anmeldeseite selbst wäre ein zweiter Anmelde-Knopf nur verwirrend.
  const onAuthPage = useRouterState({ select: (s) => s.location.pathname === "/auth" });

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background px-4">
      <div className="mx-auto flex h-14 max-w-6xl md:h-16 items-center justify-between">
        <Link to="/" className={`font-brand text-base text-primary focus-visible:opacity-100 min-[400px]:text-xl md:text-2xl ${hideLogo ? "opacity-0" : ""}`}>
          GreenMatch
        </Link>
        <nav className="hidden items-center gap-7 text-muted-foreground lg:flex">
          <a href="/#how" className="hover:text-foreground">
            {t("nav.how")}
          </a>
          <a href="/#helpers" className="hover:text-foreground">
            {t("nav.helpers")}
          </a>
          <a href="/#safety" className="hover:text-foreground">
            {t("nav.trust")}
          </a>
          <a href="/#faq" className="hover:text-foreground">
            {t("nav.faq")}
          </a>
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <LanguageSwitch />
          {/* Auf sehr schmalen Handys reicht der Platz nicht für alles. */}
          <span className="max-[374px]:hidden">
            <ThemeButton />
          </span>
          {user ? (
            <>
              <Button variant="ghost" size="sm" className="max-sm:px-2" onClick={() => navigate({ to: startPage(user) })}>
                {t("nav.dashboard")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                aria-label={t("nav.signout")}
                className="max-sm:px-2.5"
                onClick={async () => {
                  await signOut();
                  navigate({ to: "/" });
                }}
              >
                <LogOut aria-hidden className="sm:hidden" />
                <span className="max-sm:hidden">{t("nav.signout")}</span>
              </Button>
            </>
          ) : onAuthPage ? null : (
            <>
              <Button variant="outline" size="sm" onClick={() => navigate({ to: "/auth" })}>
                {t("nav.signin")}
              </Button>
              <Button
                size="sm"
                className="hidden sm:inline-flex"
                onClick={() => navigate({ to: "/auth", search: { mode: "signup" } })}
              >
                {t("nav.signup")}
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
