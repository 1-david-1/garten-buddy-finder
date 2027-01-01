import { useEffect, useState } from "react";
import {
  CalendarDays,
  CalendarPlus,
  History,
  ShieldAlert,
  Star,
} from "lucide-react";
import {
  EMPTY_JOB_ADDRESS,
  type JobAddress,
} from "@/components/booking/job-address-fields";
import { SafetyAbortButton } from "@/components/safety-abort-button";
import { SafetyActions } from "@/components/safety-actions";
import { TrustBadge } from "@/components/trust-badge";
import { BookingForm } from "@/components/simple/booking-form";
import {
  JobCard,
  OfferCard,
  PastJob,
  type MyGig,
} from "@/components/simple/job-cards";
import {
  BigButton,
  cardClass,
  Initials,
  Section,
} from "@/components/simple/simple-parts";
import { useUnsavedGuard } from "@/components/simple/unsaved";
import { YouthCheckNote } from "@/components/simple/youth-check-note";
import { SimpleChat } from "@/components/simple/simple-chat";
import { isGigDistrict } from "@/lib/gig-location";
import { isActiveStatus } from "@/lib/gig-status";
import { cn } from "@/lib/utils";
import type { MarketplaceHelper } from "@/lib/marketplace.functions";
import {
  gigsWithHelper,
  type SimpleBid,
  type SimpleConversation,
} from "@/lib/simple-view";
import { useI18n } from "@/lib/i18n";

const KIND: Record<MarketplaceHelper["role"], string> = {
  helper_youth: "app.helperPage.teen13To17Years",
  helper_adult: "app.helperPage.helpsInTheNeighborhood",
  helper_pro: "app.common.professionalGardeners",
};

function latestAddress(gigs: MyGig[]): JobAddress {
  const last = gigs.find((g) => g.address && g.postal_code); // getMyGigs liefert die neuesten zuerst
  if (!last) return EMPTY_JOB_ADDRESS;
  return {
    address: last.address ?? "",
    postalCode: last.postal_code ?? "",
    district: isGigDistrict(last.district) ? last.district : "",
  };
}

/**
 * Alles zu einem Helfer auf einer Seite, immer in derselben Reihenfolge:
 * Termine, Nachrichten, neuer Termin, frühere Arbeiten, Hilfe bei Problemen.
 */
export function HelperPage({
  id,
  name,
  profile,
  needsCheck,
  gigs,
  bids,
  conversations,
  onChanged,
  startBooking = false,
  toMessages = false,
  onBooked,
}: {
  id: string;
  name: string;
  /** Fehlt, wenn der Helfer gerade im Urlaub ist */
  profile: MarketplaceHelper | undefined;
  /** Jugendlicher, für den der persönliche Abgleich noch fehlt */
  needsCheck: boolean;
  gigs: MyGig[];
  bids: SimpleBid[];
  conversations: SimpleConversation[];
  onChanged: () => void;
  /** Von „Buchen“ aus: das Formular ist gleich offen */
  startBooking?: boolean;
  toMessages?: boolean;
  onBooked: () => void;
}) {
  const { t, intl } = useI18n();
  const guard = useUnsavedGuard();
  const [booking, setBooking] = useState(startBooking);
  useEffect(() => {
    const target = toMessages ? "nachrichten" : startBooking ? "buchen" : null;
    if (target) document.getElementById(target)?.scrollIntoView();
  }, [toMessages, startBooking]);
  const { current, past } = gigsWithHelper(gigs, id);
  const running = current.find((x) => isActiveStatus(x.gig.status));
  const nothingYet = current.length === 0 && bids.length === 0;

  return (
    <div className="mx-auto max-w-4xl space-y-12">
      <header className={cn(cardClass, "flex flex-wrap gap-5 p-5 sm:p-7")}>
        <Initials name={name} className="size-16 text-2xl sm:size-24 sm:text-4xl" />
        <div className="min-w-[min(100%,16rem)] flex-1 space-y-2">
          <h1 className="font-brand break-words text-4xl leading-tight">
            {name}
          </h1>
          {profile && (
            <>
              <p className="text-xl">{t(KIND[profile.role])}</p>
              <p className="flex items-center gap-2 text-xl">
                <Star
                  aria-hidden
                  className="size-6 shrink-0 fill-star text-star"
                />
                {profile.rating !== null
                  ? t("app.helperPage.of5Stars", { x: profile.rating.toLocaleString(intl, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), reviewCount: profile.reviewCount, x2: profile.reviewCount === 1 ? t("app.common.rating") : t("app.common.reviews") })
                  : t("app.common.noReviewsYet")}
              </p>
              {profile.trustLevel && (
                <div className="py-1.5">
                  <TrustBadge level={profile.trustLevel} size="lg" />
                </div>
              )}
            </>
          )}
          {profile?.bio && (
            <p className="text-xl leading-relaxed text-muted-foreground">
              {profile.bio}
            </p>
          )}
        </div>
      </header>

      <Section title={t("app.common.appointments")} icon={<CalendarDays />}>
        {nothingYet && (
          <p className={cn(cardClass, "p-5 text-xl sm:p-7")}>
            {t("app.helperPage.noAppointmentIsArrangedWith", { name })}
          </p>
        )}
        {bids.map((b) => (
          <OfferCard key={b.id} bid={b} />
        ))}
        {current.map(({ gig, step }) => (
          <JobCard key={gig.id} gig={gig} step={step} helperName={name} />
        ))}
        {booking ? (
          <div id="buchen" className="scroll-mt-6 space-y-5 pt-4">
            <h3 className="font-brand text-2xl">{t("app.helperPage.newAppointmentWith", { name })}</h3>
            {needsCheck ? (
              <YouthCheckNote helperName={name} />
            ) : (
              <BookingForm
                helperId={id}
                helperName={name}
                lastAddress={latestAddress(gigs)}
                onSent={() => {
                  setBooking(false);
                  onBooked();
                }}
              />
            )}
            <BigButton
              look="plain"
              onClick={() => guard(() => setBooking(false), "booking")}
            >
              {t("app.helperPage.noNewAppointmentAfterAll")}
            </BigButton>
          </div>
        ) : (
          <BigButton
            look={nothingYet ? "main" : "plain"}
            onClick={() => setBooking(true)}
          >
            <CalendarPlus aria-hidden className="size-6" />
            {nothingYet ? t("app.helperPage.arrangeAnAppointment") : t("app.helperPage.arrangeAnotherAppointment")}
          </BigButton>
        )}
      </Section>

      <SimpleChat
        helperId={id}
        helperName={name}
        conversations={conversations}
      />

      {past.length > 0 && (
        <Section title={t("app.helperPage.thisHasAlreadyWorkedOut")} icon={<History />}>
          <ul className={cn(cardClass, "divide-y divide-border px-5 sm:px-7")}>
            {past.map(({ gig, step }) => (
              <PastJob key={gig.id} gig={gig} step={step} helperName={name} />
            ))}
          </ul>
        </Section>
      )}

      <Section title={t("app.helperPage.isSomethingWrong")} icon={<ShieldAlert />}>
        <p className="text-xl leading-relaxed">
          {t("app.helperPage.inDangerCall")}{" "}<strong>112</strong>{" "}{t("app.helperPage.immediatelyIfBehavedBadlyYou", { name })}
        </p>
        <div className="[&_button]:h-auto [&_button]:min-h-14 [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:border [&_button]:px-4 [&_button]:text-xl [&_button]:[overflow-wrap:anywhere] sm:[&_button]:px-6">
          <SafetyActions
            userId={id}
            userName={name}
            gigId={running?.gig.id}
            size="default"
            onChanged={onChanged}
          />
        </div>
        {running && (
          <div className="[&_button]:h-auto [&_button]:min-h-14 [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:border [&_button]:px-4 [&_button]:text-xl [&_button]:[overflow-wrap:anywhere] sm:[&_button]:px-6 [&_h4]:text-xl [&_p]:text-lg">
            <SafetyAbortButton gigId={running.gig.id} onDone={onChanged} />
          </div>
        )}
      </Section>
    </div>
  );
}
