import {
  createContext,
  useContext,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { Check, CircleAlert, CircleCheck } from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { berlinParts } from "@/lib/berlin-time";
import { PROGRESS_STEPS } from "@/lib/simple-view";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

/* Bausteine der einfachen Ansicht: überall dieselben großen Knöpfe, dieselben Karten, dieselbe Rückmeldung. */

type Look = "main" | "plain" | "danger";

/** Aussehen der großen Knöpfe, auch für Links */
export const bigButtonClass = (look: Look) =>
  cn(
    "inline-flex min-h-14 max-w-full items-center justify-center gap-3 rounded-2xl border px-6 py-3 text-xl font-semibold leading-tight transition-colors disabled:cursor-wait disabled:opacity-60",
    look === "main" &&
      "border-primary bg-primary text-primary-foreground hover:bg-primary/85",
    look === "plain" &&
      "border-input bg-secondary/60 text-foreground hover:bg-accent",
    look === "danger" &&
      "border-destructive/60 bg-transparent text-destructive hover:bg-destructive/15",
  );

export function BigButton({
  look = "main",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  look?: Look;
}) {
  return (
    <button
      type="button"
      {...props}
      className={cn(bigButtonClass(look), className)}
    />
  );
}

export const cardClass = "rounded-3xl border border-border bg-card";

export function Section({
  id,
  title,
  icon,
  children,
}: {
  id?: string;
  title: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-label={title} className="scroll-mt-6 space-y-5">
      <h2 className="flex items-center gap-3 font-brand text-3xl">
        {icon && (
          <span
            aria-hidden
            className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary [&_svg]:size-6"
          >
            {icon}
          </span>
        )}
        <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{title}</span>
      </h2>
      {children}
    </section>
  );
}

const WEEKDAYS = [
  "app.common.monday",
  "app.common.tuesday",
  "app.common.wednesday",
  "app.common.thursday",
  "app.common.friday",
  "app.common.saturday",
  "app.common.sunday",
];
const MONTHS = [
  "app.common.january",
  "app.common.february",
  "app.common.march",
  "app.common.april",
  "app.common.may",
  "app.common.june",
  "app.common.july",
  "app.common.august",
  "app.common.september",
  "app.common.october",
  "app.common.november",
  "app.common.december",
];

/** Die Datumskachel aus dem Dashboard, größer. Der Satz daneben nennt den Termin noch einmal. */
export function CalendarSheet({ iso }: { iso: string | null }) {
  const { t } = useI18n();
  const d = iso ? berlinParts(new Date(iso)) : null;
  return (
    <div
      aria-hidden
      className="w-32 shrink-0 overflow-hidden rounded-2xl border border-border bg-background text-center"
    >
      <div className="bg-primary px-2 py-1.5 text-base font-semibold text-primary-foreground">
        {d ? t(MONTHS[d.month - 1]) : t("app.common.appointment")}
      </div>
      <div className="pt-3 font-brand text-6xl leading-none tabular-nums">
        {d ? d.day : "?"}
      </div>
      <div className="pb-3 pt-2 text-base text-muted-foreground">
        {d ? t(WEEKDAYS[d.isoWeekday - 1]) : t("app.common.stillOpen")}
      </div>
    </div>
  );
}

/** Anfangsbuchstaben im Kreis, damit man Menschen auf einen Blick unterscheidet. */
export function Initials({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/15 font-brand text-xl text-primary",
        className,
      )}
    >
      {letters}
    </span>
  );
}

/** Wie weit ist der Auftrag? Vier Schritte mit Namen, erledigte mit Haken. */
export function Progress({ done }: { done: number }) {
  const { t, tm } = useI18n();
  return (
    <ol
      aria-label={t("app.simpleParts.progress")}
      className="grid grid-cols-2 gap-3 text-base sm:grid-cols-4"
    >
      {PROGRESS_STEPS.map((label, i) => (
        <li
          key={label}
          aria-current={i === done ? "step" : undefined}
          className={cn(
            "min-w-0 space-y-2 break-words",
            i > done && "text-muted-foreground",
            i === done && "font-semibold",
          )}
        >
          <span
            aria-hidden
            className={cn(
              "block h-2 rounded-full",
              i < done ? "bg-primary" : i === done ? "bg-primary/45" : "bg-muted",
            )}
          />
          <span className="flex items-center gap-1">
            {i < done && (
              <Check aria-label={t("app.simpleParts.done")} className="size-4 text-primary" />
            )}
            {tm(label)}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Nachfrage vor allem, was sich nicht zurücknehmen lässt. */
export function AskFirst({
  open,
  title,
  text,
  yes,
  no,
  danger,
  pending,
  onYes,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  text: string;
  yes: string;
  no?: string;
  danger?: boolean;
  pending: boolean;
  onYes: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !pending && onClose()}>
      <AlertDialogContent className="w-[calc(100%-1.5rem)] max-w-xl rounded-3xl border border-input bg-popover">
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription className="text-foreground">
          {text}
        </AlertDialogDescription>
        {children}
        <div className="flex flex-col gap-3 sm:flex-row-reverse sm:justify-end">
          <BigButton
            look={danger ? "danger" : "main"}
            disabled={pending}
            onClick={onYes}
          >
            {pending ? t("app.simpleParts.pleaseWait") : yes}
          </BigButton>
          <BigButton look="plain" disabled={pending} onClick={onClose}>
            {no ?? t("app.common.noGoBack")}
          </BigButton>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export interface Notice {
  tone: "good" | "bad";
  text: string;
}

/**
 * Rückmeldung nach jeder Handlung. Bleibt stehen, bis jemand auf "OK" drückt - die üblichen Kurzmeldungen am Rand
 * verschwinden zu schnell, um sie in Ruhe zu lesen.
 */
export const NoticeContext = createContext<(notice: Notice | null) => void>(
  () => {},
);
export const useNotice = () => useContext(NoticeContext);

export function NoticeBar({
  notice,
  onClose,
}: {
  notice: Notice | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <div aria-live="assertive" className="fixed inset-x-0 bottom-0 z-[60]">
      {notice && (
        <div
          className={cn(
            "mx-auto mb-4 flex w-[calc(100%-1.5rem)] max-w-3xl flex-wrap items-center justify-center gap-x-6 gap-y-3 rounded-3xl border-2 bg-popover px-6 py-5 text-xl font-semibold shadow-2xl",
            notice.tone === "good" ? "border-primary" : "border-destructive",
          )}
        >
          {notice.tone === "good" ? (
            <CircleCheck aria-hidden className="size-8 shrink-0 text-primary" />
          ) : (
            <CircleAlert
              aria-hidden
              className="size-8 shrink-0 text-destructive"
            />
          )}
          <p className="min-w-0 flex-1 basis-60">{notice.text}</p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 min-w-24 rounded-2xl bg-primary px-6 text-xl text-primary-foreground"
          >
            {t("app.simpleParts.ok")}
          </button>
        </div>
      )}
    </div>
  );
}

export const problemText = (
  error: unknown,
  t: (key: string) => string,
  tm: (message: string) => string,
) =>
  error instanceof Error && error.message
    ? tm(error.message)
    : t("app.simpleParts.thatDidntWorkPleaseTry");

export const fieldClass =
  "block min-h-14 w-full rounded-2xl border border-input bg-background px-4 py-3 text-xl text-foreground placeholder:text-muted-foreground";
