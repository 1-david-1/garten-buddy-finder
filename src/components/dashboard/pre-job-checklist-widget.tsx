import { serviceParts } from "@/lib/dashboard-format";
import { useState } from "react";
import { ClipboardCheck, MapPin } from "lucide-react";
import { useChecklist } from "@/lib/use-checklist";
import { useI18n } from "@/lib/i18n";

export interface UpcomingJob {
  id: string;
  serviceType: string;
  description: string | null;
  address: string | null;
  scheduledAt: string | null;
  customerName: string;
}

const PACKING_ITEMS = [
  {
    id: "details",
    label: "app.preJobChecklistWidget.readTheJobDetailsAgain",
  },
  {
    id: "tools",
    label: "app.preJobChecklistWidget.packedTheRightToolsE",
  },
  { id: "safety", label: "app.preJobChecklistWidget.glovesProtectiveEquipmentWithMe" },
  { id: "water", label: "app.preJobChecklistWidget.packedWaterAndFoodFor" },
  {
    id: "photo-before",
    label: "app.preJobChecklistWidget.takeABeforePhotoAs",
  },
  {
    id: "contact",
    label: "app.preJobChecklistWidget.chatWithTheCustomerOpen",
  },
  { id: "invoice", label: "app.preJobChecklistWidget.receiptOrProofOfPayment" },
];

function formatWhen(iso: string | null, intlLocale: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(intlLocale, {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PreJobChecklistWidget({
  jobs,
  intlLocale,
}: {
  jobs: UpcomingJob[];
  intlLocale: string;
}) {
  const { t, tm } = useI18n();
  const [activeIndex, setActiveIndex] = useState(0);
  const job = jobs[activeIndex];
  const { checked, toggle } = useChecklist(
    job ? `pre-job-checklist:${job.id}` : "pre-job-checklist:none",
  );
  const doneCount = PACKING_ITEMS.filter((item) => checked[item.id]).length;

  if (!job) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <ClipboardCheck className="size-6 text-muted-foreground/40" />
        <p className="text-sm text-muted-foreground">
          {t("app.preJobChecklistWidget.asSoonAsAJob")}
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col p-4 sm:p-6">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-brand text-xl leading-none">{t("app.common.beforeTheJob")}</h3>
        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
          {doneCount}/{PACKING_ITEMS.length}
        </span>
      </div>

      {jobs.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
          {jobs.map((j, i) => (
            <button
              key={j.id}
              type="button"
              onClick={() => setActiveIndex(i)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ${
                i === activeIndex
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/70"
              }`}
            >
              {j.customerName}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 space-y-1.5 rounded-lg bg-muted p-3 text-sm">
        <p>
          <span className="text-muted-foreground">{t("app.preJobChecklistWidget.customer")}{" "}</span>
          <span className="font-medium text-foreground">{job.customerName}</span>
        </p>
        <p>
          <span className="text-muted-foreground">{t("app.preJobChecklistWidget.task")}{" "}</span>
          <span className="font-medium text-foreground">
            {tm(serviceParts(job.serviceType).name)}
            {job.description ? ` – ${job.description}` : ""}
          </span>
        </p>
        <p>
          <span className="text-muted-foreground">{t("app.preJobChecklistWidget.appointment")}{" "}</span>
          <span className="font-medium text-foreground">
            {formatWhen(job.scheduledAt, intlLocale)}
          </span>
        </p>
        <p className="flex items-start gap-1">
          <MapPin className="mt-0.5 size-3 shrink-0 text-muted-foreground" />
          <span className="font-medium text-foreground">
            {job.address ?? "—"}
          </span>
        </p>
      </div>

      <div className="-mx-2 mt-3">
        {PACKING_ITEMS.map((item) => (
          <label
            key={item.id}
            className="flex cursor-pointer min-h-10 items-start gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted"
          >
            <input
              type="checkbox"
              checked={!!checked[item.id]}
              onChange={() => toggle(item.id)}
              className="mt-0.5 size-4 shrink-0 rounded border-border accent-primary"
            />
            <span
              className={
                checked[item.id]
                  ? "text-muted-foreground line-through"
                  : "text-foreground"
              }
            >
              {t(item.label)}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
