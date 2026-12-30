import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { ADDRESSES, type Address } from "@/lib/address";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Im Konto merken: So gilt die Anrede auf jedem Gerät und in E-Mails. */
export async function saveAddress(address: Address): Promise<void> {
  const { error } = await supabase.auth.updateUser({ data: { address } });
  if (error) throw error;
}

/** „Du“ oder „Sie“. Jede Möglichkeit zeigt gleich, wie sie klingt. Auf Englisch gibt es den Unterschied nicht. */
export function AddressChoice({
  value,
  onChange,
  disabled,
  className,
}: {
  value: Address | null;
  onChange: (address: Address) => void;
  disabled?: boolean;
  className?: string;
}) {
  const { t, locale } = useI18n();
  if (locale !== "de") return null;
  return (
    <fieldset className={className} disabled={disabled}>
      <legend className="text-sm font-medium">{t("address.question")}</legend>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        {ADDRESSES.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={value === a}
            onClick={() => onChange(a)}
            className={cn(
              "min-h-14 rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60",
              value === a
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-card text-foreground hover:border-primary",
            )}
          >
            <span className="block text-base font-semibold leading-tight">
              {t(`address.${a}`)}
            </span>
            <span className="block text-sm leading-snug">
              {t(`address.${a}.example`)}
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Für später: im Profil und im Eltern-Bereich. Wirkt sofort und wird gleich gespeichert. */
export function AddressCard() {
  const { t, locale, address, setAddress } = useI18n();
  const save = useMutation({
    mutationFn: ({ next }: { next: Address; before: Address | null }) =>
      saveAddress(next),
    onMutate: ({ next }) => setAddress(next),
    onSuccess: () => toast.success(t("address.saved")),
    onError: (_, { before }) => {
      setAddress(before);
      toast.error(t("address.failed"));
    },
  });
  if (locale !== "de") return null;
  return (
    <Card id="anrede" className="scroll-mt-20 border-border bg-card">
      <CardContent className="space-y-2 pt-[var(--card-pad)]">
        <AddressChoice
          value={address}
          disabled={save.isPending}
          onChange={(next) =>
            next !== address && save.mutate({ next, before: address })
          }
        />
        <p className="text-sm text-muted-foreground">{t("address.where")}</p>
      </CardContent>
    </Card>
  );
}
