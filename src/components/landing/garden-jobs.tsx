import { Link } from "@tanstack/react-router";
import { useArrivals } from "@/components/landing/scroll";
import { useI18n } from "@/lib/i18n";
import bed from "@/assets/garten/fenster-beet.webp";
import hedge from "@/assets/garten/fenster-hecke.webp";
import lawn from "@/assets/garten/fenster-rasen.webp";
import leaves from "@/assets/garten/fenster-laub.webp";

const JOBS = [
  { key: "leaves", photo: leaves },
  { key: "bed", photo: bed },
  { key: "lawn", photo: lawn },
  { key: "hedge", photo: hedge },
] as const;

/** Die Wand des Gartenhauses: Beim Scrollen gehen die Klappläden auf, in jedem Fenster ist eine Arbeit zu sehen. */
export function GardenJobs() {
  const { t } = useI18n();
  const { list, reached } = useArrivals<HTMLUListElement>(JOBS.length);
  return (
    <section className="facade">
      <div aria-hidden="true" className="facade-roof" />
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-10 md:pb-24 md:pt-16">
        <ul ref={list} className="grid grid-cols-2 gap-x-4 gap-y-12 sm:gap-x-8 md:grid-cols-4 md:gap-x-4 lg:gap-x-8">
          {JOBS.map(({ key, photo }, i) => (
            <li key={key} className="facade-item" data-open={reached > i}>
              <div className="facade-window">
                <img src={photo} alt="" width={600} height={720} loading="lazy" className="size-full object-cover dark:brightness-75" />
                <span aria-hidden="true" className="shutter shutter-left" />
                <span aria-hidden="true" className="shutter shutter-right" />
              </div>
              <h3 className="mt-8 text-center font-brand text-xl leading-tight lg:text-2xl">{t(`lp.jobs.${key}`)}</h3>
            </li>
          ))}
        </ul>
        <div className="mt-14 grid gap-5 md:mt-20 md:grid-cols-[1fr_1.15fr] md:gap-14">
          <h2 className="font-brand text-3xl leading-[1.08] [text-wrap:balance] md:text-5xl">{t("lp.jobs.title")}</h2>
          <div className="text-lg leading-relaxed">
            <p>{t("lp.jobs.body")}</p>
            <p className="mt-4">
              {t("lp.hero.pilot")}{" "}
              <Link to="/freiburg" className="font-semibold underline decoration-2 underline-offset-4">
                {t("lp.hero.pilot.link")}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
