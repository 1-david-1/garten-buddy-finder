import { useId, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import {
  isJobAddressComplete,
  type JobAddress,
} from "@/components/booking/job-address-fields";
import { RememberAddress, useJobAddress } from "@/components/booking/saved-address";
import { ContractNotice } from "@/components/contract-notice";
import { AddressFields } from "@/components/simple/address-fields";
import { goToFirstMissing, Step } from "@/components/simple/form-parts";
import {
  BigButton,
  cardClass,
  fieldClass,
  problemText,
  useNotice,
} from "@/components/simple/simple-parts";
import { TimePicker, useBookingInfo } from "@/components/simple/time-picker";
import { useUnsaved } from "@/components/simple/unsaved";
import { ServiceIcon } from "@/components/service-icon";
import { serviceParts } from "@/lib/dashboard-format";
import {
  createDirectBookingRequest,
  type DirectBookingInput,
} from "@/lib/gigs.functions";
import { parseEuroToCents } from "@/lib/money";
import { SERVICE_TYPES } from "@/lib/service-types";
import { whenInWords } from "@/lib/simple-view";
import { cn, formatEuros } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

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
  const { t, tm, intl } = useI18n();
  const id = useId();
  const notify = useNotice();
  const queryClient = useQueryClient();
  const infoQuery = useBookingInfo(helperId);
  const bookFn = useServerFn(createDirectBookingRequest);
  const [listingId, setListingId] = useState<string | null>(null);
  const [serviceType, setServiceType] = useState("");
  const [when, setWhen] = useState<string | null>(null);
  const { place, setPlace, remember, rememberIfWanted } = useJobAddress({ fallback: lastAddress });
  const [price, setPrice] = useState("");
  const [tried, setTried] = useState(false);
  const [placeTouched, setPlaceTouched] = useState(false);

  const book = useMutation({
    mutationFn: (
      data: DirectBookingInput & {
        postalCode: string;
        district: string;
        listingId?: string;
      },
    ) => bookFn({ data }),
    onSuccess: (res) => {
      notify({
        tone: "good",
        text: tm(res.guardian?.message) ?? t("app.bookingForm.hasYourRequestAsSoon", { helperName }),
      });
      rememberIfWanted();
      onSent();
    },
    onError: (e) => notify({ tone: "bad", text: problemText(e, t, tm) }),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
      void queryClient.invalidateQueries({ queryKey: ["my-partners"] });
      void queryClient.invalidateQueries({ queryKey: ["helper-booking-info"] });
    },
  });
  useUnsaved(
    "booking",
    (book.status === "idle" || book.status === "error") &&
      !!(listingId || serviceType || when || price.trim() || placeTouched),
  );

  if (infoQuery.isLoading)
    return <p className="text-xl">{t("app.common.loadingFreeTimes")}</p>;
  if (infoQuery.isLoadingError || !infoQuery.data) {
    return (
      <div className="space-y-4">
        <p className="text-xl text-destructive">
          {t("app.bookingForm.theFreeTimesCouldntBe")}
        </p>
        <BigButton look="plain" onClick={() => infoQuery.refetch()}>
          {t("app.common.tryAgain")}
        </BigButton>
      </div>
    );
  }
  const info = infoQuery.data;
  if (!info.bookable) {
    return (
      <p className="text-xl">
        {t("app.bookingForm.isntTakingAnyAppointmentsRight", { helperName, reason: tm(info.reason) })}
      </p>
    );
  }

  const offers = info.services;
  const offer = offers.find((s) => s.listingId === listingId);
  const priceCents = offer ? offer.priceCents : parseEuroToCents(price);
  const work =
    offer?.title ?? (serviceType ? tm(serviceParts(serviceType).name) : "");
  const missing = {
    work: work ? null : t("app.common.pleaseChooseWhatNeedsTo"),
    when: when ? null : t("app.bookingForm.pleaseChooseADayAnd"),
    place: isJobAddressComplete(place)
      ? null
      : t("app.common.pleaseFillInStreetHouse"),
    price: priceCents ? null : t("app.common.pleaseWriteHowMuchYoud"),
  };
  const complete = !Object.values(missing).some(Boolean);

  const submit = (form: HTMLElement) => {
    if (book.isPending) return;
    notify(null);
    setTried(true);
    if (!work || !when || !priceCents || !isJobAddressComplete(place)) {
      goToFirstMissing(form);
      return;
    }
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
        submit(e.currentTarget);
      }}
    >
      <Step n={1} title={t("app.common.whatNeedsToBeDone")} missing={tried ? missing.work : null}>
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
                    {formatEuros(s.priceCents, intl)}
                  </strong>
                </button>
              ))
            : SERVICE_TYPES.map((s) => {
                const name = tm(serviceParts(s.value).name);
                return (
                  <button
                    key={s.value}
                    type="button"
                    aria-pressed={s.value === serviceType}
                    className={choice(s.value === serviceType)}
                    onClick={() => setServiceType(s.value)}
                  >
                    <ServiceIcon type={s.value} className="size-10" />
                    <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{name}</span>
                  </button>
                );
              })}
        </div>
      </Step>

      <Step n={2} title={t("app.bookingForm.onWhichDay")} missing={tried ? missing.when : null}>
        <TimePicker info={info} value={when} onChange={setWhen} />
      </Step>

      <Step n={3} title={t("app.common.whereIsTheWork")} missing={tried ? missing.place : null}>
        <AddressFields
          place={place}
          onChange={(next) => {
            setPlace(next);
            setPlaceTouched(true);
          }}
          hint={t("app.bookingForm.onlySeesYourStreetAfter", { helperName })}
        />
        <RememberAddress {...remember} big />
      </Step>

      {offers.length === 0 && (
        <Step n={4} title={t("app.common.howMuchWouldYouLike")} missing={tried ? missing.price : null}>
          <label htmlFor={`${id}-price`} className="block text-xl">
            {t("app.common.forTheWholeJobIn")}
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <input
              id={`${id}-price`}
              value={price}
              inputMode="decimal"
              onChange={(e) => setPrice(e.target.value)}
              className={cn(fieldClass, "w-40 max-w-full")}
            />
            <span className="text-2xl font-semibold">{t("app.bookingForm.euros")}</span>
          </div>
        </Step>
      )}

      <div className="space-y-5 border-t border-border pt-8">
        {complete && when && priceCents && (
          <p className="text-2xl leading-snug">
            {t("app.bookingForm.youreAskingToCome", { helperName })}{" "}<strong>{whenInWords(when, undefined, intl)}</strong>{" "}{t("app.bookingForm.work")}{" "}<strong>{work}</strong>{t("app.bookingForm.place")}{" "}
            <strong>{place.address}</strong>{t("app.bookingForm.youPay")}{" "}
            <strong>{formatEuros(priceCents, intl)}</strong>.
          </p>
        )}
        <div className="[&_p]:text-lg">
          <ContractNotice partner="helper" />
        </div>
        {tried && !complete && (
          <p className="text-xl font-semibold text-destructive">
            {t("app.simpleView.somethingMissing")}
          </p>
        )}
        <BigButton
          type="submit"
          disabled={book.isPending}
          className="w-full sm:w-auto"
        >
          <Send aria-hidden className="size-6" />
          {book.isPending ? t("app.common.sending") : t("app.bookingForm.ask", { helperName })}
        </BigButton>
      </div>
    </form>
  );
}
