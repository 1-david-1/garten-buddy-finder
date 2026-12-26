import { useId } from "react";
import type { JobAddress } from "@/components/booking/job-address-fields";
import { fieldClass } from "@/components/simple/simple-parts";
import { addressExample, checkFreiburgAddress } from "@/lib/address-rules";
import { GIG_DISTRICTS, type GigDistrict } from "@/lib/gig-location";
import { useI18n } from "@/lib/i18n";

/** Straße, Postleitzahl und Stadtteil - gleich beim Buchen und beim Ausschreiben. */
export function AddressFields({
  place,
  onChange,
  hint,
}: {
  place: JobAddress;
  onChange: (place: JobAddress) => void;
  /** Steht unter den Feldern, solange an der Adresse nichts auszusetzen ist */
  hint: string;
}) {
  const { t, tm } = useI18n();
  const id = useId();
  const issues = place.address.trim()
    ? checkFreiburgAddress(
        place.address,
        place.postalCode || null,
      ).issues.filter(
        (i) => i.code !== "plz_missing" || place.postalCode.length >= 5,
      )
    : [];

  return (
    <>
      <div>
        <label htmlFor={`${id}-street`} className="mb-2 block text-xl">
          {t("app.addressFields.streetAndHouseNumber")}
        </label>
        <input
          id={`${id}-street`}
          value={place.address}
          maxLength={250}
          autoComplete="street-address"
          placeholder={t("app.addressFields.forExample", { addressExample: addressExample(1) })}
          onChange={(e) => onChange({ ...place, address: e.target.value })}
          className={fieldClass}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <div>
          <label htmlFor={`${id}-plz`} className="mb-2 block text-xl">
            {t("app.common.postalCode")}
          </label>
          <input
            id={`${id}-plz`}
            value={place.postalCode}
            inputMode="numeric"
            autoComplete="postal-code"
            onChange={(e) =>
              onChange({
                ...place,
                postalCode: e.target.value.replace(/\D/g, "").slice(0, 5),
              })
            }
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor={`${id}-district`} className="mb-2 block text-xl">
            {t("app.addressFields.districtOfFreiburg")}
          </label>
          <select
            id={`${id}-district`}
            value={place.district}
            onChange={(e) =>
              onChange({
                ...place,
                district: e.target.value as GigDistrict | "",
              })
            }
            className={fieldClass}
          >
            <option value="">{t("app.addressFields.pleaseSelect")}</option>
            {GIG_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div aria-live="polite" className="text-lg">
        {issues.length > 0 ? (
          issues.map((i) => (
            <p key={i.code} className="font-semibold text-destructive">
              {tm(i.message)}
            </p>
          ))
        ) : (
          <p>{hint}</p>
        )}
      </div>
    </>
  );
}
