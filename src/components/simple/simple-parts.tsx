import {
  createContext,
  useContext,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { berlinParts } from "@/lib/berlin-time";
import { cn } from "@/lib/utils";

/* Bausteine der einfachen Ansicht: überall dieselben großen Knöpfe, dieselben Karten, dieselbe Rückmeldung. */

export function BigButton({
  look = "main",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  look?: "main" | "plain" | "danger";
}) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex min-h-14 items-center justify-center gap-3 rounded-xl border-2 px-6 py-3 text-xl font-semibold leading-tight disabled:cursor-wait disabled:opacity-60",
        look === "main" &&
          "border-primary bg-primary text-primary-foreground hover:bg-[#04301e]",
        look === "plain" &&
          "border-input bg-card text-foreground hover:bg-muted",
        look === "danger" &&
          "border-destructive bg-card text-destructive hover:bg-destructive hover:text-white",
        className,
      )}
    />
  );
}

export function Section({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-label={title} className="scroll-mt-6 space-y-5">
      <h2 className="font-brand text-3xl">{title}</h2>
      {children}
    </section>
  );
}

const WEEKDAYS = [
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
  "Sonntag",
];
const MONTHS = [
  "Januar",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];

/** Blatt vom Abreißkalender: das Datum, wie man es aus der Küche kennt. Der Satz daneben nennt den Termin noch einmal. */
export function CalendarSheet({ iso }: { iso: string | null }) {
  const d = iso ? berlinParts(new Date(iso)) : null;
  return (
    <div
      aria-hidden
      className="w-40 shrink-0 overflow-hidden rounded-lg border-2 border-foreground bg-card text-center"
    >
      <div className="flex items-center justify-between bg-primary px-4 py-2 text-lg font-semibold text-primary-foreground">
        <span className="size-3 rounded-full bg-background" />
        {d ? MONTHS[d.month - 1] : "Termin"}
        <span className="size-3 rounded-full bg-background" />
      </div>
      <div className="font-brand py-2 text-7xl leading-none tabular-nums">
        {d ? d.day : "?"}
      </div>
      <div className="border-t-2 border-dashed border-border py-2 text-lg font-semibold">
        {d ? WEEKDAYS[d.isoWeekday - 1] : "noch offen"}
      </div>
    </div>
  );
}

/** Nachfrage vor allem, was sich nicht zurücknehmen lässt. */
export function AskFirst({
  open,
  title,
  text,
  yes,
  no = "Nein, zurück",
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
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !pending && onClose()}>
      <AlertDialogContent className="w-[calc(100%-1.5rem)] max-w-xl rounded-2xl border-2 border-foreground bg-card">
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
            {pending ? "Bitte warten …" : yes}
          </BigButton>
          <BigButton look="plain" disabled={pending} onClick={onClose}>
            {no}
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
  return (
    <div aria-live="assertive" className="fixed inset-x-0 bottom-0 z-[60]">
      {notice && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-center gap-x-8 gap-y-3 px-6 py-5 text-xl font-semibold text-white",
            notice.tone === "good" ? "bg-[#04301e]" : "bg-destructive",
          )}
        >
          <p className="max-w-3xl">{notice.text}</p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 min-w-24 rounded-xl border-2 border-white bg-white px-6 text-xl text-[#04301e]"
          >
            OK
          </button>
        </div>
      )}
    </div>
  );
}

export const problemText = (error: unknown) =>
  error instanceof Error && error.message
    ? error.message
    : "Das hat nicht geklappt. Bitte versuche es noch einmal.";

export const fieldClass =
  "block min-h-14 w-full rounded-xl border-2 border-input bg-card px-4 py-3 text-xl text-foreground placeholder:text-muted-foreground";
