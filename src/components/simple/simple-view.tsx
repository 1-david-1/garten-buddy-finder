import { useCallback, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CalendarPlus, Home, Users } from "lucide-react";
import {
  EMPTY_JOB_ADDRESS,
} from "@/components/booking/job-address-fields";
import { HelpPage } from "@/components/simple/help-page";
import { HelperPage } from "@/components/simple/helper-page";
import { IdPage } from "@/components/simple/id-page";
import { MyDataPage } from "@/components/simple/my-data-page";
import {
  BookPage,
  HelpersPage,
  JobsPage,
  PageTitle,
  StartPage,
} from "@/components/simple/pages";
import type { MyGig } from "@/components/simple/job-cards";
import { PostJobForm } from "@/components/simple/post-job-form";
import {
  IdBanner,
  SimpleFrame,
  useSeenCancelled,
  useSimpleFrame,
} from "@/components/simple/simple-frame";
import { UnsavedGuard } from "@/components/simple/unsaved";
import { useAuth } from "@/lib/auth";
import { isGigDistrict } from "@/lib/gig-location";
import { getMyGigs } from "@/lib/gigs.functions";
import { getAvailableHelpers } from "@/lib/marketplace.functions";
import { getMyConversations } from "@/lib/messaging.functions";
import { getNegotiationsForGig } from "@/lib/negotiations.functions";
import { rememberSimpleView } from "@/lib/simple-choice";
import {
  buildMyHelpers,
  buildTodos,
  droppedOut,
  leftWithoutTrace,
  missedJobs,
  seenIds,
  type HelperFilter,
  type Missed,
  type SimpleBid,
  type SimpleTarget,
} from "@/lib/simple-view";
import { useRescheduleProposals } from "@/lib/use-reschedule";
import { getMyVerification } from "@/lib/verification.functions";
import { useI18n } from "@/lib/i18n";

/** Die vier Bereiche, die immer oben stehen. */
const PAGES = [
  { seite: undefined, label: "app.simpleView.start", icon: Home },
  { seite: "buchen", label: "app.common.book", icon: CalendarPlus },
  { seite: "termine", label: "app.common.appointments", icon: CalendarCheck },
  { seite: "helfer", label: "app.common.helper", icon: Users },
] as const;

export interface SimpleViewProps {
  target: SimpleTarget;
  onNavigate: (target: SimpleTarget) => void;
  /** Jemand möchte ausdrücklich zurück zur normalen Ansicht */
  onLeave: () => void;
}

export function SimpleView(props: SimpleViewProps) {
  return (
    <UnsavedGuard>
      <SimplePages {...props} />
    </UnsavedGuard>
  );
}

function SimplePages({ target, onNavigate, onLeave }: SimpleViewProps) {
  const { t } = useI18n();
  const { seite, helfer: helperId, teil } = target;
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { seen, markSeen } = useSeenCancelled();

  const [filter, setFilter] = useState<HelperFilter>({ work: "", city: "" });

  const frame = useSimpleFrame({
    target,
    onNavigate,
    jump:
      teil === "nachrichten" ? "nachrichten" : helperId && seite === "buchen" ? "buchen" : null,
  });
  const { show, go, leave } = frame;

  const gigsFn = useServerFn(getMyGigs);
  const conversationsFn = useServerFn(getMyConversations);
  const helpersFn = useServerFn(getAvailableHelpers);
  const bidsFn = useServerFn(getNegotiationsForGig);
  const verificationFn = useServerFn(getMyVerification);

  // Dieselben Cache-Schlüssel wie im normalen Dashboard: Der Wechsel zwischen den Ansichten lädt nichts doppelt.
  const gigsQuery = useQuery({
    queryKey: ["my-gigs"],
    queryFn: () => gigsFn(),
    refetchInterval: 60_000,
  });
  const conversationsQuery = useQuery({
    queryKey: ["dashboard-conversations"],
    queryFn: () => conversationsFn(),
    refetchInterval: 30_000,
  });
  const helpersQuery = useQuery({
    queryKey: ["marketplace-helpers"],
    queryFn: () => helpersFn(),
  });
  const verificationQuery = useQuery({
    queryKey: ["my-verification"],
    queryFn: () => verificationFn(),
  });

  const gigs = useMemo(() => gigsQuery.data?.gigs ?? [], [gigsQuery.data]);
  const openGigs = gigs.filter(
    (g) => g.status === "open" || g.status === "negotiating",
  );
  const bidQueries = useQueries({
    queries: openGigs.map((g) => ({
      queryKey: ["negotiations", g.id],
      queryFn: () => bidsFn({ data: { gigId: g.id } }),
      refetchInterval: 60_000,
    })),
  });
  const available = helpersQuery.data?.helpers ?? [];
  // Ohne den persönlichen Abgleich lehnt der Server Aufträge mit Jugendlichen ab.
  const checkMissing = !!verificationQuery.data?.youthNeedsLiveCheck;
  const needsCheck = (id: string | undefined) =>
    checkMissing &&
    available.some((h) => h.id === id && h.role === "helper_youth");
  const bids: SimpleBid[] = openGigs.flatMap((g, i) =>
    (bidQueries[i]?.data?.negotiations ?? [])
      .filter((n) => n.status === "pending" || n.status === "countered")
      .map((n) => ({
        id: n.id,
        gigId: g.id,
        gigTitle: g.title,
        helperId: n.helper_id,
        helperName: n.profiles?.display_name || t("app.common.helper"),
        trustLevel: n.trust_level,
        priceCents:
          n.status === "countered"
            ? (n.counter_bid_cents ?? n.bid_cents)
            : n.bid_cents,
        message: n.message,
        waiting: n.status === "countered",
        needsCheck: checkMissing && n.is_youth,
      })),
  );

  // Sagt ein Helfer mit vereinbartem Preis ab, steht der Auftrag einfach wieder unter "Ausgeschrieben". Auch das soll man merken.
  const missed: Missed<MyGig>[] = [
    ...missedJobs(gigs, seen).map((g) => ({
      id: g.id,
      gig: g,
      helperName: g.helper_name,
      stillPosted: false,
    })),
    ...openGigs.flatMap((g, i) =>
      droppedOut(bidQueries[i]?.data?.negotiations ?? [], seen)
        .map((n) => ({
          id: n.id,
          gig: g,
          helperName: n.profiles?.display_name ?? null,
          stillPosted: true,
        })),
    ),
    // Erst wenn die Gebote geladen sind: Sonst stünde hier kurz „Ein Helfer“ statt des Namens.
    ...openGigs.flatMap((g, i) => {
      const offers = bidQueries[i]?.data?.negotiations;
      const id = offers && leftWithoutTrace(g, offers, seen);
      return id ? [{ id, gig: g, helperName: null, stillPosted: true }] : [];
    }),
  ];

  const conversations = conversationsQuery.data?.conversations ?? [];
  const queries = [gigsQuery, conversationsQuery, helpersQuery, ...bidQueries];
  const loading = queries.some((q) => q.isLoading);
  const checked = [...queries, verificationQuery];
  const failed = checked.some((q) => q.isLoadingError);
  // Verlangen wir den Ausweis noch einmal, bleibt der Stand so, bis wir geprüft haben. Schon geschickt heißt aber: abwarten.
  const verification = verificationQuery.data;
  const idStatus =
    verification?.status === "reverification_required" &&
    verification.identity?.state === "pending"
      ? "in_review"
      : verification?.status;

  // Die Reihenfolge wird einmal beim Öffnen festgelegt (Offenes oben) und bleibt dann so: Einträge, die beim Lesen
  // oder Antippen ihren Platz wechseln, verwirren. Neue Helfer kommen unten dazu.
  const [order, setOrder] = useState<string[]>([]);
  const sorted = buildMyHelpers(gigs, bids, conversations);
  const rank = (id: string) =>
    order.includes(id) ? order.indexOf(id) : order.length;
  const mine = [...sorted].sort((a, b) => rank(a.id) - rank(b.id));
  const newIds = loading
    ? []
    : mine.map((h) => h.id).filter((id) => !order.includes(id));
  if (newIds.length > 0) setOrder([...order, ...newIds]);

  const proposals = useRescheduleProposals().data?.proposals;
  const todos = buildTodos(gigs, bids, conversations, new Date(), proposals, missed);
  const profile = available.find((h) => h.id === helperId);
  const shownName =
    mine.find((h) => h.id === helperId)?.name ?? profile?.displayName;
  const last = gigs.find((g) => g.address && g.postal_code);

  const refresh = useCallback(
    () => void queryClient.invalidateQueries(),
    [queryClient],
  );

  let page;
  if (helperId) {
    page = shownName ? (
      <HelperPage
        key={`${seite}-${helperId}`}
        id={helperId}
        name={shownName}
        profile={profile}
        needsCheck={needsCheck(helperId)}
        gigs={gigs}
        bids={bids.filter((b) => b.helperId === helperId)}
        conversations={conversations.filter((c) => c.otherUser.id === helperId)}
        onChanged={refresh}
        startBooking={seite === "buchen"}
        toMessages={teil === "nachrichten"}
        onBooked={() => show({ seite: "termine" })}
      />
    ) : (
      <p className="text-xl">
        {loading
          ? t("app.simpleView.oneMoment")
          : t("app.simpleView.thisHelperIsNoLonger")}
      </p>
    );
  } else if (seite === "buchen") {
    page = (
      <BookPage
        helpers={available}
        mine={mine}
        loading={loading}
        needsCheck={needsCheck}
        filter={filter}
        onFilter={setFilter}
        go={go}
      />
    );
  } else if (seite === "ausschreiben") {
    page = (
      <div className="space-y-8">
        <PageTitle
          title={t("app.common.postWork")}
          text={t("app.simpleView.helpersNearbyWillMakeYou")}
        />
        {gigsQuery.isLoading ? (
          <p className="text-xl">{t("app.simpleView.oneMoment")}</p>
        ) : (
          <PostJobForm
            needsCheck={checkMissing}
            lastAddress={
              last
                ? {
                    address: last.address ?? "",
                    postalCode: last.postal_code ?? "",
                    district: isGigDistrict(last.district) ? last.district : "",
                  }
                : EMPTY_JOB_ADDRESS
            }
            onSent={() => show({ seite: "termine" })}
          />
        )}
      </div>
    );
  } else if (seite === "termine") {
    page = (
      <JobsPage
        gigs={gigs}
        bids={bids}
        missed={missed}
        onSeen={(id) => markSeen(seenIds(id, missed))}
        loading={loading}
        go={go}
      />
    );
  } else if (seite === "ausweis") {
    page = (
      <IdPage
        allowFace
        status={idStatus}
        failed={verificationQuery.isLoadingError}
        onDone={() => show({})}
      />
    );
  } else if (seite === "daten") {
    page = (
      <MyDataPage
        status={idStatus}
        statusFailed={verificationQuery.isLoadingError}
        go={go}
        onDeleted={() => {
          rememberSimpleView(user?.id, null);
          void leave();
        }}
      />
    );
  } else if (seite === "hilfe") {
    page = <HelpPage go={go} />;
  } else if (seite === "helfer") {
    page = <HelpersPage mine={mine} loading={loading} go={go} />;
  } else {
    page = <StartPage todos={todos} gigs={gigs} loading={loading} go={go} />;
  }
  const activePage = seite === "ausschreiben" ? "buchen" : seite;

  const waiting = (key: string) =>
    todos.filter((x) => x.target.seite === key).length;

  return (
    <SimpleFrame
      frame={frame}
      seite={seite}
      areas={PAGES.map((p) => ({
        ...p,
        count: p.seite === "termine" || p.seite === "helfer" ? waiting(p.seite) : 0,
      }))}
      activeArea={activePage}
      onLeave={onLeave}
      onBack={
        helperId
          ? () => go({ seite: seite === "buchen" ? "buchen" : "helfer" })
          : undefined
      }
      banner={
        idStatus &&
        idStatus !== "verified" &&
        seite !== "ausweis" && (
          <IdBanner
            status={idStatus}
            hint={t("app.simpleView.withoutTheCheckYouCant")}
            onStart={() => go({ seite: "ausweis" })}
          />
        )
      }
      failed={failed}
      onRetry={() =>
        checked.forEach((q) => q.isLoadingError && void q.refetch())
      }
    >
      {page}
    </SimpleFrame>
  );
}
