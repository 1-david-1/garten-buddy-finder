import type { JobAddress } from "@/components/booking/job-address-fields";
import { splitAddress } from "@/lib/address-rules";

/** Was im Formular steht: das Eingetippte (auch wenn es leer ist), sonst die gespeicherte Adresse, sonst der Ersatz. */
export const pickAddress = (
  typed: JobAddress | null,
  saved: JobAddress | null,
  fallback: JobAddress,
): JobAddress => typed ?? saved ?? fallback;

/** Für Formulare mit nur einem Feld: „Schwarzwaldstraße 12, 79102 Freiburg“ */
export const oneLineAddress = (a: JobAddress): string =>
  a.address && a.postalCode
    ? `${a.address}, ${a.postalCode} Freiburg`
    : a.address;

const key = (a: JobAddress) => {
  const { street, postalCode } = splitAddress(a.address);
  return [
    street.toLowerCase().replace(/\s+/g, ""),
    a.postalCode || postalCode,
    a.district,
  ].join("|");
};
export const sameAddress = (
  a: JobAddress | null,
  b: JobAddress | null,
): boolean => !!a && !!b && key(a) === key(b);
