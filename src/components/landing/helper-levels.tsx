import { Check, ShieldCheck } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { FoldCards } from "@/components/landing/fold-cards";
import { EDGE, useActiveItem } from "@/components/landing/scroll";
import { useI18n } from "@/lib/i18n";
import youth from "@/assets/garten/helfer-jugend.webp";
import adult from "@/assets/garten/helfer-nachbar.webp";
import pro from "@/assets/garten/helfer-profi.webp";

/** Die Altersregeln stehen in i18n (lp.levels.youth.point.*) und müssen zu den Regeln der App passen. */
const LEVELS = [
  { key: "youth", photo: youth, points: 4, look: "bg-sun text-[#16241b]" },
  { key: "adult", photo: adult, points: 2, look: "bg-card" },
  { key: "pro", photo: pro, points: 2, look: "bg-success-soft" },
] as const;

/** Wer hilft: Das Bild bleibt stehen und wechselt beim Scrollen mit der Stufe, die man gerade liest. */
export function HelperLevels() {
  const { t } = useI18n();
  const { list, active } = useActiveItem<HTMLUListElement>();
  const jump = (i: number) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.current?.children[i]?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  };

  return (
    <section id="helpers" className="scroll-mt-16 px-4 py-14 md:py-20">
      <div className="mx-auto max-w-6xl">
        <h2 className="font-brand text-3xl leading-tight md:text-5xl">{t("lp.levels.short.title")}</h2>
        <p className="mt-3 max-w-2xl text-lg text-muted-foreground">{t("lp.check.sub")}</p>

        <div className="mt-8 lg:mt-4 lg:grid lg:grid-cols-2 lg:gap-14">
          <div className="sticky top-14 z-10 -mx-4 bg-background px-4 pb-4 pt-3 lg:static lg:z-auto lg:mx-0 lg:p-0">
            <div className="lg:sticky lg:top-[max(5.5rem,calc(50vh-17rem))] lg:pr-2">
              <div className={`relative mx-auto h-[36svh] max-w-[34rem] overflow-hidden rounded-3xl lg:aspect-square lg:h-auto lg:max-h-[34rem] lg:w-full ${EDGE}`}>
                {LEVELS.map(({ key, photo }, i) => (
                  <img
                    key={key}
                    src={photo}
                    alt={active === i ? t(`lp.levels.${key}.alt`) : ""}
                    width={1000}
                    height={1000}
                    loading="lazy"
                    className={`absolute inset-0 size-full object-cover object-[50%_25%] transition-[opacity,scale] duration-500 motion-reduce:transition-none ${
                      active === i ? "" : "scale-105 opacity-0"
                    }`}
                  />
                ))}
                <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1.5 p-3">
                  {LEVELS.map(({ key }, i) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active === i}
                      onClick={() => jump(i)}
                      className={`min-h-11 rounded-full border-2 border-[#16241b] px-2.5 text-sm font-semibold text-[#16241b] transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring sm:px-4 ${
                        active === i ? "bg-[#ffd84d]" : "bg-white"
                      }`}
                    >
                      {t(`lp.levels.${key}.tab`)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <ul ref={list}>
            {LEVELS.map(({ key, points, look }) => (
              <li
                key={key}
                className="flex scroll-mt-[calc(36svh+6rem)] flex-col justify-start pb-16 pt-2 last:pb-4 lg:min-h-[80vh] lg:scroll-mt-16 lg:justify-center lg:py-10 lg:last:pb-10"
              >
                <div className={`rounded-3xl p-5 sm:p-7 ${EDGE} ${look}`}>
                  <h3 className="font-brand text-2xl md:text-3xl">{t(`lp.levels.${key}.title`)}</h3>
                  <p className="mt-2 text-lg">{t(`lp.levels.${key}.intro`)}</p>
                  <ul className="mt-4 space-y-2.5">
                    {Array.from({ length: points }, (_, n) => (
                      <li key={n} className="flex gap-2.5">
                        <Check className="mt-0.5 size-5 shrink-0" strokeWidth={3} aria-hidden="true" />
                        {t(`lp.levels.${key}.point.${n + 1}`)}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-5 flex gap-2.5 border-t-2 border-dashed border-current/40 pt-4 text-[0.9375rem]">
                    <ShieldCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                    <span>
                      <span className="font-semibold">{t("lp.levels.checked")}</span> {t(`lp.levels.${key}.check`)}
                    </span>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div id="pruefung" className="mt-10 grid scroll-mt-20 gap-6 lg:grid-cols-[22rem_1fr] lg:gap-16">
          <div>
            <h3 className="font-brand text-2xl">{t("lp.check.title")}</h3>
            <p className="mt-3">
              <Link to="/vermittler" className="inline-block py-2 font-medium underline underline-offset-4">
                {t("lp.check.link")}
              </Link>
            </p>
          </div>
          <FoldCards items={[1, 2, 3].map((n) => ({ id: `c${n}`, q: t(`lp.check.${n}.title`), a: t(`lp.check.${n}.body`) }))} />
        </div>
      </div>
    </section>
  );
}
