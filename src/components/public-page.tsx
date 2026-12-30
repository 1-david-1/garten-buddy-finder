import type { ReactNode } from "react";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";

/**
 * Gemeinsamer Rahmen für öffentliche Informationsseiten (ohne Login):
 * Kopfzeile mit Logo, schmale Textspalte und Fußzeile mit allen Informationsseiten,
 * damit jede Seite von jeder anderen und von der Startseite aus erreichbar ist.
 */
export function PublicPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      <main lang="de" className="mx-auto hyphens-auto break-words max-w-3xl space-y-5 px-4 py-10 text-[1.0625rem] leading-relaxed md:py-14">
        <h1 className="font-brand text-[2rem] leading-tight [text-wrap:balance] sm:text-4xl">{title}</h1>
        {children}
      </main>

      <SiteFooter />
    </div>
  );
}
