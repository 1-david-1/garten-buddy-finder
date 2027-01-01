import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Pencil, Save, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  EMPTY_JOB_ADDRESS,
  JobAddressFields,
  isJobAddressComplete,
  type JobAddress,
} from "@/components/booking/job-address-fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { oneLineAddress, pickAddress, sameAddress } from "@/lib/saved-address";
import {
  deleteSavedAddress,
  getSavedAddress,
  saveAddress,
} from "@/lib/saved-address.functions";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

export const SAVED_ADDRESS_KEY = ["saved-address"];

export function useSavedAddress() {
  const loadFn = useServerFn(getSavedAddress);
  return useQuery({
    queryKey: SAVED_ADDRESS_KEY,
    queryFn: () => loadFn(),
    staleTime: 60_000,
  });
}

export function useSaveAddress() {
  const saveFn = useServerFn(saveAddress);
  const queryClient = useQueryClient();
  return async ({ address, postalCode, district }: JobAddress) => {
    if (!district) return;
    await saveFn({
      data: { address, district, ...(postalCode ? { postalCode } : {}) },
    });
    await queryClient.invalidateQueries({ queryKey: SAVED_ADDRESS_KEY });
  };
}

/**
 * Adresse in einem Auftragsformular: Solange niemand tippt, steht dort die gespeicherte, sonst der Ersatz (z. B. die vom
 * letzten Auftrag). singleLine: für Formulare ohne eigenes PLZ-Feld.
 */
export function useJobAddress({
  fallback = EMPTY_JOB_ADDRESS,
  singleLine = false,
} = {}) {
  const { t } = useI18n();
  const { data } = useSavedAddress();
  const save = useSaveAddress();
  const [typed, setTyped] = useState<JobAddress | null>(null);
  const [checked, setChecked] = useState(false);
  const saved = data?.address ?? null;
  const prefill =
    saved && singleLine
      ? { ...saved, address: oneLineAddress(saved), postalCode: "" }
      : saved;
  const place = pickAddress(typed, prefill, fallback);
  const show =
    !!data?.available &&
    !!place.address.trim() &&
    !!place.district &&
    !sameAddress(saved, place);

  return {
    place,
    setPlace: setTyped,
    /** Für <RememberAddress> */
    remember: { show, replaces: !!saved, checked, onChange: setChecked },
    /** Nach dem Absenden aufrufen. Misslingt das Merken, gilt der Auftrag trotzdem. */
    rememberIfWanted: () => {
      if (!show || !checked) return;
      setChecked(false);
      save(place).catch(() =>
        toast.error(t("app.savedAddress.rememberFailed")),
      );
    },
  };
}

/** Häkchen unter der Adresse. Nur zu sehen, wenn es etwas Neues zu merken gibt. */
export function RememberAddress({
  show,
  replaces,
  checked,
  onChange,
  big = false,
}: {
  show: boolean;
  replaces: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Für die einfache Ansicht */
  big?: boolean;
}) {
  const { t } = useI18n();
  if (!show) return null;
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center",
        big
          ? "gap-4 rounded-2xl border border-input p-4 text-lg leading-relaxed has-checked:border-primary has-checked:bg-primary/15"
          : "min-h-11 gap-3 text-sm",
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className={cn("shrink-0 accent-primary", big ? "size-7" : "size-5")}
      />
      <span>
        {t(
          replaces
            ? "app.savedAddress.rememberInstead"
            : "app.savedAddress.remember",
        )}
      </span>
    </label>
  );
}

/** Im Profil: die gespeicherte Adresse ansehen, ändern oder löschen. */
export function SavedAddressCard() {
  const { t, tm } = useI18n();
  const query = useSavedAddress();
  const queryClient = useQueryClient();
  const save = useSaveAddress();
  const deleteFn = useServerFn(deleteSavedAddress);
  const [draft, setDraft] = useState<JobAddress | null>(null);

  const saveMutation = useMutation({
    mutationFn: save,
    onSuccess: () => {
      toast.success(t("app.savedAddress.saved"));
      setDraft(null);
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });
  const deleteMutation = useMutation({
    mutationFn: async () => {
      await deleteFn();
      await queryClient.invalidateQueries({ queryKey: SAVED_ADDRESS_KEY });
    },
    onSuccess: () => toast.success(t("app.savedAddress.deleted")),
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  if (query.isLoading || query.data?.available === false) return null;
  const saved = query.data?.address ?? null;
  const busy = saveMutation.isPending || deleteMutation.isPending;

  return (
    <Card id="adresse" className="border-border bg-card">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <MapPin aria-hidden className="size-4" />
          {t("app.savedAddress.title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!query.data ? (
          <>
            <p className="text-sm text-destructive">
              {t("app.savedAddress.loadFailed")}
            </p>
            <Button size="sm" variant="outline" onClick={() => query.refetch()}>
              {t("app.common.tryAgain")}
            </Button>
          </>
        ) : draft ? (
          <form
            noValidate
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy && isJobAddressComplete(draft))
                saveMutation.mutate(draft);
            }}
          >
            <JobAddressFields
              value={draft}
              onChange={setDraft}
              legend={t("app.savedAddress.legend")}
              note={t("app.savedAddress.private")}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                size="sm"
                disabled={busy || !isJobAddressComplete(draft)}
              >
                <Save className="size-4" />
                {t(
                  saveMutation.isPending
                    ? "app.profile.saving"
                    : "app.common.save",
                )}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => setDraft(null)}
              >
                <X className="size-4" />
                {t("app.common.cancel")}
              </Button>
            </div>
          </form>
        ) : (
          <>
            {saved ? (
              <p className="break-words">
                {saved.address}
                <br />
                {saved.postalCode} Freiburg
                {saved.district && `, ${saved.district}`}
              </p>
            ) : (
              <p className="text-sm">{t("app.savedAddress.none")}</p>
            )}
            <p className="text-sm text-muted-foreground">
              {t("app.savedAddress.text")} {t("app.savedAddress.private")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => setDraft(saved ?? EMPTY_JOB_ADDRESS)}
              >
                <Pencil className="size-4" />
                {t(saved ? "app.savedAddress.change" : "app.savedAddress.add")}
              </Button>
              {saved && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => deleteMutation.mutate()}
                >
                  <Trash2 className="size-4" />
                  {t("app.savedAddress.delete")}
                </Button>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
