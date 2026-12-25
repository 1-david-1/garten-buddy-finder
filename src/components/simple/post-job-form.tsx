import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import {
  isJobAddressComplete,
  type JobAddress,
} from "@/components/booking/job-address-fields";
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
import { serviceParts } from "@/lib/dashboard-format";
import { checkGigPosting, describeGigIssues } from "@/lib/gig-quality";
import { createGig } from "@/lib/gigs.functions";
import { parseEuroToCents } from "@/lib/money";
import { SERVICE_TYPES } from "@/lib/service-types";
import { postTitle } from "@/lib/simple-view";
import { cn } from "@/lib/utils";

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
  const [place, setPlace] = useState<JobAddress>(lastAddress);
  const [hours, setHours] = useState(2);
  const [price, setPrice] = useState("");
  const [youth, setYouth] = useState(true);
  const [safe, setSafe] = useState(false);
  const [rules, setRules] = useState(false);
  const [tried, setTried] = useState(false);

  const needsRules = consentsQuery.data?.customerRulesAccepted === false;
  const work = serviceType ? serviceParts(serviceType).name : "";
  const when = date ? new Date(`${date}T${time}`) : null;
  const scheduledAt =
    when && !Number.isNaN(when.getTime()) ? when.toISOString() : null;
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
    ? "Bitte wähle aus, was gemacht werden soll."
    : !description.trim()
      ? "Bitte beschreibe kurz, was zu tun ist."
      : !isJobAddressComplete(place)
        ? "Bitte fülle Straße, Hausnummer, Postleitzahl und Stadtteil aus."
        : !budgetCents
          ? "Bitte schreib, wie viel du bezahlen möchtest, zum Beispiel 30."
          : !check.ok
            ? describeGigIssues(check)
            : needsRules && !rules
              ? "Bitte bestätige die Kinderschutzregeln."
              : !safe
                ? "Bitte bestätige unten, dass die Arbeit ungefährlich ist."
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
        text: "Deine Arbeit ist ausgeschrieben. Sobald sich jemand meldet, siehst du das Angebot unter „Termine“.",
      });
      void queryClient.invalidateQueries({ queryKey: ["my-gigs"] });
      onSent();
    },
    onError: (e) => notify({ tone: "bad", text: problemText(e) }),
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
      <Step n={1} title="Was soll gemacht werden?">
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
          {SERVICE_TYPES.map((s) => {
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

      <Step n={2} title="Beschreibe die Arbeit">
        <label className="block text-xl">
          Ein bis zwei Sätze reichen. Wie groß ist die Fläche? Ist Werkzeug da?
          <textarea
            rows={4}
            maxLength={2000}
            value={description}
            placeholder="Zum Beispiel: Der Rasen ist etwa 60 Quadratmeter groß. Ein Mäher ist vorhanden."
            onChange={(e) => setDescription(e.target.value)}
            className={`${fieldClass} mt-2`}
          />
        </label>
      </Step>

      <Step n={3} title="Wann? (darf leer bleiben)">
        <div className="flex flex-wrap gap-4">
          <label className="block text-xl">
            Tag
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={cn(fieldClass, "mt-2 w-60")}
            />
          </label>
          {date && (
            <label className="block text-xl">
              Uhrzeit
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

      <Step n={4} title="Wo ist die Arbeit?">
        <AddressFields
          place={place}
          onChange={setPlace}
          hint="Helfer sehen zuerst nur den Stadtteil, deine Straße erst nach deiner Zusage."
        />
      </Step>

      <Step n={5} title="Wie lange dauert es etwa?">
        <div className="flex flex-wrap gap-3">
          {HOURS.map((h) => (
            <button
              key={h}
              type="button"
              aria-pressed={hours === h}
              className={choice(hours === h)}
              onClick={() => setHours(h)}
            >
              {h} {h === 1 ? "Stunde" : "Stunden"}
            </button>
          ))}
        </div>
      </Step>

      <Step n={6} title="Wie viel möchtest du bezahlen?">
        <label className="block text-xl">
          Für die ganze Arbeit, in Euro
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
          Auch Jugendliche dürfen sich melden (nur mit Zustimmung ihrer Eltern).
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
          {post.isPending ? "Wird verschickt …" : "Arbeit ausschreiben"}
        </BigButton>
      </div>
    </form>
  );
}
