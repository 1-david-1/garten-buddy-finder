import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import {
  isJobAddressComplete,
  type JobAddress,
} from "@/components/booking/job-address-fields";
import { RememberAddress, useJobAddress } from "@/components/booking/saved-address";
import { ContractNotice } from "@/components/contract-notice";
import { AddressFields } from "@/components/simple/address-fields";
import { Step } from "@/components/simple/booking-form";
import {
  BigButton,
  cardClass,
  fieldClass,
  problemText,
  useNotice,
} from "@/components/simple/simple-parts";
import { acceptConsent, getMyConsents } from "@/lib/consents.functions";
import { CUSTOMER_RULES_TEXT, GIG_SAFETY_TEXT } from "@/lib/consent-texts";
import { ServiceIcon } from "@/components/service-icon";
import { serviceParts } from "@/lib/dashboard-format";
import { checkGigPosting, describeGigIssues } from "@/lib/gig-quality";
import { createGig } from "@/lib/gigs.functions";
import { parseEuroToCents } from "@/lib/money";
import { SERVICE_TYPES } from "@/lib/service-types";
import { postTitle } from "@/lib/simple-view";
import { cn } from "@/lib/utils";
import { berlinInputToIso } from "@/lib/berlin-time";
import { useI18n } from "@/lib/i18n";

const HOURS = [1, 2, 3, 4];

const choice = (active: boolean) =>
  cn(
    "flex min-h-16 items-center gap-4 rounded-2xl border px-4 py-3 text-left text-xl leading-tight transition-colors",
    active
      ? "border-primary bg-primary text-primary-foreground"
      : "border-input bg-secondary/60 hover:bg-accent",
  );

function Tick({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-4 rounded-2xl border border-input p-4 text-lg leading-relaxed has-checked:border-primary has-checked:bg-primary/15">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-7 shrink-0 accent-primary"
      />
      <span>{children}</span>
    </label>
  );
}

/** Arbeit ausschreiben: Man beschreibt, was zu tun ist, und die Helfer melden sich mit einem Angebot. */
export function PostJobForm({
  lastAddress,
  onSent,
}: {
  lastAddress: JobAddress;
  onSent: () => void;
}) {
  const { t, tm } = useI18n();
  const notify = useNotice();
  const queryClient = useQueryClient();
  const createFn = useServerFn(createGig);
  const consentsFn = useServerFn(getMyConsents);
  const acceptFn = useServerFn(acceptConsent);
  const consentsQuery = useQuery({
    queryKey: ["my-consents"],
    queryFn: () => consentsFn(),
  });
  const [serviceType, setServiceType] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("10:00");
  const { place, setPlace, remember, rememberIfWanted } = useJobAddress({ fallback: lastAddress });
  const [hours, setHours] = useState(2);
  const [price, setPrice] = useState("");
  const [youth, setYouth] = useState(true);
  const [safe, setSafe] = useState(false);
  const [rules, setRules] = useState(false);
  const [tried, setTried] = useState(false);

  const needsRules = consentsQuery.data?.customerRulesAccepted === false;
  const work = serviceType ? serviceParts(serviceType).name : "";
  const scheduledAt = date ? berlinInputToIso(`${date}T${time}`) : null;
  const budgetCents = parseEuroToCents(price) ?? 0;
  const title = postTitle(work, place.district, scheduledAt);
  const check = checkGigPosting({
    title,
    description,
    address: place.address,
    postalCode: place.postalCode,
    budgetCents,
    durationMinutes: hours * 60,
    scheduledAt,
  });
  // Immer nur das Nächste nennen, in der Reihenfolge der Fragen
  const missing = !work
    ? t("app.common.pleaseChooseWhatNeedsTo")
    : !description.trim()
      ? t("app.postJobForm.pleaseDescribeBrieflyWhatNeeds")
      : !isJobAddressComplete(place)
        ? t("app.common.pleaseFillInStreetHouse")
        : !budgetCents
          ? t("app.common.pleaseWriteHowMuchYoud")
          : date && !scheduledAt
            ? t("app.postJobForm.timeMissing")
            : !check.ok
            ? tm(describeGigIssues(check))
            : needsRules && !rules
              ? t("app.postJobForm.pleaseConfirmTheChildProtection")
              : !safe
                ? t("app.postJobForm.pleaseConfirmBelowThatThe")
                : null;

  const post = useMutation({
    mutationFn: async (district: Exclude<JobAddress["district"], "">) => {
      if (needsRules) {
        await acceptFn({ data: { kind: "customer_child_protection_rules" } });
        void queryClient.invalidateQueries({ queryKey: ["my-consents"] });
      }
      return createFn({
        data: {
          title,
          description,
          serviceType,
          budgetCents,
          address: place.address,
          postalCode: place.postalCode,
          district,
          scheduledAt,
          durationMinutes: hours * 60,
          allowedAgeGroups: youth
            ? ["helper_youth", "helper_adult", "helper_pro"]
            : ["helper_adult", "helper_pro"],
          safetyConfirmed: safe,
        },
      });
    },
    onSuccess: () => {
      notify({
        tone: "good",
        text: t("app.postJobForm.yourWorkHasBeenPosted"),
      });
      void queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
      rememberIfWanted();
      onSent();
    },
    onError: (e) => notify({ tone: "bad", text: problemText(e, t, tm) }),
  });

  return (
    <form
      noValidate
      className={cn(cardClass, "space-y-10 p-5 sm:p-8")}
      onSubmit={(e) => {
        e.preventDefault();
        if (post.isPending || consentsQuery.isLoading) return;
        notify(null);
        setTried(true);
        if (missing || !place.district) return;
        post.mutate(place.district);
      }}
    >
      <Step n={1} title={t("app.common.whatNeedsToBeDone")}>
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
          {SERVICE_TYPES.map((s) => {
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
                {name}
              </button>
            );
          })}
        </div>
      </Step>

      <Step n={2} title={t("app.postJobForm.describeTheWork")}>
        <label className="block text-xl">
          {t("app.postJobForm.oneOrTwoSentencesAre")}
          <textarea
            rows={4}
            maxLength={2000}
            value={description}
            placeholder={t("app.postJobForm.forExampleTheLawnIs")}
            onChange={(e) => setDescription(e.target.value)}
            className={`${fieldClass} mt-2`}
          />
        </label>
      </Step>

      <Step n={3} title={t("app.postJobForm.whenMayStayEmpty")}>
        <div className="flex flex-wrap gap-4">
          <label className="block text-xl">
            {t("app.common.day")}
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={cn(fieldClass, "mt-2 w-60")}
            />
          </label>
          {date && (
            <label className="block text-xl">
              {t("app.common.time")}
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={cn(fieldClass, "mt-2 w-44")}
              />
            </label>
          )}
        </div>
      </Step>

      <Step n={4} title={t("app.common.whereIsTheWork")}>
        <AddressFields
          place={place}
          onChange={setPlace}
          hint={t("app.postJobForm.atFirstHelpersOnlySee")}
        />
        <RememberAddress {...remember} big />
      </Step>

      <Step n={5} title={t("app.postJobForm.aboutHowLongWillIt")}>
        <div className="flex flex-wrap gap-3">
          {HOURS.map((h) => (
            <button
              key={h}
              type="button"
              aria-pressed={hours === h}
              className={choice(hours === h)}
              onClick={() => setHours(h)}
            >
              {h} {h === 1 ? t("app.postJobForm.hour") : t("app.postJobForm.hours")}
            </button>
          ))}
        </div>
      </Step>

      <Step n={6} title={t("app.common.howMuchWouldYouLike")}>
        <label className="block text-xl">
          {t("app.common.forTheWholeJobIn")}
          <input
            value={price}
            inputMode="decimal"
            onChange={(e) => setPrice(e.target.value)}
            className={cn(fieldClass, "mt-2 w-40")}
          />
        </label>
      </Step>

      <div className="space-y-5 border-t border-border pt-8">
        <Tick checked={youth} onChange={setYouth}>
          {t("app.postJobForm.teensMayAlsoReplyOnly")}
        </Tick>
        {needsRules && (
          <div className="space-y-3">
            <p className="text-lg leading-relaxed">{CUSTOMER_RULES_TEXT}</p>
            <Tick checked={rules} onChange={setRules}>
              Ich akzeptiere diese Regeln.
            </Tick>
          </div>
        )}
        <Tick checked={safe} onChange={setSafe}>
          {GIG_SAFETY_TEXT}
        </Tick>
        <div className="[&_p]:text-lg">
          <ContractNotice partner="helper" />
        </div>
        <div role="alert">
          {tried && missing && (
            <p className="rounded-2xl bg-destructive px-5 py-4 text-xl font-semibold text-destructive-foreground">
              {missing}
            </p>
          )}
        </div>
        <BigButton
          type="submit"
          disabled={post.isPending}
          className="w-full sm:w-auto"
        >
          <Send aria-hidden className="size-6" />
          {post.isPending ? t("app.common.sending") : t("app.common.postWork")}
        </BigButton>
      </div>
    </form>
  );
}
