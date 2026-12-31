import { serviceParts } from "@/lib/dashboard-format";
import { useState } from "react";
import { ClipboardCheck, MapPin } from "lucide-react";
import { JobReminders, useWalkMessages } from "@/components/dashboard/job-reminders";
import { useI18n } from "@/lib/i18n";

export interface UpcomingJob {
  id: string;
  serviceType: string;
  description: string | null;
  address: string | null;
  scheduledAt: string | null;
  customerName: string;
}

function formatWhen(iso: string | null, intlLocale: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(intlLocale, {
    timeZone: "Europe/Berlin",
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
  // Die Kennung statt der Stelle in der Liste: Fällt ein Einsatz weg, springt die Ansicht nicht zum falschen Kunden.
  const [activeId, setActiveId] = useState<string | null>(null);
  const job = jobs.find((j) => j.id === activeId) ?? jobs[0];
  const walks = useWalkMessages();

  if (!job) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <ClipboardCheck className="size-6 text-muted-foreground/40" />
        <p className="text-sm text-muted-foreground">
          {t("app.reminders.empty")}
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col p-4 sm:p-6">
      <h3 className="font-brand text-xl leading-none">{t("app.reminders.title")}</h3>

      {jobs.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
          {jobs.map((j) => (
            <button
              key={j.id}
              type="button"
              aria-pressed={j.id === job.id}
              onClick={() => setActiveId(j.id)}
              className={`min-h-9 shrink-0 rounded-full px-3 py-1.5 text-sm font-medium pointer-coarse:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                j.id === job.id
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

      <div className="-mx-2 mt-4">
        <JobReminders key={job.id} job={job} walks={walks} />
      </div>
    </div>
  );
}
