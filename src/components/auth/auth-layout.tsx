import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { GardenScene, SkyBehindForm } from "@/components/auth/garden-scene";
import { LanguageSwitch } from "@/components/language-switch";
import { ThemeButton } from "@/components/theme-switch";
import { rememberLogo } from "@/lib/logo-flight";

/**
 * Anmelden, Registrieren und neues Passwort: Das Formular steht ohne eigenen Kasten im Garten.
 * Am Computer füllt der Garten die ganze Seite. Am Handy und Tablet steht das Formular frei davor, und der Garten steht immer auf derselben Höhe (.auth-page in
 * styles.css): Ist das Formular länger, wie beim Registrieren, ragt es ins Bild hinein, statt den Garten nach unten zu schieben.
 */
export function AuthLayout({ progress = 0, children }: { progress?: number; children: ReactNode }) {
  // Solange jemand ein verdecktes Passwort eintippt, sind am Haus die Rollos unten.
  const [blinds, setBlinds] = useState(false);
  // Geht es von hier zurück zur Startseite, fliegt das Logo mit und wird dort wieder zum großen Schriftzug.
  const logo = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    const el = logo.current;
    return () => {
      if (el) rememberLogo(el);
    };
  }, []);
  return (
    <div className="garden-scene auth-page relative flex min-h-dvh flex-col bg-(--s-sky) text-foreground">
      <GardenScene view="wide" progress={progress} blinds={blinds} className="fixed inset-0 hidden size-full lg:block" />
      <SkyBehindForm />
      <div className="auth-garden lg:hidden">
        <GardenScene view="phone" progress={progress} blinds={blinds} className="block aspect-[800/674] w-full sm:hidden" />
        <GardenScene view="tablet" progress={progress} blinds={blinds} className="hidden aspect-[1250/674] w-full sm:block" />
      </div>
      <header className="relative flex h-14 items-center justify-between px-4 sm:px-8 lg:h-20">
        <Link ref={logo} to="/" className="font-brand text-lg text-primary min-[360px]:text-xl md:text-2xl">
          GreenMatch
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <ThemeButton />
        </div>
      </header>
      <main
        className="relative flex flex-1 flex-col px-4 pb-10 pt-6 sm:px-8 lg:w-[45%] lg:justify-center lg:pb-10 lg:pt-0"
        onFocus={(e) => setBlinds(e.target.matches('input[type="password"]'))}
        onBlur={() => setBlinds(false)}
      >
        <div className="relative isolate mx-auto w-full max-w-[25rem]">
          {children}
        </div>
      </main>
    </div>
  );
}
