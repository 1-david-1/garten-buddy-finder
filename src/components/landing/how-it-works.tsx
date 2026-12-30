import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { EDGE, useReached } from "@/components/landing/scroll";
import { GuestLine } from "@/components/guest/guest-entry";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { startPage } from "@/lib/start-page";
import { useI18n } from "@/lib/i18n";

/** Nummer als Blüte: erst Knospe, beim Erreichen geht sie auf. */
function Bloom({ n, open }: { n: number; open: boolean }) {
  return (
    <span aria-hidden="true" className="relative z-[1] flex size-16 shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 64 64"
        className={`absolute inset-0 transition-transform duration-500 ease-out motion-reduce:transition-none ${open ? "" : "scale-[.45] -rotate-45"}`}
      >
        {Array.from({ length: 9 }, (_, i) => (
          <ellipse key={i} cx="32" cy="13" rx="8.5" ry="12" transform={`rotate(${i * 40} 32 32)`} className="fill-white stroke-[#16241b] dark:fill-[#f3f0dc]" strokeWidth="1.6" />
        ))}
      </svg>
      <span
        className={`relative flex size-9 items-center justify-center rounded-full border-2 border-[#16241b] font-brand text-lg text-[#16241b] transition-colors duration-500 ${open ? "bg-[#ffd84d]" : "bg-[#b9d9a4]"}`}
      >
        {n}
      </span>
    </span>
  );
}

/** So läuft es: Beim Scrollen wächst eine Ranke von Schritt zu Schritt. */
export function HowItWorks() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [side, setSide] = useState<"customer" | "helper">("customer");
  const { list, reached } = useReached<HTMLOListElement>(3);

  return (
    <section id="how" className="scroll-mt-16 bg-success-soft px-4 py-14 md:py-24">
      <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[24rem_1fr] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2 className="font-brand text-3xl leading-tight md:text-5xl">{t("nav.how")}</h2>
          <div className={`mt-6 grid max-w-md grid-cols-2 overflow-hidden rounded-2xl bg-white dark:bg-card ${EDGE}`}>
            {(["customer", "helper"] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={side === r}
                onClick={() => setSide(r)}
                className={`min-h-14 px-3 py-2 font-semibold leading-tight [text-wrap:balance] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring sm:px-5 ${
                  side === r ? "bg-sun text-[#16241b] focus-visible:ring-[#16241b]" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t(`lp.paths.${r}.title`)}
              </button>
            ))}
          </div>
          <Button asChild className="mt-8 hidden h-11 px-5 lg:inline-flex" variant="outline">
            {user ? (
              <Link to={startPage(user)}>{t("lp.hero.cta.dashboard")}</Link>
            ) : (
              <Link to="/auth" search={{ mode: "signup", role: side }}>
                {t(`lp.paths.${side}.cta`)}
              </Link>
            )}
          </Button>
          <GuestLine side={side} className="mt-4 hidden lg:block" />
        </div>

        <div className="relative">
          {/* Ranke hinter den Blüten; --p schreibt useReached an die Liste, sie steht deshalb in der Liste selbst (::before) */}
          <ol ref={list} className="vine relative">
            {[1, 2, 3].map((n) => (
              <li key={n} className="flex gap-4 pb-16 last:pb-0 sm:gap-6 lg:pb-28">
                <Bloom n={n} open={reached >= n} />
                <div className="pt-3.5">
                  <h3 className="font-brand text-2xl leading-tight">{t(`lp.paths.${side}.${n}`)}</h3>
                  <p className="mt-2 max-w-xl text-lg leading-relaxed text-muted-foreground">{t(`lp.paths.${side}.${n}.body`)}</p>
                </div>
              </li>
            ))}
          </ol>
          <Button asChild className="mt-10 h-11 px-5 lg:hidden" variant="outline">
            {user ? (
              <Link to={startPage(user)}>{t("lp.hero.cta.dashboard")}</Link>
            ) : (
              <Link to="/auth" search={{ mode: "signup", role: side }}>
                {t(`lp.paths.${side}.cta`)}
              </Link>
            )}
          </Button>
          <GuestLine side={side} className="mt-4 lg:hidden" />
        </div>
      </div>
    </section>
  );
}
