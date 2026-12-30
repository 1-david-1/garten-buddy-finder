import { Check } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useReached } from "@/components/landing/scroll";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

const STEPS = [1, 2, 3, 4, 5, 6];

function Tick({ on, n }: { on: boolean; n?: number }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full border-2 font-brand transition-colors duration-300 motion-reduce:transition-none ${n ? "size-11 text-lg" : "size-7"} ${
        on ? "border-[#ffd84d] bg-[#ffd84d] text-[#16241b]" : n ? "border-white/50" : "border-[#16241b]/25"
      }`}
    >
      {on ? <Check className={n ? "size-6" : "size-4"} strokeWidth={3.5} /> : n}
    </span>
  );
}

/** Jugendschutz: Beim Lesen hakt sich die Checkliste ab. Erst wenn alles stimmt, darf der Auftrag starten. */
export function YouthSafety() {
  const { t } = useI18n();
  const { list, reached } = useReached<HTMLOListElement>(STEPS.length);
  const go = reached >= 5;

  return (
    <section
      id="safety"
      className="scroll-mt-16 bg-primary px-4 py-14 text-primary-foreground dark:[--primary-foreground:#e6eee4] dark:[--primary:#1b3a28] md:py-24"
    >
      <div className="mx-auto max-w-6xl">
        <h2 className="max-w-3xl font-brand text-3xl leading-tight md:text-5xl">{t("lp.safety.title")}</h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed">{t("lp.safety.sub")}</p>
        <div className="mt-10 grid gap-10 lg:mt-14 lg:grid-cols-[1fr_24rem] lg:gap-20">
          <ol ref={list}>
            {STEPS.map((n) => (
              <li key={n} className="flex gap-4 pb-9 last:pb-0 sm:gap-6 lg:pb-14">
                <Tick n={n} on={reached >= n} />
                <div className="pt-1.5">
                  <h3 className="font-brand text-xl leading-snug md:text-2xl">{t(`lp.safety.${n}.title`)}</h3>
                  <p className="mt-1.5 max-w-xl leading-relaxed">{t(`lp.safety.${n}.body`)}</p>
                </div>
              </li>
            ))}
          </ol>
          {/* Die Karte wiederholt nur die Schritte daneben, deshalb am Handy weg und für Vorleseprogramme stumm. */}
          <div aria-hidden="true" className="hidden lg:block">
            <div className="sticky top-[max(6rem,calc(50vh-13rem))] rounded-3xl border-2 border-[#16241b] bg-[#fdfdf8] p-6 text-[#16241b] shadow-[6px_6px_0_#0d1a12]">
              <p className="font-brand text-2xl">{t("lp.safety.card.title")}</p>
              <p className="mt-1 text-sm opacity-75">{t("lp.safety.card.example")}</p>
              <ul className="mt-5 space-y-3">
                {[1, 2, 3, 4, 5].map((n) => (
                  <li key={n} className="flex items-center gap-3 font-medium">
                    <Tick on={reached >= n} />
                    {t(`lp.safety.card.${n}`)}
                  </li>
                ))}
              </ul>
              <p
                className={`mt-6 rounded-2xl border-2 border-[#16241b] px-4 py-3 text-center font-brand text-lg transition-colors duration-500 motion-reduce:transition-none ${
                  go ? "bg-[#ffd84d]" : "border-dashed bg-transparent"
                }`}
              >
                {t(go ? "lp.safety.card.go" : "lp.safety.card.wait")}
              </p>
            </div>
          </div>
        </div>
        <div className="mt-12 grid gap-6 rounded-3xl bg-black/15 p-5 sm:p-7 lg:grid-cols-[1fr_auto] lg:items-center lg:gap-12">
          <p className="max-w-3xl leading-relaxed">{t("lp.safety.note")}</p>
          <Button asChild variant="outline" className="h-11 justify-self-start border-transparent px-5 text-foreground focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#16241b]">
            <Link to="/eltern-info">{t("lp.safety.parents")}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
