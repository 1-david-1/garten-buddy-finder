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

const KIND: Record<MarketplaceHelper["role"], string> = {
  helper_youth: "Jugendlich, 13 bis 17 Jahre, hilft mit Zustimmung der Eltern",
  helper_adult: "Hilft in der Nachbarschaft",
  helper_pro: "Profi-Gärtner",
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
  gigs: MyGig[];
  bids: SimpleBid[];
  conversations: SimpleConversation[];
  onChanged: () => void;
  /** Von „Buchen“ aus: das Formular ist gleich offen */
  startBooking?: boolean;
  toMessages?: boolean;
  onBooked: () => void;
}) {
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
              <p className="text-xl">{KIND[profile.role]}</p>
              <p className="flex items-center gap-2 text-xl">
                <Star
                  aria-hidden
                  className="size-6 shrink-0 fill-amber-300 text-amber-300"
                />
                {profile.rating !== null
                  ? `${profile.rating.toFixed(1).replace(".", ",")} von 5 Sternen (${profile.reviewCount} ${profile.reviewCount === 1 ? "Bewertung" : "Bewertungen"})`
                  : "Noch keine Bewertungen"}
              </p>
            </>
          )}
          {profile?.bio && (
            <p className="text-xl leading-relaxed text-muted-foreground">
              {profile.bio}
            </p>
          )}
        </div>
      </header>

      <Section title="Termine" icon={<CalendarDays />}>
        {nothingYet && (
          <p className={cn(cardClass, "p-5 text-xl sm:p-7")}>
            Mit {name} ist gerade kein Termin ausgemacht.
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
            <h3 className="font-brand text-2xl">Neuer Termin mit {name}</h3>
            <BookingForm
              helperId={id}
              helperName={name}
              lastAddress={latestAddress(gigs)}
              onSent={() => {
                setBooking(false);
                onBooked();
              }}
            />
            <BigButton look="plain" onClick={() => setBooking(false)}>
              Doch keinen neuen Termin
            </BigButton>
          </div>
        ) : (
          <BigButton
            look={nothingYet ? "main" : "plain"}
            onClick={() => setBooking(true)}
          >
            <CalendarPlus aria-hidden className="size-6" />
            {nothingYet ? "Termin ausmachen" : "Noch einen Termin ausmachen"}
          </BigButton>
        )}
      </Section>

      <SimpleChat
        helperId={id}
        helperName={name}
        conversations={conversations}
      />

      {past.length > 0 && (
        <Section title="Das hat schon geklappt" icon={<History />}>
          <ul className={cn(cardClass, "divide-y divide-border px-5 sm:px-7")}>
            {past.map(({ gig, step }) => (
              <PastJob key={gig.id} gig={gig} step={step} helperName={name} />
            ))}
          </ul>
        </Section>
      )}

      <Section title="Stimmt etwas nicht?" icon={<ShieldAlert />}>
        <p className="text-xl leading-relaxed">
          Bei Gefahr ruf sofort die <strong>112</strong> an. Hat sich {name}{" "}
          schlecht verhalten, kannst du das melden. Nach dem Blockieren könnt
          ihr euch nicht mehr schreiben.
        </p>
        <div className="[&_button]:min-h-14 [&_button]:border [&_button]:px-6 [&_button]:text-xl">
          <SafetyActions
            userId={id}
            userName={name}
            gigId={running?.gig.id}
            size="default"
            onChanged={onChanged}
          />
        </div>
        {running && (
          <div className="[&_button]:min-h-14 [&_button]:border [&_button]:px-6 [&_button]:text-xl [&_h4]:text-xl [&_p]:text-lg">
            <SafetyAbortButton gigId={running.gig.id} onDone={onChanged} />
          </div>
        )}
      </Section>
    </div>
  );
}
