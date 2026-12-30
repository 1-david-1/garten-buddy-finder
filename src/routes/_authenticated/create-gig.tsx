import { parseEuroToCents } from "@/lib/money";
import { formatEuros } from "@/lib/utils";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  PlusCircle,
  Calendar,
  MapPin,
  Euro,
  Clock,
  ChevronLeft,
  Check,
  Hourglass,
  ListChecks,
} from "lucide-react";
import { RememberAddress, useJobAddress } from "@/components/booking/saved-address";
import { useVerification } from "@/components/verification-card";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createGig } from "@/lib/gigs.functions";
import { GIG_SAFETY_TEXT } from "@/lib/consent-texts";
import { addressExample, suggestStreets } from "@/lib/address-rules";
import { FREIBURG_CITY_POSTAL_CODES } from "@/lib/freiburg-area";
import { GIG_LIMITS, checkGigPosting, type GigIssue } from "@/lib/gig-quality";
import { GIG_DISTRICTS, type GigDistrict } from "@/lib/gig-location";
import { berlinDateKey } from "@/lib/berlin-time";
import { SERVICE_TYPES } from "@/lib/service-types";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/create-gig")({
  // Aus der Gartenübersicht kommt die Leistung schon mit.
  validateSearch: (search: Record<string, unknown>): { service?: string } =>
    SERVICE_TYPES.some((s) => s.value === search.service) ? { service: search.service as string } : {},
  component: CreateGigPage,
});

const AGE_GROUPS = [
  {
    value: "helper_youth",
    label: "app.createGig.teens1317",
    desc: "app.createGig.lightWorkMax2Hrs",
  },
  {
    value: "helper_adult",
    label: "app.createGig.neighbors18",
    desc: "app.createGig.occasionalHelpers",
  },
  {
    value: "helper_pro",
    label: "app.common.professionalGardeners",
    desc: "app.createGig.registeredBusinessWithInvoice",
  },
];

/** Hinweise unter einem Feld, jeweils mit einem Beispiel, wie es richtig aussieht. */
function FieldIssues({ issues }: { issues: GigIssue[] }) {
  const { t, tm } = useI18n();
  if (issues.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5 text-xs text-destructive" role="alert">
      {issues.map((i) => (
        <li key={i.message}>
          {tm(i.message)}
          {i.example ? (
            <>
              {" "}{t("app.createGig.example")}{" "}<span className="font-medium">{t("app.common.quoted", { text: tm(i.example) })}</span>
            </>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function CreateGigPage() {
  const { t, tm, intl } = useI18n();
  const navigate = useNavigate();
  const createGigFn = useServerFn(createGig);
  // Ohne geprüften Ausweis lehnt die Datenbank ab. Das gehört vor das Formular, nicht hinter das Absenden.
  const queryClient = useQueryClient();
  const verification = useVerification().data;
  const needsId = !!verification && verification.status !== "verified";

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const { service } = Route.useSearch();
  const [serviceType, setServiceType] = useState(service ?? "");
  const [budgetEuros, setBudgetEuros] = useState("");
  const { place, setPlace, remember, rememberIfWanted } = useJobAddress();
  const { address, postalCode, district } = place;
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("10:00");
  const [durationHours, setDurationHours] = useState("2");
  const [safetyConfirmed, setSafetyConfirmed] = useState(false);
  const [allowedAgeGroups, setAllowedAgeGroups] = useState<string[]>([
    "helper_youth",
    "helper_adult",
    "helper_pro",
  ]);

  // Sofortige Prüfung (gleiche Regeln wie auf dem Server): Freiburg, Adressaufbau, Spam, Preis, Termin
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const durationMinutes = Math.round(parseFloat(durationHours.replace(",", ".")) * 60) || 0;
  const budgetCents = parseEuroToCents(budgetEuros) ?? 0;
  const scheduledIso = (() => {
    if (!scheduledDate) return null;
    const d = new Date(`${scheduledDate}T${scheduledTime}`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  })();
  const check = useMemo(
    () =>
      checkGigPosting({
        title,
        description,
        address,
        postalCode,
        budgetCents,
        durationMinutes,
        scheduledAt: scheduledIso,
      }),
    [title, description, address, postalCode, budgetCents, durationMinutes, scheduledIso],
  );
  const touch = (field: string) => setTouched((t) => ({ ...t, [field]: true }));
  const issuesFor = (field: GigIssue["field"]) =>
    submitted || touched[field] ? check.issues.filter((i) => i.field === field) : [];
  const streetOptions = suggestStreets(address);
  const descriptionLength = description.trim().length;

  const mutation = useMutation({
    mutationFn: () =>
      createGigFn({
        data: {
          title,
          description,
          serviceType,
          budgetCents,
          address,
          postalCode,
          district,
          scheduledAt: scheduledIso,
          durationMinutes,
          allowedAgeGroups,
          safetyConfirmed,
        },
      }),
    onSuccess: ({ gig }) => {
      toast.success(t("app.createGig.jobCreated"));
      rememberIfWanted();
      void queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
      // Gleich zum neuen Auftrag: Dort gibt man als Nächstes seine Wünsche an.
      navigate({ to: "/my-gigs", search: { gig: gig.id } });
    },
    onError: (err) => {
      toast.error(
        tm((err as Error).message) || t("app.createGig.theJobCouldntBeCreated"),
      );
    },
  });

  const toggleAgeGroup = (val: string) => {
    setAllowedAgeGroups((prev) =>
      prev.includes(val) ? prev.filter((g) => g !== val) : [...prev, val],
    );
  };

  const { navItems } = useAppNavItems();

  return (
    <DashboardShell
      title={t("app.common.postAJob")}
      navItems={navItems}
      activeKey="create-gig"
    >
      <div className="mb-6">
        <Button variant="ghost" size="sm" className="-ml-3 mb-2 text-muted-foreground" asChild>
          <Link to="/my-gigs">
            <ChevronLeft className="size-4 mr-1" />
            {t("app.common.back")}
          </Link>
        </Button>
        <div>
          <h1 className="font-brand text-3xl">{t("app.createGig.postANewJob")}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {t("app.createGig.describeWhatNeedsToBe")}
          </p>
        </div>
        {needsId && (
          <div
            id="job-needs-id"
            className="mt-4 flex flex-col gap-3 rounded-2xl border border-warning-line bg-warning-soft p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <p>{t(verification.status === "in_review" ? "app.createGig.idInReview" : "app.createGig.idMissing")}</p>
            {verification.status !== "in_review" && (
              <Button asChild size="sm">
                <Link to="/profile" hash="verification">
                  {t("app.simpleView.uploadIdInYourProfile")}
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Hauptformular */}
        <div className="lg:col-span-2 space-y-6">
          <Card data-tour="job-form" className="border-border bg-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5 font-brand text-xl">
                <span className="flex size-7 items-center justify-center rounded-full border border-primary text-sm font-semibold text-primary">
                  1
                </span>
                {t("app.common.jobDetails")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="title" className="text-sm">
                  {t("app.common.title")}
                </Label>
                <Input
                  id="title"
                  placeholder={t("app.createGig.eGTrimTheGarden")}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => touch("title")}
                  maxLength={GIG_LIMITS.titleMax}
                  className="mt-1"
                  required
                />
                <FieldIssues issues={issuesFor("title")} />
              </div>

              <div>
                <Label htmlFor="serviceType" className="text-sm">
                  {t("app.common.typeOfWork")}
                </Label>
                <Select value={serviceType} onValueChange={setServiceType}>
                  <SelectTrigger id="serviceType" className="mt-1">
                    <SelectValue placeholder={t("app.createGig.chooseACategory")} />
                  </SelectTrigger>
                  <SelectContent>
                    {SERVICE_TYPES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {tm(s.label)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {["heckenschnitt", "gartendesign", "bewässerung"].includes(serviceType) && (
                  <p className="mt-2 rounded-lg border border-warning-line bg-warning-soft p-3 text-xs leading-relaxed">
                    <strong>{t("app.createGig.youthNoteTitle")}</strong> {t("app.createGig.youthNote")}
                  </p>
                )}
                {serviceType === "baumpflege" && (
                  <p className="mt-2 rounded-lg border border-warning-line bg-warning-soft p-3 text-xs leading-relaxed">
                    {t("app.createGig.treeNote")}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="description" className="text-sm">
                  {t("app.createGig.description")}
                </Label>
                <Textarea
                  id="description"
                  placeholder={t("app.createGig.describeExactlyWhatNeedsTo")}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  onBlur={() => touch("description")}
                  maxLength={GIG_LIMITS.descriptionMax}
                  className="mt-1 min-h-56 sm:min-h-32"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("app.createGig.pleaseDontIncludePhoneNumbers", { x: descriptionLength < GIG_LIMITS.descriptionMin
                    ? t("app.createGig.atLeastMoreCharacters", { x: GIG_LIMITS.descriptionMin - descriptionLength })
                    : "" })}
                </p>
                <FieldIssues issues={issuesFor("description")} />
                <p className="mt-3 flex gap-2 rounded-lg bg-secondary p-3 text-sm">
                  <ListChecks aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
                  {t("app.createGig.wishesLater")}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5 font-brand text-xl">
                <span className="flex size-7 items-center justify-center rounded-full border border-primary text-sm font-semibold text-primary">
                  2
                </span>
                {t("app.createGig.locationAppointment")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label
                    htmlFor="address"
                    className="text-sm flex items-center gap-1"
                  >
                    <MapPin className="size-3" />{" "}{t("app.common.streetAndHouseNumber")}
                  </Label>
                  <Input
                    id="address"
                    list="street-suggestions"
                    autoComplete="street-address"
                    placeholder={addressExample(0)}
                    value={address}
                    onChange={(e) => setPlace({ ...place, address: e.target.value })}
                    onBlur={() => touch("address")}
                    className="mt-1"
                  />
                  <datalist id="street-suggestions">
                    {streetOptions.map((street) => (
                      <option key={street} value={street} />
                    ))}
                  </datalist>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("app.createGig.forExampleOrTheCity", { addressExample: addressExample(0), addressExample2: addressExample(1), addressExample3: addressExample(2) })}
                  </p>
                  <FieldIssues issues={issuesFor("address")} />
                  {(submitted || touched.address) && check.warnings.length > 0 && check.address.issues.length === 0 && (
                    <p className="mt-1 text-xs text-warning">{tm(check.warnings[0])}</p>
                  )}
                </div>
                <div>
                  <Label htmlFor="postalCode" className="text-sm">
                    {t("app.createGig.postalCode")}
                  </Label>
                  <Input
                    id="postalCode"
                    list="plz-list"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={5}
                    placeholder="79102"
                    value={postalCode}
                    onChange={(e) => setPlace({ ...place, postalCode: e.target.value.replace(/\D/g, "") })}
                    onBlur={() => touch("postalCode")}
                    className="mt-1"
                  />
                  <datalist id="plz-list">
                    {FREIBURG_CITY_POSTAL_CODES.map((plz) => (
                      <option key={plz} value={plz} />
                    ))}
                  </datalist>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("app.createGig.jobsAreCurrentlyOnlyPossible")}
                  </p>
                  <FieldIssues issues={issuesFor("postalCode")} />
                </div>
              </div>

              <div>
                <Label htmlFor="district" className="text-sm">
                  {t("app.createGig.districtPubliclyVisible")}
                </Label>
                <Select value={district} onValueChange={(d) => setPlace({ ...place, district: d as GigDistrict })}>
                  <SelectTrigger id="district" className="mt-1 sm:max-w-xs">
                    <SelectValue placeholder={t("app.createGig.chooseADistrict")} />
                  </SelectTrigger>
                  <SelectContent>
                    {GIG_DISTRICTS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("app.createGig.helpersOnlySeeFreiburgAnd")}
                </p>
              </div>
              <RememberAddress {...remember} />

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label
                    htmlFor="scheduledDate"
                    className="text-sm flex items-center gap-1"
                  >
                    <Calendar className="size-3" />{" "}{t("app.createGig.preferredDate")}
                  </Label>
                  <Input
                    id="scheduledDate"
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="mt-1"
                    min={berlinDateKey(new Date())}
                  />
                </div>
                <div>
                  <Label htmlFor="scheduledTime" className="text-sm">
                    {t("app.common.time")}
                  </Label>
                  <Input
                    id="scheduledTime"
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>

              <div>
                <Label
                  htmlFor="durationHours"
                  className="text-sm flex items-center gap-1"
                >
                  <Clock className="size-3" />{" "}{t("app.createGig.expectedDurationHours")}
                </Label>
                <Select value={durationHours} onValueChange={setDurationHours}>
                  <SelectTrigger id="durationHours" className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["1", "1.5", "2", "2.5", "3", "4", "5", "6", "8"].map(
                      (h) => (
                        <SelectItem key={h} value={h}>
                          {t("app.createGig.hours", { h })}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2.5 font-brand text-xl">
                <span className="flex size-7 items-center justify-center rounded-full border border-primary text-sm font-semibold text-primary">
                  3
                </span>
                {t("app.createGig.budgetHelpers")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label
                  htmlFor="budget"
                  className="text-sm flex items-center gap-1"
                >
                  <Euro className="size-3" />{" "}{t("app.createGig.maximumBudget")}
                </Label>
                <div className="relative mt-1">
                  <Euro className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    id="budget"
                    type="number"
                    placeholder="25"
                    min="5"
                    step="1"
                    value={budgetEuros}
                    onChange={(e) => setBudgetEuros(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("app.createGig.helpersCanAlsoMakeLower")}
                </p>
              </div>

              <div>
                <Label className="text-sm">{t("app.createGig.allowedTypesOfHelper")}</Label>
                <div className="mt-2 space-y-3">
                  {AGE_GROUPS.map((ag) => (
                    <div key={ag.value} className="flex items-start gap-3">
                      <Checkbox
                        id={ag.value}
                        checked={allowedAgeGroups.includes(ag.value)}
                        onCheckedChange={() => toggleAgeGroup(ag.value)}
                        className="mt-0.5"
                      />
                      <div>
                        <label
                          htmlFor={ag.value}
                          className="text-sm font-medium cursor-pointer leading-none"
                        >
                          {t(ag.label)}
                        </label>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {t(ag.desc)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Seitenleiste */}
        {/* Die Spalte läuft als Ganzes mit. Klebte nur die obere Karte, schöbe sie sich beim Scrollen über die untere. */}
        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="pt-[var(--card-pad)] space-y-4">
              <h3 className="font-semibold text-sm">{t("app.createGig.summary")}</h3>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("app.createGig.title")}</span>
                  <span className="font-medium truncate max-w-[140px]">
                    {title || "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("app.createGig.service")}</span>
                  <span className="font-medium">
                    {tm(SERVICE_TYPES.find((s) => s.value === serviceType)?.label) || "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("app.createGig.district")}</span>
                  <span className="font-medium">{district || "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("app.common.appointment")}</span>
                  <span className="font-medium">
                    {scheduledDate
                      ? new Date(scheduledDate).toLocaleDateString(intl)
                      : t("app.common.flexible")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("app.common.duration")}</span>
                  <span className="font-medium">{t("app.createGig.hrs", { durationHours })}</span>
                </div>
                <div className="flex justify-between border-t border-primary/20 pt-2">
                  <span className="text-muted-foreground">{t("app.createGig.maximumBudget2")}</span>
                  <span className="font-bold text-primary">
                    {budgetCents > 0 ? formatEuros(budgetCents, intl) : "—"}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-lg border border-border p-3">
                <Checkbox
                  id="gig-safety-confirmed"
                  checked={safetyConfirmed}
                  onCheckedChange={(v) => setSafetyConfirmed(v === true)}
                  className="mt-0.5"
                />
                <label htmlFor="gig-safety-confirmed" className="text-xs leading-relaxed">
                  {GIG_SAFETY_TEXT}
                </label>
              </div>

              <FieldIssues issues={[...issuesFor("budget"), ...issuesFor("scheduledAt")]} />
              <Button
                className="w-full"
                onClick={() => {
                  setSubmitted(true);
                  if (!check.ok) {
                    toast.error(t("app.createGig.pleaseCheckTheHighlightedDetails"));
                    return;
                  }
                  // Ein geleertes Uhrzeitfeld ergibt keinen Termin: lieber nachfragen, als ihn still wegzulassen.
                  if (scheduledDate && !scheduledIso) {
                    toast.error(t("app.rescheduleBox.pleaseChooseADayAnd"));
                    return;
                  }
                  mutation.mutate();
                }}
                aria-describedby={needsId ? "job-needs-id" : undefined}
                disabled={
                  mutation.isPending ||
                  needsId ||
                  !safetyConfirmed ||
                  !title.trim() ||
                  !serviceType ||
                  !budgetEuros ||
                  !address.trim() ||
                  postalCode.length !== 5 ||
                  !district ||
                  allowedAgeGroups.length === 0
                }
              >
                {mutation.isPending ? (
                  t("app.createGig.creating")
                ) : (
                  <>
                    <PlusCircle className="size-4 mr-2" />
                    {t("app.createGig.publishJob")}
                  </>
                )}
              </Button>

              <p className="text-xs text-muted-foreground text-center">
                {t("app.createGig.theJobIsVisibleImmediately")}
              </p>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardContent className="pt-[var(--card-pad)] space-y-2">
              <p className="font-semibold">
                {t("app.createGig.goodToKnow")}
              </p>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li className="flex items-start gap-1.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  {t("app.createGig.freeNoFees")}
                </li>
                <li className="flex items-start gap-1.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  {t("app.createGig.teensParentalApprovalForEvery")}
                </li>
                <li className="flex items-start gap-1.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  {t("app.createGig.automaticTimeLimitsForTeens")}
                </li>
                <li className="flex items-start gap-1.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  {t("app.createGig.reviewsAfterCompletion")}
                </li>
                <li className="flex items-start gap-1.5">
                  <Hourglass className="mt-0.5 size-4 shrink-0" />
                  {t("app.createGig.plannedPaymentThroughALicensed")}
                </li>
                <li className="flex items-start gap-1.5">
                  <Hourglass className="mt-0.5 size-4 shrink-0" />
                  {t("app.createGig.soon35aInvoiceGermanTax")}
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
