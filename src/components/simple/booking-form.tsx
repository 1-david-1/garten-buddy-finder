import { useId, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import {
  isJobAddressComplete,
  type JobAddress,
} from "@/components/booking/job-address-fields";
import { ContractNotice } from "@/components/contract-notice";
import {
  BigButton,
  cardClass,
  fieldClass,
  problemText,
  useNotice,
} from "@/components/simple/simple-parts";
import { TimePicker, useBookingInfo } from "@/components/simple/time-picker";
import { addressExample, checkFreiburgAddress } from "@/lib/address-rules";
import { serviceParts } from "@/lib/dashboard-format";
import { GIG_DISTRICTS, type GigDistrict } from "@/lib/gig-location";
import {
  createDirectBookingRequest,
  type DirectBookingInput,
} from "@/lib/gigs.functions";
import { parseEuroToCents } from "@/lib/money";
import { SERVICE_TYPES } from "@/lib/service-types";
import { whenInWords } from "@/lib/simple-view";
import { cn, formatEuros } from "@/lib/utils";

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="min-w-0 space-y-4">
      <legend className="flex items-center gap-4 text-2xl font-semibold">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-xl text-primary-foreground">
          {n}
        </span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}

/** Einen Helfer bestellen: vier Fragen untereinander wie auf einem Papierformular, am Ende steht alles in einem Satz. */
export function BookingForm({
  helperId,
  helperName,
  lastAddress,
  onSent,
}: {
  helperId: string;
  helperName: string;
  /** Adresse vom letzten Auftrag - wer schon einmal gebucht hat, muss sie nicht neu eintippen. */
  lastAddress: JobAddress;
  onSent: () => void;
}) {
  const id = useId();
  const notify = useNotice();
  const queryClient = useQueryClient();
  const infoQuery = useBookingInfo(helperId);
  const bookFn = useServerFn(createDirectBookingRequest);
  const [listingId, setListingId] = useState<string | null>(null);
  const [serviceType, setServiceType] = useState("");
  const [when, setWhen] = useState<string | null>(null);
  const [place, setPlace] = useState<JobAddress>(lastAddress);
  const [price, setPrice] = useState("");
  const [tried, setTried] = useState(false);

  const book = useMutation({
    mutationFn: (
      data: DirectBookingInput & {
        postalCode: string;
        district: string;
        listingId?: string;
      },
    ) => bookFn({ data }),
    onSuccess: () => {
      notify({
        tone: "good",
        text: `Deine Anfrage ist bei ${helperName}. Sobald die Zusage da ist, siehst du es hier.`,
      });
      onSent();
    },
    onError: (e) => notify({ tone: "bad", text: problemText(e) }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
      void queryClient.invalidateQueries({ queryKey: ["my-partners"] });
      void queryClient.invalidateQueries({ queryKey: ["helper-booking-info"] });
    },
  });

  if (infoQuery.isLoading)
    return <p className="text-xl">Freie Zeiten werden geladen …</p>;
  if (infoQuery.isError || !infoQuery.data) {
    return (
      <div className="space-y-4">
        <p className="text-xl text-destructive">
          Die freien Zeiten konnten nicht geladen werden.
        </p>
        <BigButton look="plain" onClick={() => infoQuery.refetch()}>
          Noch einmal versuchen
        </BigButton>
      </div>
    );
  }
  const info = infoQuery.data;
  if (!info.bookable) {
    return (
      <p className="text-xl">
        {helperName} nimmt gerade keine Termine an. {info.reason}
      </p>
    );
  }

  const offers = info.services;
  const offer = offers.find((s) => s.listingId === listingId);
  const priceCents = offer ? offer.priceCents : parseEuroToCents(price);
  const work =
    offer?.title ?? (serviceType ? serviceParts(serviceType).name : "");
  const addressIssues = place.address.trim()
    ? checkFreiburgAddress(
        place.address,
        place.postalCode || null,
      ).issues.filter(
        (i) => i.code !== "plz_missing" || place.postalCode.length >= 5,
      )
    : [];

  const missing = !work
    ? "Bitte wähle aus, was gemacht werden soll."
    : !when
      ? "Bitte wähle einen Tag und eine Uhrzeit."
      : !isJobAddressComplete(place)
        ? "Bitte fülle Straße, Hausnummer, Postleitzahl und Stadtteil aus."
        : !priceCents
          ? "Bitte schreib, wie viel du bezahlen möchtest, zum Beispiel 30."
          : null;

  const submit = () => {
    if (book.isPending) return;
    notify(null);
    setTried(true);
    if (missing || !when || !priceCents || !isJobAddressComplete(place)) return;
    book.mutate({
      helperId,
      serviceType: offer?.serviceType ?? serviceType,
      description: offer
        ? "Buchung über die einfache Ansicht"
        : "Anfrage über die einfache Ansicht (Preisvorschlag des Kunden)",
      address: place.address,
      postalCode: place.postalCode,
      district: place.district,
      scheduledAt: when,
      budgetCents: priceCents,
      ...(offer ? { listingId: offer.listingId } : {}),
    });
  };

  const choice = (active: boolean) =>
    cn(
      "flex min-h-16 items-center gap-4 rounded-2xl border px-4 py-3 text-left text-xl leading-tight transition-colors",
      active
        ? "border-primary bg-primary text-primary-foreground"
        : "border-input bg-secondary/60 hover:bg-accent",
    );

  return (
    <form
      noValidate
      className={cn(cardClass, "space-y-10 p-5 sm:p-8")}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Step n={1} title="Was soll gemacht werden?">
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
          {offers.length > 0
            ? offers.map((s) => (
                <button
                  key={s.listingId}
                  type="button"
                  aria-pressed={s.listingId === listingId}
                  className={cn(
                    choice(s.listingId === listingId),
                    "flex-wrap justify-between",
                  )}
                  onClick={() => setListingId(s.listingId)}
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {s.title}
                  </span>
                  <strong className="whitespace-nowrap">
                    {formatEuros(s.priceCents)}
                  </strong>
                </button>
              ))
            : SERVICE_TYPES.map((s) => {
                const { emoji, name } = serviceParts(s.value);
                return (
                  <button
                    key={s.value}
                    type="button"
                    aria-pressed={s.value === serviceType}
                    className={choice(s.value === serviceType)}
                    onClick={() => setServiceType(s.value)}
                  >
                    <span aria-hidden className="text-3xl">
                      {emoji}
                    </span>
                    {name}
                  </button>
                );
              })}
        </div>
      </Step>

      <Step n={2} title="An welchem Tag?">
        <TimePicker info={info} value={when} onChange={setWhen} />
      </Step>

      <Step n={3} title="Wo ist die Arbeit?">
        <div>
          <label htmlFor={`${id}-street`} className="mb-2 block text-xl">
            Straße und Hausnummer
          </label>
          <input
            id={`${id}-street`}
            value={place.address}
            maxLength={250}
            autoComplete="street-address"
            placeholder={`Zum Beispiel ${addressExample(1)}`}
            onChange={(e) => setPlace({ ...place, address: e.target.value })}
            className={fieldClass}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
          <div>
            <label htmlFor={`${id}-plz`} className="mb-2 block text-xl">
              Postleitzahl
            </label>
            <input
              id={`${id}-plz`}
              value={place.postalCode}
              inputMode="numeric"
              autoComplete="postal-code"
              onChange={(e) =>
                setPlace({
                  ...place,
                  postalCode: e.target.value.replace(/\D/g, "").slice(0, 5),
                })
              }
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor={`${id}-district`} className="mb-2 block text-xl">
              Stadtteil von Freiburg
            </label>
            <select
              id={`${id}-district`}
              value={place.district}
              onChange={(e) =>
                setPlace({
                  ...place,
                  district: e.target.value as GigDistrict | "",
                })
              }
              className={fieldClass}
            >
              <option value="">Bitte auswählen</option>
              {GIG_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div aria-live="polite" className="text-lg">
          {addressIssues.length > 0 ? (
            addressIssues.map((i) => (
              <p key={i.code} className="font-semibold text-destructive">
                {i.message}
              </p>
            ))
          ) : (
            <p>{helperName} sieht deine Straße erst nach der Zusage.</p>
          )}
        </div>
      </Step>

      {offers.length === 0 && (
        <Step n={4} title="Wie viel möchtest du bezahlen?">
          <label htmlFor={`${id}-price`} className="block text-xl">
            Für die ganze Arbeit, in Euro
          </label>
          <div className="flex items-center gap-3">
            <input
              id={`${id}-price`}
              value={price}
              inputMode="decimal"
              onChange={(e) => setPrice(e.target.value)}
              className={cn(fieldClass, "w-40")}
            />
            <span className="text-2xl font-semibold">Euro</span>
          </div>
        </Step>
      )}

      <div className="space-y-5 border-t border-border pt-8">
        {!missing && when && priceCents && (
          <p className="text-2xl leading-snug">
            {helperName} soll <strong>{whenInWords(when)}</strong> kommen.
            Arbeit: <strong>{work}</strong>. Ort:{" "}
            <strong>{place.address}</strong>. Du bezahlst{" "}
            <strong>{formatEuros(priceCents)}</strong>.
          </p>
        )}
        <div className="[&_p]:text-lg">
          <ContractNotice partner="helper" />
        </div>
        {/* Sagt genau, was noch fehlt, und verschwindet von selbst, sobald es ausgefüllt ist */}
        <div role="alert">
          {tried && missing && (
            <p className="rounded-2xl bg-destructive px-5 py-4 text-xl font-semibold text-destructive-foreground">
              {missing}
            </p>
          )}
        </div>
        <BigButton
          type="submit"
          disabled={book.isPending}
          className="w-full sm:w-auto"
        >
          <Send aria-hidden className="size-6" />
          {book.isPending ? "Wird verschickt …" : `${helperName} anfragen`}
        </BigButton>
      </div>
    </form>
  );
}
