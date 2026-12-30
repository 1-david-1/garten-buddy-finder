import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addressExample, checkFreiburgAddress } from "@/lib/address-rules";
import { ADDRESS_AFTER_ACCEPTANCE_NOTE, GIG_DISTRICTS, type GigDistrict } from "@/lib/gig-location";
import { useI18n } from "@/lib/i18n";

export interface JobAddress {
  address: string;
  postalCode: string;
  district: GigDistrict | "";
}

export const EMPTY_JOB_ADDRESS: JobAddress = { address: "", postalCode: "", district: "" };

/** Vollständig und in Freiburg? Verbindlich prüft der Server noch einmal. */
export function isJobAddressComplete(v: JobAddress): v is JobAddress & { district: GigDistrict } {
  return v.district !== "" && checkFreiburgAddress(v.address, v.postalCode).ok;
}

/** Wo soll gearbeitet werden? Für Buchung, Preisvorschlag, Auktionsgebot und Sofortpreis. */
export function JobAddressFields({
  value,
  onChange,
  legend,
  note,
}: {
  value: JobAddress;
  onChange: (v: JobAddress) => void;
  /** Andere Überschrift und anderer Hinweis, z. B. im Profil */
  legend?: string;
  note?: string;
}) {
  const { t, tm } = useI18n();
  const id = useId();
  const issues = value.address.trim()
    ? checkFreiburgAddress(value.address, value.postalCode || null).issues.filter(
        (i) => i.code !== "plz_missing" || value.postalCode.length >= 5,
      )
    : [];
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">{legend ?? t("app.jobAddressFields.whereIsTheWork")}</legend>
      <div>
        <Label htmlFor={`${id}-street`}>{t("app.common.streetAndHouseNumber")}</Label>
        <Input
          id={`${id}-street`}
          value={value.address}
          onChange={(e) => onChange({ ...value, address: e.target.value })}
          placeholder={addressExample(0)}
          autoComplete="street-address"
          maxLength={250}
          aria-describedby={`${id}-note`}
          className="mt-1"
        />
      </div>
      <div className="grid grid-cols-[7rem_1fr] gap-3">
        <div>
          <Label htmlFor={`${id}-plz`}>{t("app.jobAddressFields.postalCode")}</Label>
          <Input
            id={`${id}-plz`}
            value={value.postalCode}
            onChange={(e) => onChange({ ...value, postalCode: e.target.value.replace(/\D/g, "").slice(0, 5) })}
            placeholder="79102"
            inputMode="numeric"
            autoComplete="postal-code"
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor={`${id}-district`}>{t("app.jobAddressFields.district")}</Label>
          <select
            id={`${id}-district`}
            value={value.district}
            onChange={(e) => onChange({ ...value, district: e.target.value as GigDistrict | "" })}
            className="mt-1 flex h-11 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="">{t("app.jobAddressFields.pleaseChoose")}</option>
            {GIG_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div id={`${id}-note`} aria-live="polite" className="text-xs">
        {issues.length > 0 ? (
          issues.map((i) => (
            <p key={i.code} className="text-destructive">
              {tm(i.message)}
            </p>
          ))
        ) : (
          <p className="text-muted-foreground">{note ?? tm(ADDRESS_AFTER_ACCEPTANCE_NOTE)}</p>
        )}
      </div>
    </fieldset>
  );
}
