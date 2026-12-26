import { } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { useChecklist } from "@/lib/use-checklist";
import { useI18n } from "@/lib/i18n";

const GROWTH_TIPS = [
  {
    id: "photos",
    label: "app.growthChecklistWidget.uploadAProfilePhotoAnd",
  },
  {
    id: "bio",
    label: "app.growthChecklistWidget.writeAMeaningfulDescriptionOf",
  },
  {
    id: "fast-reply",
    label: "app.growthChecklistWidget.replyQuicklyToRequestsAnd",
  },
  {
    id: "reviews",
    label: "app.growthChecklistWidget.politelyAskForAReview",
  },
  {
    id: "available",
    label: "app.growthChecklistWidget.turnOnAvailableTodayWhen",
  },
  {
    id: "services",
    label: "app.growthChecklistWidget.offerSeveralTypesOfWork",
  },
  {
    id: "price",
    label: "app.growthChecklistWidget.setAFairCompetitivePrice",
  },
  {
    id: "bid",
    label: "app.growthChecklistWidget.activelyBidOnOpenJobs",
  },
];

export function GrowthChecklistWidget({ userId }: { userId: string }) {
  const { t } = useI18n();
  const { checked, toggle } = useChecklist(`growth-checklist:${userId}`);
  const doneCount = GROWTH_TIPS.filter((tip) => checked[tip.id]).length;

  return (
    <div className="flex h-full flex-col p-4 sm:p-6">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-brand text-xl leading-none">{t("app.common.winMoreCustomers")}</h3>
        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
          {doneCount}/{GROWTH_TIPS.length}
        </span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {t("app.growthChecklistWidget.thisHelpsToGetMore")}
      </p>
      <Progress
        value={(doneCount / GROWTH_TIPS.length) * 100}
        className="mt-3 h-1.5"
      />
      <div className="-mx-2 mt-3">
        {GROWTH_TIPS.map((tip) => (
          <label
            key={tip.id}
            className="flex cursor-pointer min-h-10 items-start gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted"
          >
            <input
              type="checkbox"
              checked={!!checked[tip.id]}
              onChange={() => toggle(tip.id)}
              className="mt-0.5 size-4 shrink-0 rounded border-border accent-primary"
            />
            <span
              className={
                checked[tip.id]
                  ? "text-muted-foreground line-through"
                  : "text-foreground"
              }
            >
              {t(tip.label)}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
