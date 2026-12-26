import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Gavel, Handshake, ShoppingBag, type LucideIcon } from "lucide-react";
import { EDGE, useArrivals } from "@/components/landing/scroll";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import bed from "@/assets/garten/karte-beet.webp";
import lawn from "@/assets/garten/karte-rasen.webp";
import leaves from "@/assets/garten/karte-laub.webp";

/**
 * Die zwei Wege zum Helfer, gleich groß und gleich wichtig: fertiges Angebot buchen oder Auftrag erstellen.
 * Alle Karten sind Beispiele und stehen auch so da. Keine erfundenen Personen oder Bewertungen einbauen.
 */

const OFFERS: { type: "fixed" | "auction" | "negotiable"; icon: LucideIcon; photo: string; look: string }[] = [
  { type: "fixed", icon: ShoppingBag, photo: leaves, look: "bg-card lg:-rotate-[1.5deg]" },
  { type: "auction", icon: Gavel, photo: lawn, look: "bg-sun text-[#16241b] lg:rotate-1" },
  { type: "negotiable", icon: Handshake, photo: bed, look: "bg-success-soft lg:-rotate-1" },
];

const BIDS = [
  { price: "lp.ways.bid.1", look: "bg-card -rotate-6" },
  { price: "lp.ways.bid.2", look: "bg-sun text-[#16241b] rotate-3" },
  { price: "lp.ways.bid.3", look: "bg-success-soft -rotate-3" },
];

function Way({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  const { user } = useAuth();
  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr] lg:gap-12">
      <div>
        <h3 className="font-brand text-2xl">{title}</h3>
        <p className="mt-2 text-muted-foreground">{body}</p>
        {!user && (
          <Button asChild className="mt-5 h-11 px-5">
            <Link to="/auth" search={{ mode: "signup", role: "customer" }}>
              {title}
            </Link>
          </Button>
        )}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function TwoWays() {
  const { t } = useI18n();
  // Die Angebote kommen beim Scrollen eins nach dem anderen an.
  const { list: bids, reached } = useArrivals<HTMLUListElement>(BIDS.length);
  return (
    <section id="ways" className="scroll-mt-16 px-4 py-14 md:py-20">
      <div className="mx-auto max-w-6xl">
        <h2 className="font-brand text-3xl leading-tight md:text-4xl">{t("lp.ways.title")}</h2>
        <p className="mt-3 max-w-2xl text-muted-foreground">{t("lp.ways.example")}</p>

        <div className="mt-10 space-y-16">
          <Way title={t("lp.ways.find.title")} body={t("lp.ways.find.body")}>
            <ul className="grid gap-7 sm:grid-cols-2 md:grid-cols-3 md:gap-6">
              {OFFERS.map(({ type, icon: Icon, photo, look }) => (
                <li key={type} className={`flex flex-col overflow-hidden rounded-2xl ${EDGE} ${look}`}>
                  <img src={photo} alt="" width={800} height={480} loading="lazy" className="aspect-[5/3] w-full border-b-2 border-[#16241b] object-cover" />
                  <div className="flex-1 p-4">
                    <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#16241b] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#16241b]">
                      <Icon className="size-3.5" aria-hidden="true" />
                      {t(`lp.market.${type}.label`)}
                    </span>
                    <h4 className="mt-3 font-brand text-xl leading-tight">{t(`lp.market.${type}.title`)}</h4>
                    <p className="mt-1.5 text-[0.9375rem] leading-snug opacity-85">{t(`lp.market.${type}.how`)}</p>
                  </div>
                  <div className="flex items-end justify-between gap-3 border-t-2 border-dashed border-current/50 px-4 py-3">
                    <span className="whitespace-nowrap font-brand text-2xl leading-none">{t(`lp.market.${type}.price`)}</span>
                    <span className="text-right text-xs font-medium">{t(`lp.market.${type}.note`)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </Way>

          <Way title={t("lp.ways.post.title")} body={t("lp.ways.post.body")}>
            <div className="flex flex-col gap-7 rounded-2xl border-2 border-dashed border-foreground/60 p-5 sm:p-7 md:flex-row md:items-center md:justify-between">
              <div className="max-w-sm">
                <h4 className="font-brand text-xl leading-tight">{t("lp.ways.job.title")}</h4>
                <p className="mt-1.5 text-muted-foreground">{t("lp.ways.job.body")}</p>
              </div>
              <div className="shrink-0">
                <p className="mb-3 text-sm font-medium">{t("lp.ways.bids")}</p>
                <ul ref={bids} className="flex gap-3">
                  {BIDS.map(({ price, look }, i) => (
                    <li key={price} className={`flex size-19 transition-[opacity,scale] duration-300 ease-out motion-reduce:transition-none ${reached > i ? "" : "scale-50 opacity-0"} items-center justify-center rounded-full font-brand text-lg sm:size-22 sm:text-xl ${EDGE} ${look}`}>
                      {t(price)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Way>
        </div>
      </div>
    </section>
  );
}
