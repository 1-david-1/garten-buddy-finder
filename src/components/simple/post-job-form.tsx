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
import { goToFirstMissing, Missing, Step, Tick } from "@/components/simple/form-parts";
import {
  BigButton,
  cardClass,
  fieldClass,
  problemText,
  useNotice,
} from "@/components/simple/simple-parts";
import { useUnsaved } from "@/components/simple/unsaved";
import { acceptConsent, getMyConsents } from "@/lib/consents.functions";
import { CUSTOMER_RULES_TEXT, GIG_SAFETY_TEXT } from "@/lib/consent-texts";
import { ServiceIcon } from "@/components/service-icon";
import { serviceParts } from "@/lib/dashboard-format";
import { checkGigPosting, type GigIssue } from "@/lib/gig-quality";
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

/** Arbeit ausschreiben: Man beschreibt, was zu tun ist, und die Helfer melden sich mit einem Angebot. */
export function PostJobForm({
  lastAddress,
  needsCheck,
  onSent,
}: {
  lastAddress: JobAddress;
  /** Für Jugendliche fehlt noch der persönliche Abgleich */
  needsCheck: boolean;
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
  const [placeTouched, setPlaceTouched] = useState(false);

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
  const issue = (...fields: GigIssue["field"][]) => {
    const found = check.issues.find((i) => fields.includes(i.field));
    if (!found) return null;
    return found.example
      ? `${tm(found.message)} ${t("app.simpleView.example", { example: tm(found.example) })}`
      : tm(found.message);
  };
  // Jede Frage sagt selbst, was ihr fehlt.
  const missing = {
    work: work ? null : t("app.common.pleaseChooseWhatNeedsTo"),
    description: description.trim()
      ? issue("description")
      : t("app.postJobForm.pleaseDescribeBrieflyWhatNeeds"),
    when: date && !scheduledAt ? t("app.postJobForm.timeMissing") : issue("scheduledAt"),
    place: isJobAddressComplete(place)
      ? issue("address", "postalCode")
      : t("app.common.pleaseFillInStreetHouse"),
    price: budgetCents ? issue("budget") : t("app.common.pleaseWriteHowMuchYoud"),
    rules: needsRules && !rules ? t("app.postJobForm.pleaseConfirmTheChildProtection") : null,
    safe: safe ? null : t("app.postJobForm.pleaseConfirmBelowThatThe"),
  };
  // Den Titel setzt das Formular selbst zusammen. Stimmt daran etwas nicht, steht es unten.
  const titleIssue = work && place.district ? issue("title") : null;
  const complete = !titleIssue && !Object.values(missing).some(Boolean);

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
  useUnsaved(
    "post",
    (post.status === "idle" || post.status === "error") &&
      !!(serviceType || description.trim() || date || price.trim() || placeTouched),
  );

  return (
    <form
      noValidate
      className={cn(cardClass, "space-y-10 p-5 sm:p-8")}
      onSubmit={(e) => {
        e.preventDefault();
        if (post.isPending || consentsQuery.isLoading) return;
        notify(null);
        setTried(true);
        if (!complete || !place.district) {
          goToFirstMissing(e.currentTarget);
          return;
        }
        post.mutate(place.district);
      }}
    >
      <Step n={1} title={t("app.common.whatNeedsToBeDone")} missing={tried ? missing.work : null}>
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
                <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{name}</span>
              </button>
            );
          })}
        </div>
      </Step>

      <Step n={2} title={t("app.postJobForm.describeTheWork")} missing={tried ? missing.description : null}>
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

      <Step n={3} title={t("app.postJobForm.whenMayStayEmpty")} missing={tried ? missing.when : null}>
        <div className="flex flex-wrap gap-4">
          <label className="block min-w-0 max-w-full text-xl">
            {t("app.common.day")}
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={cn(fieldClass, "mt-2 w-60 min-w-0 max-w-full")}
            />
          </label>
          {date && (
            <label className="block min-w-0 max-w-full text-xl">
              {t("app.common.time")}
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className={cn(fieldClass, "mt-2 w-44 min-w-0 max-w-full")}
              />
            </label>
          )}
        </div>
      </Step>

      <Step n={4} title={t("app.common.whereIsTheWork")} missing={tried ? missing.place : null}>
        <AddressFields
          place={place}
          onChange={(next) => {
            setPlace(next);
            setPlaceTouched(true);
          }}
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

      <Step n={6} title={t("app.common.howMuchWouldYouLike")} missing={tried ? missing.price : null}>
        <label className="block text-xl">
          {t("app.common.forTheWholeJobIn")}
          <input
            value={price}
            inputMode="decimal"
            onChange={(e) => setPrice(e.target.value)}
            className={cn(fieldClass, "mt-2 w-40 max-w-full")}
          />
        </label>
      </Step>

      <div className="space-y-5 border-t border-border pt-8">
        <Tick checked={youth} onChange={setYouth}>
          {t("app.postJobForm.teensMayAlsoReplyOnly")}
        </Tick>
        {youth && needsCheck && (
          <p className="text-lg font-semibold text-warning">
            {t("app.simpleView.youthCheckPost")}
          </p>
        )}
        {needsRules && (
          <div className="space-y-3">
            <p className="text-lg leading-relaxed">{CUSTOMER_RULES_TEXT}</p>
            <Missing>{tried ? missing.rules : null}</Missing>
            <Tick checked={rules} onChange={setRules}>
              Ich akzeptiere diese Regeln.
            </Tick>
          </div>
        )}
        <Missing>{tried ? missing.safe : null}</Missing>
        <Tick checked={safe} onChange={setSafe}>
          {GIG_SAFETY_TEXT}
        </Tick>
        <div className="[&_p]:text-lg">
          <ContractNotice partner="helper" />
        </div>
        <Missing>{tried ? titleIssue : null}</Missing>
        {tried && !complete && (
          <p className="text-xl font-semibold text-destructive">
            {t("app.simpleView.somethingMissing")}
          </p>
        )}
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
