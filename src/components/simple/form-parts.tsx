import { useId, type ReactNode } from "react";

/** Sagt genau dort, was fehlt, wo es fehlt. Verschwindet von selbst, sobald es ausgefüllt ist. */
export function Missing({ id, children }: { id?: string; children?: string | null }) {
  if (!children) return null;
  return (
    <p
      id={id}
      data-missing
      tabIndex={-1}
      className="rounded-2xl bg-destructive px-5 py-4 text-xl font-semibold text-destructive-foreground outline-none"
    >
      {children}
    </p>
  );
}

/** Nach einem vergeblichen Absenden: zur ersten Stelle springen, an der etwas fehlt. Die Vorlesefunktion liest sie vor. */
export function goToFirstMissing(form: HTMLElement): void {
  // Erst nach dem Neuzeichnen: Vorher gibt es die Meldung noch nicht.
  setTimeout(() => {
    const first = form.querySelector<HTMLElement>("[data-missing]");
    first?.scrollIntoView({ block: "center" });
    first?.focus({ preventScroll: true });
  }, 0);
}

/** Eine Frage im Formular, nummeriert wie auf Papier. */
export function Step({
  n,
  title,
  missing,
  children,
}: {
  n: number;
  title: string;
  /** Was an dieser Stelle noch fehlt */
  missing?: string | null;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <fieldset className="min-w-0 space-y-4" aria-describedby={missing ? id : undefined}>
      <legend className="flex items-center gap-4 text-2xl font-semibold">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-xl text-primary-foreground">
          {n}
        </span>
        <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{title}</span>
      </legend>
      <Missing id={id}>{missing}</Missing>
      {children}
    </fieldset>
  );
}

/** Großes Häkchen. Die ganze Zeile lässt sich antippen. */
export function Tick({
  checked,
  disabled,
  onChange,
  children,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-4 rounded-2xl border border-input p-4 text-lg leading-relaxed has-checked:border-primary has-checked:bg-primary/15">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-7 shrink-0 accent-primary"
      />
      <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{children}</span>
    </label>
  );
}
