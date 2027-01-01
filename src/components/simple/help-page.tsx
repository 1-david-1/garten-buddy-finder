import { ChevronDown, Footprints, Mail } from "lucide-react";
import { PageTitle } from "@/components/simple/pages";
import {
  BigButton,
  bigButtonClass,
  cardClass,
  Section,
} from "@/components/simple/simple-parts";
import { useAppTour } from "@/components/tour/app-tour";
import type { TourAudience } from "@/lib/app-tour";
import { OPERATOR } from "@/lib/operator";
import type { SimpleRole } from "@/lib/simple-choice";
import type { SimpleTarget } from "@/lib/simple-view";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

const LARGER_TEXT = ["app.simpleView.faqTextQ", "app.simpleView.faqTextA"];
const DAMAGE = ["lp.faq.10.q", "lp.faq.10.a"];

/** Je Rolle: Fragen zuerst zur Bedienung, dann passende aus „Häufige Fragen“ der Startseite. Und wo man Ärger meldet. */
const HELP: Record<
  SimpleRole,
  {
    questions: string[][];
    report: { title: string; text: string; button: string; target: SimpleTarget };
    tour: TourAudience;
  }
> = {
  employer: {
    questions: [
      ["app.simpleView.faqCancelQ", "app.simpleView.faqCancelA"],
      ["app.simpleView.faqNoShowQ", "app.simpleView.faqNoShowA"],
      ["app.simpleView.faqNoAnswerQ", "app.simpleView.faqNoAnswerA"],
      LARGER_TEXT,
      ["lp.faq.6.q", "lp.faq.6.a"],
      ["lp.faq.5.q", "lp.faq.5.a"],
      DAMAGE,
    ],
    report: {
      title: "app.simpleView.reportTitle",
      text: "app.simpleView.reportText",
      button: "app.pages.yourHelpers",
      target: { seite: "helfer" },
    },
    tour: "simple",
  },
  helper: {
    questions: [
      ["app.simpleHelper.faqWorkQ", "app.simpleHelper.faqWorkA"],
      ["app.simpleHelper.faqCancelQ", "app.simpleHelper.faqCancelA"],
      ["app.simpleHelper.faqMoneyQ", "app.simpleHelper.faqMoneyA"],
      ["app.simpleHelper.faqAddressQ", "app.simpleHelper.faqAddressA"],
      LARGER_TEXT,
      DAMAGE,
    ],
    report: {
      title: "app.simpleHelper.reportTitle",
      text: "app.simpleHelper.reportText",
      button: "app.common.messages",
      target: { seite: "nachrichten" },
    },
    tour: "simpleHelper",
  },
  guardian: {
    questions: [
      ["app.simpleParent.faqDecideQ", "app.simpleParent.faqDecideA"],
      ["app.simpleParent.faqWithdrawQ", "app.simpleParent.faqWithdrawA"],
      ["app.simpleParent.faqNoReplyQ", "app.simpleParent.faqNoReplyA"],
      ["app.simpleParent.faqPauseQ", "app.simpleParent.faqPauseA"],
      LARGER_TEXT,
      DAMAGE,
    ],
    report: {
      title: "app.simpleParent.reportTitle",
      text: "app.simpleParent.reportText",
      button: "app.common.appointments",
      target: { seite: "termine" },
    },
    tour: "simpleParent",
  },
};

/** Hilfe an einer Stelle: wen man fragt, wenn etwas nicht klappt, und kurze Antworten. */
export function HelpPage({
  role = "employer",
  go,
}: {
  role?: SimpleRole;
  go: (target: SimpleTarget) => void;
}) {
  const { questions, report, tour } = HELP[role];
  const { t } = useI18n();
  const { start } = useAppTour();
  return (
    <div className="space-y-12">
      <PageTitle title={t("app.simpleView.help")} />
      <p className="rounded-3xl border border-destructive bg-card p-5 text-xl sm:p-7">
        {t("app.helperPage.inDangerCall")}{" "}
        <a href="tel:112" className="inline-block px-2 py-2 font-bold underline">
          112
        </a>
        {t("app.simpleView.emergencyEnd")}
      </p>
      <Section title={t("app.simpleView.contactTitle")}>
        <div className={cn(cardClass, "space-y-5 p-5 text-xl sm:p-7")}>
          <p>{t("app.simpleView.contactText")}</p>
          <p className="font-semibold [overflow-wrap:anywhere]">{OPERATOR.email}</p>
          <a href={`mailto:${OPERATOR.email}`} className={bigButtonClass("main")}>
            <Mail aria-hidden className="size-6" />
            {t("app.simpleView.writeMail")}
          </a>
        </div>
      </Section>
      <Section title={t(report.title)}>
        <div className={cn(cardClass, "space-y-5 p-5 text-xl sm:p-7")}>
          <p>{t(report.text)}</p>
          <BigButton look="plain" onClick={() => go(report.target)}>
            {t(report.button)}
          </BigButton>
        </div>
      </Section>
      <Section title={t("lp.faq.title")}>
        <div className={cn(cardClass, "divide-y divide-border px-5 sm:px-7")}>
          {questions.map(([q, a]) => (
            <details key={q} className="group">
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-3 text-xl font-semibold [&::-webkit-details-marker]:hidden">
                {t(q)}
                <ChevronDown
                  aria-hidden
                  className="size-7 shrink-0 transition-transform group-open:rotate-180"
                />
              </summary>
              <p className="hyphens-auto pb-5 text-xl leading-relaxed [overflow-wrap:anywhere]">{t(a)}</p>
            </details>
          ))}
        </div>
      </Section>
      <BigButton
        look="plain"
        onClick={() => {
          // Die Führung beginnt auf der Startseite der einfachen Ansicht.
          go({});
          start(tour);
        }}
      >
        <Footprints aria-hidden className="size-6" />
        {t("app.tour.start")}
      </BigButton>
    </div>
  );
}
