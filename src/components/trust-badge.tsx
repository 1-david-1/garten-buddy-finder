import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  Circle,
  Flower2,
  Sprout,
  TreeDeciduous,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { EDGE } from "@/components/landing/scroll";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { OPERATOR } from "@/lib/operator";
import {
  allowedCancellations,
  MIN_RATINGS,
  nextTrustLevel,
  TRUST_RULES,
  trustChecks,
  type TrustCheckKey,
  type TrustFacts,
  type TrustLevel,
} from "@/lib/trust";
import { getMyTrust } from "@/lib/trust.functions";
import { cn } from "@/lib/utils";

/*
 * Das Vertrauens-Schild (Regeln: lib/trust.ts): ein kleines Holzschild wie die Preisschilder der Startseite.
 * Butterblume ist tabu, die heißt überall "hier musst du etwas tun".
 */

const LOOK: Record<
  TrustLevel,
  { label: string; icon: LucideIcon; paint: string }
> = {
  new: {
    label: "app.trust.new",
    icon: Sprout,
    paint: "bg-card text-foreground",
  },
  reliable: {
    label: "app.trust.reliable",
    icon: Flower2,
    paint: "bg-success-soft text-foreground",
  },
  proven: {
    label: "app.trust.proven",
    icon: TreeDeciduous,
    paint: "bg-[var(--shutter)] text-white",
  },
};

function Sign({
  level,
  size = "sm",
  className,
}: {
  level: TrustLevel;
  size?: "sm" | "lg";
  className?: string;
}) {
  const { t } = useI18n();
  const { label, icon: Icon, paint } = LOOK[level];
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center whitespace-nowrap rounded-[0.55em_0.2em_0.6em_0.25em] border-2 border-[#16241b] font-semibold leading-tight dark:border-[#587062]",
        size === "sm"
          ? "gap-1.5 px-2 py-1 text-sm shadow-[2px_2px_0_var(--edge-shadow)]"
          : "gap-2 px-3 py-1.5 text-lg shadow-[3px_3px_0_var(--edge-shadow)]",
        paint,
        className,
      )}
    >
      <Icon
        aria-hidden
        className={cn("shrink-0", size === "sm" ? "size-4" : "size-5")}
        strokeWidth={2.25}
      />
      {t(label)}
    </span>
  );
}

/**
 * Schild am Namen eines Helfers. Ein Tipp erklärt, was es bedeutet.
 * Ohne Schild (null) erscheint nichts. explain={false} dort, wo die Umgebung schon ein Link oder Knopf ist.
 */
export function TrustBadge({
  level,
  size = "sm",
  explain = true,
}: {
  level: TrustLevel | null | undefined;
  size?: "sm" | "lg";
  explain?: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (!level) return null;
  if (!explain) return <Sign level={level} size={size} />;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label={t("app.trust.whatDoesItMean", {
          level: t(LOOK[level].label),
        })}
        // Das Schild bleibt klein, die Tippfläche ist mindestens 44 Pixel hoch
        className="relative inline-flex rounded-[0.55em_0.2em_0.6em_0.25em] transition-transform before:absolute before:-inset-x-1 before:-inset-y-2.5 active:translate-x-px active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
      >
        <Sign level={level} size={size} />
      </DialogTrigger>
      <TrustExplanation onDone={() => setOpen(false)} />
    </Dialog>
  );
}

/** Was die drei Schilder bedeuten. Die Zahlen kommen aus den Regeln, damit Text und Wirklichkeit gleich bleiben. */
function TrustExplanation({ onDone }: { onDone: () => void }) {
  const { t, intl } = useI18n();
  const { reliable, proven } = TRUST_RULES;
  return (
    <DialogContent className="sm:max-w-md">
      <DialogTitle className="pr-10 font-brand text-2xl leading-tight">
        {t("app.trust.title")}
      </DialogTitle>
      <DialogDescription className="text-base text-foreground">
        {t("app.trust.intro")}
      </DialogDescription>
      <ul className="space-y-4 py-1">
        <li className="space-y-2">
          <Sign level="proven" />
          <p>
            {t("app.trust.provenMeans", {
              jobs: proven.completed,
              customers: proven.customers,
            })}
          </p>
        </li>
        <li className="space-y-2">
          <Sign level="reliable" />
          <p>
            {t("app.trust.reliableMeans", {
              jobs: reliable.completed,
              customers: reliable.customers,
            })}
          </p>
        </li>
        <li className="space-y-2">
          <Sign level="new" />
          <p>{t("app.trust.newMeans", { jobs: reliable.completed })}</p>
        </li>
      </ul>
      <div className="space-y-3 border-t border-border pt-4 text-sm text-muted-foreground">
        <p>{t("app.trust.aboutCancelling")}</p>
        <p>
          {t("app.trust.aboutRatings", {
            min: MIN_RATINGS,
            reliable: reliable.rating.toLocaleString(intl),
            proven: proven.rating.toLocaleString(intl),
          })}
        </p>
        <p>{t("app.trust.aboutMissing")}</p>
      </div>
      <Button size="lg" onClick={() => onDone()}>
        {t("app.trust.gotIt")}
      </Button>
    </DialogContent>
  );
}

/** Eine Zeile je Bedingung, mit dem eigenen Stand. Bewusst ohne Balken und Prozente. */
function OwnCheck({
  check,
  facts,
  level,
}: {
  check: { key: TrustCheckKey; met: boolean };
  facts: TrustFacts;
  level: "reliable" | "proven";
}) {
  const { t, intl } = useI18n();
  const rule = TRUST_RULES[level];
  const text: Record<TrustCheckKey, string> = {
    verified: t("app.trust.ownVerified"),
    completed: t("app.trust.ownCompleted", {
      need: rule.completed,
      have: facts.completed,
    }),
    customers: t("app.trust.ownCustomers", {
      need: rule.customers,
      have: facts.customers,
    }),
    cancelled: t("app.trust.ownCancelled", {
      max: allowedCancellations(facts.completed),
      have: facts.cancelled + facts.noShows,
    }),
    rating: t("app.trust.ownRating", {
      need: rule.rating.toLocaleString(intl),
      // Abgerundet: Sonst stünde bei 4,46 "4,5" neben einer Bedingung, die noch nicht erfüllt ist.
      have: (
        Math.floor((facts.rating?.average ?? 0) * 10 + 1e-9) / 10
      ).toLocaleString(intl),
    }),
  };
  const Icon = check.met ? Check : Circle;
  return (
    <li className="flex gap-2.5">
      <Icon
        aria-hidden
        strokeWidth={check.met ? 3 : 2}
        className={cn(
          "mt-0.5 size-4 shrink-0",
          check.met ? "text-success" : "text-muted-foreground",
        )}
      />
      <span>
        <span className="sr-only">
          {check.met ? t("app.trust.met") : t("app.trust.notYet")}{" "}
        </span>
        {text[check.key]}
      </span>
    </li>
  );
}

/** Für den Helfer selbst, im eigenen Profil: mein Schild, meine Zahlen und was für das nächste gilt. */
export function OwnTrustCard() {
  const { t } = useI18n();
  const load = useServerFn(getMyTrust);
  const { data } = useQuery({ queryKey: ["my-trust"], queryFn: () => load() });
  if (!data) return null;
  const { level, facts } = data;
  const next = nextTrustLevel(level);
  const shown = next ?? "proven";
  return (
    <section
      aria-labelledby="own-trust"
      className={cn("space-y-4 rounded-2xl bg-card p-5", EDGE)}
    >
      <h2 id="own-trust" className="font-brand text-xl">
        {t("app.trust.ownTitle")}
      </h2>
      {level ? (
        <TrustBadge level={level} size="lg" />
      ) : (
        <p>{t("app.trust.ownNone")}</p>
      )}
      <div className="space-y-2.5 text-sm">
        <p className="font-semibold">
          {next
            ? t("app.trust.ownNext", { level: t(LOOK[next].label) })
            : t("app.trust.ownTop")}
        </p>
        <ul className="space-y-2">
          {trustChecks(facts, shown).map((check) => (
            <OwnCheck
              key={check.key}
              check={check}
              facts={facts}
              level={shown}
            />
          ))}
        </ul>
        {facts.noShows > 0 && (
          <p>
            {t("app.trust.ownNoShows", { count: facts.noShows })}{" "}
            <a
              href={`mailto:${OPERATOR.email}`}
              className="text-primary underline"
            >
              {OPERATOR.email}
            </a>
          </p>
        )}
      </div>
      <p className="border-t border-border pt-3 text-sm text-muted-foreground">
        {t("app.trust.ownCalm")}
      </p>
    </section>
  );
}
