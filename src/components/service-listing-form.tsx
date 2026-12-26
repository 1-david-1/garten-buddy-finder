import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EuroInput } from "@/components/ui/euro-input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PhotoUpload } from "@/components/photo-upload";
import { SERVICE_TYPES } from "@/lib/service-types";
import type {
  ListingType,
  ServiceListingInput,
} from "@/lib/service-listings.functions";
import { useI18n } from "@/lib/i18n";

const LISTING_TYPE_OPTIONS: {
  value: ListingType;
  label: string;
  hint: string;
}[] = [
  {
    value: "fixed_price",
    label: "app.common.fixedPrice",
    hint: "app.serviceListingForm.instantPurchaseAtAFixed",
  },
  {
    value: "auction",
    label: "app.common.auction",
    hint: "app.serviceListingForm.customersBidHighestBidWins",
  },
  {
    value: "negotiable",
    label: "app.common.negotiable",
    hint: "app.serviceListingForm.customersCanMakeOffers",
  },
];



/** Datetime-local erwartet "YYYY-MM-DDTHH:mm" ohne Zeitzonen-Suffix. */
function isoToDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ServiceListingForm({
  value,
  onChange,
  disabled,
  helperId,
  listingId,
}: {
  value: ServiceListingInput;
  onChange: (patch: Partial<ServiceListingInput>) => void;
  disabled?: boolean;
  /** Nötig für den Foto-Upload-Pfad im Storage-Bucket. */
  helperId: string;
  listingId: string;
}) {
  const { t, tm } = useI18n();
  return (
    <div className="space-y-4">
      <Card className="border-border bg-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground font-bold">
              1
            </span>
            {t("app.common.photos")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PhotoUpload
            helperId={helperId}
            listingId={listingId}
            photos={value.photos}
            onChange={(photos) => onChange({ photos })}
            disabled={disabled}
          />
        </CardContent>
      </Card>

      <Card className="border-border bg-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground font-bold">
              2
            </span>
            {t("app.serviceListingForm.whatAreYouOffering")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="listing-title" className="text-sm">
              {t("app.common.title")}
            </Label>
            <Input
              id="listing-title"
              placeholder={t("app.serviceListingForm.eGLawnMowingFor")}
              value={value.title}
              onChange={(e) => onChange({ title: e.target.value })}
              className="mt-1"
              disabled={disabled}
            />
          </div>

          <div>
            <Label htmlFor="listing-service-type" className="text-sm">
              {t("app.common.typeOfWork")}
            </Label>
            <Select
              value={value.serviceType}
              onValueChange={(v) => onChange({ serviceType: v })}
              disabled={disabled}
            >
              <SelectTrigger id="listing-service-type" className="mt-1">
                <SelectValue placeholder={t("app.serviceListingForm.chooseTypeOfWork")} />
              </SelectTrigger>
              <SelectContent>
                {SERVICE_TYPES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {tm(s.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="listing-description" className="text-sm">
              {t("app.common.description")}
            </Label>
            <Textarea
              id="listing-description"
              placeholder={t("app.serviceListingForm.whatsIncludedSpecialFeaturesTools")}
              value={value.description}
              onChange={(e) => onChange({ description: e.target.value })}
              className="mt-1 min-h-[100px]"
              disabled={disabled}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="border-border bg-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground font-bold">
              3
            </span>
            {t("app.serviceListingForm.pricing")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {LISTING_TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={disabled}
                onClick={() => onChange({ listingType: opt.value })}
                className={`rounded-xl border p-3 text-left transition ${
                  value.listingType === opt.value
                    ? "border-primary bg-primary/10"
                    : "border-border bg-muted/50 hover:border-primary/30"
                }`}
              >
                <p className="text-sm font-semibold">{t(opt.label)}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t(opt.hint)}
                </p>
              </button>
            ))}
          </div>

          {(value.listingType === "fixed_price" ||
            value.listingType === "negotiable") && (
            <div>
              <Label htmlFor="listing-price" className="text-sm">
                {value.listingType === "negotiable"
                  ? t("app.serviceListingForm.desiredPrice")
                  : t("app.serviceListingForm.price")}{" "}
                (€)
              </Label>
              <EuroInput
                id="listing-price"
                placeholder="25,00"
                cents={value.priceCents}
                onCentsChange={(cents) => onChange({ priceCents: cents })}
                className="mt-1"
                disabled={disabled}
              />
              {value.listingType === "negotiable" && (
                <p className="text-xs text-muted-foreground mt-1">
                  {t("app.serviceListingForm.customersCanSuggestALower")}
                </p>
              )}
            </div>
          )}

          {value.listingType === "auction" && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="listing-start-price" className="text-sm">
                    {t("app.serviceListingForm.startingPrice")}
                  </Label>
                  <EuroInput
                    id="listing-start-price"
                    placeholder="10,00"
                    cents={value.startPriceCents}
                    onCentsChange={(cents) => onChange({ startPriceCents: cents })}
                    className="mt-1"
                    disabled={disabled}
                  />
                </div>
                <div>
                  <Label htmlFor="listing-min-increment" className="text-sm">
                    {t("app.serviceListingForm.minimumIncrement")}
                  </Label>
                  <EuroInput
                    id="listing-min-increment"
                    placeholder="0,50"
                    cents={value.minBidIncrementCents}
                    onCentsChange={(cents) => onChange({ minBidIncrementCents: cents ?? 50 })}
                    className="mt-1"
                    disabled={disabled}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="listing-reserve-price" className="text-sm">
                    {t("app.serviceListingForm.reservePriceOptional")}
                  </Label>
                  <EuroInput
                    id="listing-reserve-price"
                    placeholder={t("app.serviceListingForm.eg20")}
                    cents={value.reservePriceCents}
                    onCentsChange={(cents) => onChange({ reservePriceCents: cents })}
                    className="mt-1"
                    disabled={disabled}
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    {t("app.serviceListingForm.ifThisPriceIsntReached")}
                  </p>
                </div>
                <div>
                  <Label htmlFor="listing-buy-now-price" className="text-sm">
                    {t("app.serviceListingForm.buyNowPriceOptional")}
                  </Label>
                  <EuroInput
                    id="listing-buy-now-price"
                    placeholder={t("app.serviceListingForm.eg40")}
                    cents={value.buyNowPriceCents}
                    onCentsChange={(cents) => onChange({ buyNowPriceCents: cents })}
                    className="mt-1"
                    disabled={disabled}
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="listing-end-time" className="text-sm">
                  {t("app.serviceListingForm.endOfAuction")}
                </Label>
                <Input
                  id="listing-end-time"
                  type="datetime-local"
                  value={isoToDatetimeLocal(value.auctionEndTime)}
                  onChange={(e) =>
                    onChange({
                      auctionEndTime: e.target.value
                        ? new Date(e.target.value).toISOString()
                        : null,
                    })
                  }
                  className="mt-1"
                  disabled={disabled}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-border bg-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground font-bold">
              4
            </span>
            {t("app.serviceListingForm.serviceArea")}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="listing-location" className="text-sm">
              {t("app.serviceListingForm.districtOrRegion")}
            </Label>
            <Input
              id="listing-location"
              placeholder={t("app.serviceListingForm.eGFreiburgAndSurroundings")}
              value={value.location}
              onChange={(e) => onChange({ location: e.target.value })}
              className="mt-1"
              disabled={disabled}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {t("app.serviceListingForm.pleaseDontEnterYourAddress")}
            </p>
          </div>
          <div>
            <Label htmlFor="listing-postal-code" className="text-sm">
              {t("app.serviceListingForm.postalCode")}
            </Label>
            <Input
              id="listing-postal-code"
              placeholder="79098"
              value={value.postalCode}
              onChange={(e) => onChange({ postalCode: e.target.value })}
              className="mt-1"
              disabled={disabled}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export const EMPTY_LISTING_INPUT: ServiceListingInput = {
  title: "",
  description: "",
  serviceType: "",
  listingType: "fixed_price",
  priceCents: null,
  startPriceCents: null,
  reservePriceCents: null,
  buyNowPriceCents: null,
  auctionEndTime: null,
  minBidIncrementCents: 50,
  location: "",
  postalCode: "",
  photos: [],
};
