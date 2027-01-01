import { REMEMBER_OPTIONS, REMEMBER_RISKY_NOTE, SCHOOL_TIME_CHOICE } from "@/lib/consent-texts";

export type RememberValue = keyof typeof REMEMBER_OPTIONS;

/** Zu "immer erlauben": bei Terminen in der möglichen Schulzeit trotzdem nachfragen? */
export function SchoolTimeChoice({ name, value, onChange }: { name: string; value: boolean; onChange: (ask: boolean) => void }) {
  return (
    <fieldset className="space-y-2 rounded-lg bg-primary/5 p-3 text-sm">
      <legend className="sr-only">{SCHOOL_TIME_CHOICE.title}</legend>
      <p aria-hidden="true" className="font-medium">{SCHOOL_TIME_CHOICE.title}</p>
      <p className="text-xs text-muted-foreground">{SCHOOL_TIME_CHOICE.hint}</p>
      {[true, false].map((ask) => (
        <label key={String(ask)} className="flex cursor-pointer items-start gap-3">
          <input type="radio" name={name} className="mt-1" checked={value === ask} onChange={() => onChange(ask)} />
          <span>{ask ? SCHOOL_TIME_CHOICE.ask : SCHOOL_TIME_CHOICE.skip}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * "Wie soll es weitergehen?" - Eltern legen bei der Freigabe fest, ob sie bei diesem Auftrag bzw. bei diesem
 * Auftraggeber künftig nicht mehr gefragt werden möchten. Jederzeit im Eltern-Konto widerrufbar.
 */
export function RememberChoice({
  value,
  onChange,
  customerName,
  risky,
  name,
  askSchoolTime,
  onAskSchoolTimeChange,
}: {
  value: RememberValue;
  onChange: (v: RememberValue) => void;
  customerName?: string | null;
  risky: boolean;
  /** eindeutiger Name der Radio-Gruppe (je Karte) */
  name: string;
  askSchoolTime: boolean;
  onAskSchoolTimeChange: (ask: boolean) => void;
}) {
  const order: RememberValue[] = ["none", "gig", "customer"];
  return (
    <fieldset className="space-y-2 rounded-lg border border-border p-3 text-sm">
      <legend className="px-1 text-xs font-semibold text-muted-foreground">
        Wie soll es weitergehen?
      </legend>
      {order.map((key) => (
        <label key={key} className="flex cursor-pointer items-start gap-3">
          <input
            type="radio"
            name={name}
            className="mt-1"
            checked={value === key}
            onChange={() => onChange(key)}
          />
          <span>
            <span className="font-medium">
              {key === "customer" && customerName ? `Für ${customerName} immer erlauben` : REMEMBER_OPTIONS[key].label}
            </span>
            <span className="block text-xs text-muted-foreground">{REMEMBER_OPTIONS[key].hint}</span>
          </span>
        </label>
      ))}
      {value === "customer" && (
        <SchoolTimeChoice name={`${name}-school`} value={askSchoolTime} onChange={onAskSchoolTimeChange} />
      )}
      {risky && value !== "none" && <p className="text-xs text-muted-foreground">{REMEMBER_RISKY_NOTE}</p>}
    </fieldset>
  );
}
