import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { BigButton } from "@/components/simple/simple-parts";
import { useBerlinToday } from "@/hooks/use-berlin-today";
import { getHelperBookingInfo } from "@/lib/booking.functions";
import {
  BOOKING_WINDOW_DAYS,
  SLOT_MINUTES,
  buildSchedule,
  type DaySchedule,
  type HelperBookingInfo,
} from "@/lib/booking-slots";
import { berlinWallTimeToDate } from "@/lib/berlin-time";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

/** Freie Zeiten des Helfers - derselbe Cache-Schlüssel wie im normalen Dashboard. */
export function useBookingInfo(helperId: string, enabled = true) {
  const fn = useServerFn(getHelperBookingInfo);
  const today = useBerlinToday();
  return useQuery({
    queryKey: ["helper-booking-info", helperId, today],
    queryFn: () => fn({ data: { helperId } }),
    enabled,
    staleTime: 15_000,
  });
}

/** Alle Tage der nächsten vier Wochen, an denen noch etwas frei ist. */
function freeDays(info: HelperBookingInfo, minutes: number): DaySchedule[] {
  const days = new Map<string, DaySchedule>();
  for (let offset = 0; offset < BOOKING_WINDOW_DAYS; offset += 6) {
    for (const day of buildSchedule(
      info,
      Math.min(offset, BOOKING_WINDOW_DAYS - 6),
      new Date(),
      minutes,
    )) {
      if (day.hasAvailability) days.set(day.date, day);
    }
  }
  return [...days.values()];
}

const dayParts = (key: string, intl: string) => {
  const date = new Date(`${key}T12:00:00Z`);
  const part = (o: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString(intl, { timeZone: "UTC", ...o });
  return {
    weekday: part({ weekday: "long" }),
    date: part({ day: "numeric", month: "long" }),
  };
};

const pick = (active: boolean) =>
  cn(
    "min-h-14 rounded-2xl border px-4 py-3 text-left text-xl leading-tight transition-colors",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-input bg-secondary/60 hover:bg-accent",
  );

/** Erst den Tag, dann die Uhrzeit. Belegte Zeiten erscheinen gar nicht erst. */
export function TimePicker({
  info,
  value,
  onChange,
  minutes = SLOT_MINUTES,
}: {
  info: HelperBookingInfo;
  /** Dauer des Auftrags: Nur Zeiten, in die er ganz passt */
  minutes?: number;
  value: string | null;
  onChange: (iso: string | null) => void;
}) {
  const { t, intl } = useI18n();
  const days = useMemo(() => freeDays(info, minutes), [info, minutes]);
  const [dayKey, setDayKey] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const day = days.find((d) => d.date === dayKey);

  if (days.length === 0) {
    return (
      <p className="text-xl">
        {t("app.timePicker.unfortunatelyNothingIsFreeIn")}
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div
        role="group"
        aria-label={t("app.common.day")}
        className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,11rem),1fr))]"
      >
        {(all ? days : days.slice(0, 6)).map((d) => {
          const text = dayParts(d.date, intl);
          return (
            <button
              key={d.date}
              type="button"
              aria-pressed={d.date === dayKey}
              className={pick(d.date === dayKey)}
              onClick={() => {
                setDayKey(d.date);
                onChange(null);
              }}
            >
              <span className="block font-semibold">
                {d.dayName === "Heute" ? t("app.common.today") : text.weekday}
              </span>
              <span className="block text-lg">{text.date}</span>
            </button>
          );
        })}
      </div>
      {!all && days.length > 6 && (
        <BigButton look="plain" onClick={() => setAll(true)}>
          {t("app.timePicker.showLaterDays")}
        </BigButton>
      )}
      {day && (
        <div className="space-y-3">
          <p className="text-xl font-semibold">{t("app.timePicker.atWhatTime")}</p>
          <div
            role="group"
            aria-label={t("app.common.time")}
            className="flex flex-wrap gap-3"
          >
            {day.slots
              .filter((s) => s.available)
              .map((s) => {
                const [y, m, d] = day.date.split("-").map(Number);
                const [hh, mm] = s.time.split(":").map(Number);
                const iso = berlinWallTimeToDate(y, m, d, hh, mm).toISOString();
                return (
                  <button
                    key={s.time}
                    type="button"
                    aria-pressed={iso === value}
                    className={pick(iso === value)}
                    onClick={() => onChange(iso)}
                  >
                    {t("app.timePicker.value", { x: mm === 0 ? hh : s.time })}
                  </button>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}
