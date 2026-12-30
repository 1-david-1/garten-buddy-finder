import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { LAST_FRAME } from "@/components/landing/garden-film";
import { GardenImage } from "@/components/landing/garden-image";
import { GardenStage } from "@/components/landing/garden-timeline";
import { TwoWays } from "@/components/landing/price-cards";
import { FoldCards } from "@/components/landing/fold-cards";
import { HelperLevels } from "@/components/landing/helper-levels";
import { HowItWorks } from "@/components/landing/how-it-works";
import { GardenJobs } from "@/components/landing/garden-jobs";
import { EDGE } from "@/components/landing/scroll";
import { GuestLine } from "@/components/guest/guest-entry";
import { Signpost } from "@/components/landing/signpost";
import { YouthSafety } from "@/components/landing/youth-safety";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Gartenhilfe Freiburg – der Marktplatz | GreenMatch" },
      {
        name: "description",
        content:
          "Der Marktplatz für Gartenhilfe in Freiburg: Leistungen zum Festpreis buchen, bei Auktionen bieten, Preise verhandeln oder Aufträge ausschreiben. Alle per Ausweis geprüft, Jugendliche mit Eltern-Freigabe. Kostenlos.",
      },
      { property: "og:title", content: "Gartenhilfe Freiburg – der Marktplatz | GreenMatch" },
      {
        property: "og:description",
        content: "Buchen, bieten, verhandeln: der Marktplatz für Gartenhilfe in Freiburg.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

/*
 * Startseite. Im Kopfbereich bleibt die Bühne beim Scrollen stehen, und der Garten wird vom Angebot bis zum fertigen Garten
 * hergerichtet. Darunter zeigen
 * Beispielkarten mit Preisen die zwei Wege zum Helfer. Beim Scrollen geht es weiter: Angebote kommen an, eine Ranke
 * wächst von Schritt zu Schritt, das Bild wechselt mit der Helfer-Stufe, und die Jugendschutz-Liste hakt sich ab.
 * Alles folgt dem Scrollen, nichts bewegt sich von selbst. Bei "Bewegung reduzieren" steht alles fertig da.
 */

function Landing() {
  // Solange der große Schriftzug zu sehen ist, braucht die Kopfleiste keinen zweiten.
  const [logo, setLogo] = useState(false);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav hideLogo={!logo} />
      <main>
        <Hero onLogo={setLogo} />
        <GardenJobs />
        <TwoWays />
        <HowItWorks />
        <HelperLevels />
        <YouthSafety />
        <Money />
        <Faq />
        <Finale />
      </main>
      <SiteFooter />
    </div>
  );
}

function Hero({ onLogo }: { onLogo: (visible: boolean) => void }) {
  const { t } = useI18n();
  return (
    <GardenStage
      onLogo={onLogo}
      intro={
        <h1 className="plate text-[2rem] lg:text-[2.75rem]">
          <span>{t("lp.hero.a")}</span>
        </h1>
      }
      actions={<Signpost />}
    />
  );
}

// Hier umschalten bzw. entfernen, sobald ein Punkt wirklich fertig ist.
const NEXT_ITEMS = ["escrow", "invoice"] as const;

function Money() {
  const { t } = useI18n();
  return (
    <section id="free" className="scroll-mt-16 px-4 pt-14 md:pt-24">
      <div className={`mx-auto max-w-6xl rounded-3xl bg-sun p-6 text-[#16241b] sm:p-10 lg:p-14 ${EDGE}`}>
        <div className="grid gap-6 lg:grid-cols-[auto_1fr] lg:items-center lg:gap-14">
          <p aria-hidden="true" className="whitespace-nowrap font-brand text-8xl leading-none sm:text-9xl lg:-rotate-3 lg:text-[11rem]">
            {t("lp.free.zero")}
          </p>
          <div>
            <h2 className="font-brand text-3xl leading-tight md:text-4xl">{t("lp.free.short.title")}</h2>
            <p className="mt-3 max-w-2xl text-lg leading-relaxed">{t("lp.free.sub")}</p>
          </div>
        </div>
        <h3 className="mt-10 font-brand text-xl">{t("lp.free.next")}</h3>
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {NEXT_ITEMS.map((key) => (
            <li key={key} className="rounded-2xl border-2 border-dashed border-[#16241b]/60 p-4 sm:p-5">
              <h4 className="font-semibold">{t(`lp.next.${key}.title`)}</h4>
              <p className="mt-1">{t(`lp.next.${key}.body`)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// Reihenfolge der Fragen (Nummern aus i18n). 12 = Wie funktionieren Festpreis, Auktion, Verhandlung?
const FAQ_ORDER = [5, 1, 2, 3, 4, 6, 8, 9, 10, 11, 7, 12] as const;

function Faq() {
  const { t } = useI18n();
  return (
    <section id="faq" className="scroll-mt-16 px-4 py-14 md:py-24">
      <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[22rem_1fr] lg:gap-16">
        <h2 className="font-brand text-3xl leading-tight md:text-5xl lg:sticky lg:top-28 lg:self-start">{t("lp.faq.title")}</h2>
        <FoldCards items={FAQ_ORDER.map((n) => ({ id: `q${n}`, q: t(`lp.faq.${n}.q`), a: t(`lp.faq.${n}.a`) }))} />
      </div>
    </section>
  );
}

/** Abschluss: der fertige Garten von oben und noch einmal beide Einstiege. */
function Finale() {
  const { t } = useI18n();
  return (
    <section className="overflow-hidden bg-success-soft px-4 pt-14 md:pt-20">
      <div className="mx-auto grid max-w-6xl items-center gap-4 lg:grid-cols-[26rem_1fr] lg:gap-8">
        <div className="lg:pb-20">
          <h2 className="font-brand text-3xl leading-tight [text-wrap:balance] md:text-5xl">{t("lp.end.title")}</h2>
          <p className="mb-7 mt-3 text-lg text-muted-foreground">{t("lp.end.body")}</p>
          <Signpost />
          <GuestLine className="mt-12" />
        </div>
        <div className="pb-6">
          <GardenImage
            frame={LAST_FRAME}
            sizes="(min-width: 1184px) 704px, (min-width: 1024px) calc(100vw - 30rem), 100vw"
            className="h-auto w-full"
          />
        </div>
      </div>
    </section>
  );
}
