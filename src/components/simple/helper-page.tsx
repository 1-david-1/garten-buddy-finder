import { useState } from "react";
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
import { BigButton, Section } from "@/components/simple/simple-parts";
import { SimpleChat } from "@/components/simple/simple-chat";
import { isGigDistrict } from "@/lib/gig-location";
import { isActiveStatus } from "@/lib/gig-status";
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
}: {
  id: string;
  name: string;
  /** Fehlt, wenn der Helfer gerade im Urlaub ist */
  profile: MarketplaceHelper | undefined;
  gigs: MyGig[];
  bids: SimpleBid[];
  conversations: SimpleConversation[];
  onChanged: () => void;
}) {
  const [booking, setBooking] = useState(false);
  const { current, past } = gigsWithHelper(gigs, id);
  const running = current.find((x) => isActiveStatus(x.gig.status));
  const nothingYet = current.length === 0 && bids.length === 0;

  const facts = profile
    ? [
        KIND[profile.role],
        profile.rating !== null
          ? `${profile.rating.toFixed(1).replace(".", ",")} von 5 Sternen (${profile.reviewCount} ${profile.reviewCount === 1 ? "Bewertung" : "Bewertungen"})`
          : "Noch keine Bewertungen",
      ]
    : [];

  return (
    <div className="mx-auto max-w-4xl space-y-14">
      <header className="space-y-3">
        <h1 className="font-brand break-words text-5xl leading-tight">
          {name}
        </h1>
        {facts.map((f) => (
          <p key={f} className="text-xl">
            {f}
          </p>
        ))}
        {profile?.bio && (
          <p className="text-xl leading-relaxed text-muted-foreground">
            {profile.bio}
          </p>
        )}
      </header>

      <Section title="Termine">
        {nothingYet && (
          <p className="text-xl">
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
          <div className="space-y-5 pt-4">
            <h3 className="text-2xl font-bold">Neuer Termin mit {name}</h3>
            <BookingForm
              helperId={id}
              helperName={name}
              lastAddress={latestAddress(gigs)}
              onSent={() => {
                setBooking(false);
                window.scrollTo({ top: 0 });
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
        <Section title="Das hat schon geklappt">
          <ul className="divide-y-2 divide-border border-y-2 border-border">
            {past.map(({ gig, step }) => (
              <PastJob key={gig.id} gig={gig} step={step} helperName={name} />
            ))}
          </ul>
        </Section>
      )}

      <Section title="Stimmt etwas nicht?">
        <p className="text-xl leading-relaxed">
          Bei Gefahr ruf sofort die <strong>112</strong> an. Hat sich {name}{" "}
          schlecht verhalten, kannst du das melden. Nach dem Blockieren könnt
          ihr euch nicht mehr schreiben.
        </p>
        <div className="[&_button]:min-h-14 [&_button]:border-2 [&_button]:px-6 [&_button]:text-xl">
          <SafetyActions
            userId={id}
            userName={name}
            gigId={running?.gig.id}
            size="default"
            onChanged={onChanged}
          />
        </div>
        {running && (
          <div className="[&_button]:min-h-14 [&_button]:border-2 [&_button]:px-6 [&_button]:text-xl [&_h4]:text-xl [&_p]:text-lg">
            <SafetyAbortButton gigId={running.gig.id} onDone={onChanged} />
          </div>
        )}
      </Section>
    </div>
  );
}
