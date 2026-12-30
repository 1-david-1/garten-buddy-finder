import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";
import { parseEuroToCents } from "@/lib/money";

const show = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2).replace(".", ",").replace(/,00$/, ""));

/** Betragsfeld, das Cent liefert. Behält beim Tippen den Text, sonst verschwände das Komma nach „30,“ sofort wieder. */
export function EuroInput({
  cents,
  onCentsChange,
  ...props
}: { cents: number | null; onCentsChange: (cents: number | null) => void } & Omit<
  React.ComponentProps<typeof Input>,
  "value" | "onChange" | "type" | "inputMode"
>) {
  const { t } = useI18n();
  const hint = useId();
  const [text, setText] = useState(() => show(cents));
  // Von außen geändert (z. B. Angebot nachgeladen): Text übernehmen
  const shown = parseEuroToCents(text) === cents ? text : show(cents);
  const invalid = text.trim() !== "" && cents === null;
  return (
    <>
      <Input
        {...props}
        type="text"
        inputMode="decimal"
        aria-invalid={invalid}
        aria-describedby={invalid ? hint : props["aria-describedby"]}
        value={invalid ? text : shown}
        onChange={(e) => {
          setText(e.target.value);
          onCentsChange(parseEuroToCents(e.target.value));
        }}
      />
      {invalid && (
        <p id={hint} className="mt-1 text-xs text-destructive">
          {t("app.common.pleaseEnterAnAmountFor")}
        </p>
      )}
    </>
  );
}
