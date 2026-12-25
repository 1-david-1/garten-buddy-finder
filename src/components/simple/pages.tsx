import {
  CalendarCheck,
  CalendarPlus,
  ChevronRight,
  Megaphone,
  Star,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  JobCard,
  OfferCard,
  PastJob,
  type MyGig,
} from "@/components/simple/job-cards";
import { OpenJobCard } from "@/components/simple/open-job-card";
import {
  BigButton,
  cardClass,
  Initials,
  Section,
} from "@/components/simple/simple-parts";
import type { MarketplaceHelper } from "@/lib/marketplace.functions";
import {
  allJobs,
  openJobs,
  type SimpleBid,
  type SimpleHelperEntry,
  type SimpleTarget,
  type SimpleTodo,
} from "@/lib/simple-view";
import { cn, formatEuros } from "@/lib/utils";

type Go = (target: SimpleTarget) => void;

const stars = (h: MarketplaceHelper) =>
  h.rating !== null
    ? `${h.rating.toFixed(1).replace(".", ",")} von 5 Sternen`
    : "Noch keine Bewertungen";

export function PageTitle({ title, text }: { title: string; text?: string }) {
  return (
    <header className="space-y-2">
      <h1 className="font-brand text-4xl leading-tight">{title}</h1>
      {text && <p className="text-xl text-muted-foreground">{text}</p>}
    </header>
  );
}

function Tile({
  icon,
  title,
  text,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        cardClass,
        "flex flex-col items-start gap-4 p-6 text-left transition-colors hover:border-primary/60 hover:bg-accent/50",
      )}
    >
      <span
        aria-hidden
        className="flex size-16 items-center justify-center rounded-2xl bg-primary/15 text-primary [&_svg]:size-8"
      >
        {icon}
      </span>
      <span className="font-brand text-2xl leading-tight">{title}</span>
      <span className="text-lg leading-snug text-muted-foreground">{text}</span>
    </button>
  );
}

/** Die erste Seite: drei große Wege und darunter, was gerade wartet. */
export function StartPage({
  todos,
  gigs,
  loading,
  go,
}: {
  todos: SimpleTodo[];
  gigs: MyGig[];
  loading: boolean;
  go: Go;
}) {
  const next = allJobs(gigs).current.find((x) => x.step === "planned");
  return (
    <div className="space-y-12">
      <PageTitle title="Was möchtest du tun?" />
      <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
        <Tile
          icon={<CalendarPlus />}
          title="Helfer buchen"
          text="Du suchst dir jemanden aus und wählst Tag und Uhrzeit."
          onClick={() => go({ seite: "buchen" })}
        />
        <Tile
          icon={<Megaphone />}
          title="Arbeit ausschreiben"
          text="Du sagst, was zu tun ist. Helfer melden sich bei dir."
          onClick={() => go({ seite: "ausschreiben" })}
        />
        <Tile
          icon={<CalendarCheck />}
          title="Termine verwalten"
          text="Ansehen, ändern, absagen, bezahlen und bewerten."
          onClick={() => go({ seite: "termine" })}
        />
      </div>

      <Section title="Das wartet auf dich">
        {todos.length > 0 ? (
          <ul className="space-y-3">
            {todos.map((t) => (
              <li key={t.key}>
                <button
                  type="button"
                  onClick={() => go(t.target)}
                  className="flex min-h-16 w-full items-center justify-between gap-4 rounded-2xl border border-amber-300/50 bg-amber-300/10 px-5 py-3 text-left text-xl font-semibold hover:bg-amber-300/20"
                >
                  {t.text}
                  <ChevronRight
                    aria-hidden
                    className="size-7 shrink-0 text-amber-300"
                  />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={cn(cardClass, "p-5 text-xl")}>
            {loading ? "Wird geladen …" : "Gerade nichts. Alles erledigt."}
          </p>
        )}
      </Section>

      {next && (
        <Section title="Dein nächster Termin">
          <JobCard
            gig={next.gig}
            step={next.step}
            helperName={next.gig.helper_name || "Dein Helfer"}
            onMessage={() =>
              go({
                seite: "helfer",
                helfer: next.gig.assigned_helper_id!,
                teil: "nachrichten",
              })
            }
          />
        </Section>
      )}
    </div>
  );
}

/** Helfer aussuchen und buchen. Wer schon bekannt ist, steht oben. */
export function BookPage({
  helpers,
  mine,
  loading,
  go,
}: {
  helpers: MarketplaceHelper[];
  mine: SimpleHelperEntry[];
  loading: boolean;
  go: Go;
}) {
  const known = new Set(mine.map((h) => h.id));
  const sorted = [...helpers].sort(
    (a, b) => Number(known.has(b.id)) - Number(known.has(a.id)),
  );
  return (
    <div className="space-y-8">
      <PageTitle
        title="Wen möchtest du buchen?"
        text="Danach wählst du Arbeit, Tag und Uhrzeit."
      />
      {sorted.length === 0 && (
        <p className="text-xl">
          {loading
            ? "Helfer werden geladen …"
            : "Zurzeit ist kein Helfer frei. Du kannst deine Arbeit ausschreiben."}
        </p>
      )}
      <ul className="space-y-4">
        {sorted.map((h) => (
          <li
            key={h.id}
            className={cn(cardClass, "flex flex-wrap items-center gap-5 p-5")}
          >
            <Initials name={h.displayName} className="size-16" />
            <div className="min-w-[min(100%,14rem)] flex-1 space-y-1">
              <h2 className="text-2xl font-semibold">{h.displayName}</h2>
              <p className="flex items-center gap-2 text-lg">
                <Star
                  aria-hidden
                  className="size-5 shrink-0 fill-amber-300 text-amber-300"
                />
                {stars(h)}
              </p>
              <p className="text-lg text-muted-foreground">
                {known.has(h.id) && "Kennst du schon. "}
                {h.fromPriceCents != null &&
                  `Ab ${formatEuros(h.fromPriceCents)}.`}
              </p>
            </div>
            <BigButton
              aria-label={`${h.displayName} buchen`}
              onClick={() => go({ seite: "buchen", helfer: h.id })}
            >
              <CalendarPlus aria-hidden className="size-6" />
              Buchen
            </BigButton>
          </li>
        ))}
      </ul>
      <BigButton look="plain" onClick={() => go({ seite: "ausschreiben" })}>
        <Megaphone aria-hidden className="size-6" />
        Lieber Arbeit ausschreiben
      </BigButton>
    </div>
  );
}

/** Alles verwalten: Angebote, laufende Termine, Ausgeschriebenes und Erledigtes - über alle Helfer hinweg. */
export function JobsPage({
  gigs,
  bids,
  loading,
  go,
}: {
  gigs: MyGig[];
  bids: SimpleBid[];
  loading: boolean;
  go: Go;
}) {
  const { current, past } = allJobs(gigs);
  const open = openJobs(gigs);
  const name = (g: MyGig) => g.helper_name || "Dein Helfer";
  const empty = current.length + past.length + open.length + bids.length === 0;
  return (
    <div className="space-y-12">
      <PageTitle title="Meine Termine" />
      <div className="flex flex-wrap gap-4">
        <BigButton onClick={() => go({ seite: "buchen" })}>
          <CalendarPlus aria-hidden className="size-6" />
          Helfer buchen
        </BigButton>
        <BigButton look="plain" onClick={() => go({ seite: "ausschreiben" })}>
          <Megaphone aria-hidden className="size-6" />
          Arbeit ausschreiben
        </BigButton>
      </div>
      {empty && (
        <p className={cn(cardClass, "p-5 text-xl")}>
          {loading ? "Wird geladen …" : "Du hast noch keine Termine."}
        </p>
      )}
      {bids.length > 0 && (
        <Section title="Angebote für dich">
          {bids.map((b) => (
            <OfferCard key={b.id} bid={b} />
          ))}
        </Section>
      )}
      {current.length > 0 && (
        <Section title="Geplant und zu erledigen">
          {current.map(({ gig, step }) => (
            <JobCard
              key={gig.id}
              gig={gig}
              step={step}
              helperName={name(gig)}
              onMessage={() =>
                go({
                  seite: "helfer",
                  helfer: gig.assigned_helper_id!,
                  teil: "nachrichten",
                })
              }
            />
          ))}
        </Section>
      )}
      {open.length > 0 && (
        <Section title="Ausgeschrieben">
          {open.map((g) => (
            <OpenJobCard
              key={g.id}
              gig={g}
              offers={
                bids.filter((b) => b.gigId === g.id && !b.waiting).length
              }
            />
          ))}
        </Section>
      )}
      {past.length > 0 && (
        <Section title="Erledigt">
          <ul className={cn(cardClass, "divide-y divide-border px-5 sm:px-7")}>
            {past.map(({ gig, step }) => (
              <PastJob
                key={gig.id}
                gig={gig}
                step={step}
                helperName={name(gig)}
              />
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

/** Alle Menschen, mit denen man zu tun hat. Ein Tipp führt zu Nachrichten, Terminen und Hilfe bei Problemen. */
export function HelpersPage({
  mine,
  loading,
  go,
}: {
  mine: SimpleHelperEntry[];
  loading: boolean;
  go: Go;
}) {
  return (
    <div className="space-y-8">
      <PageTitle
        title="Deine Helfer"
        text="Hier schreibst du Nachrichten und meldest Probleme."
      />
      {mine.length === 0 ? (
        <p className={cn(cardClass, "p-5 text-xl")}>
          {loading ? "Wird geladen …" : "Noch niemand. Buche zuerst jemanden."}
        </p>
      ) : (
        <ul className="space-y-4">
          {mine.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                onClick={() => go({ seite: "helfer", helfer: h.id })}
                className={cn(
                  cardClass,
                  "flex min-h-24 w-full items-center gap-5 p-5 text-left hover:border-primary/60 hover:bg-accent/50",
                )}
              >
                <Initials name={h.name} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-2xl font-semibold">
                    {h.name}
                  </span>
                  <span
                    className={cn(
                      "block text-lg",
                      h.needsYou ? "text-amber-300" : "text-muted-foreground",
                    )}
                  >
                    {h.hint}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-7 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <BigButton look="plain" onClick={() => go({ seite: "buchen" })}>
        <UserRound aria-hidden className="size-6" />
        Neue Helfer ansehen
      </BigButton>
    </div>
  );
}
