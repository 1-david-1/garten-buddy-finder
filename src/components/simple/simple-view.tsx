import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarCheck,
  CalendarPlus,
  Home,
  LayoutDashboard,
  LogOut,
  Users,
} from "lucide-react";
import {
  EMPTY_JOB_ADDRESS,
} from "@/components/booking/job-address-fields";
import { LanguageSwitch } from "@/components/language-switch";
import { HelperPage } from "@/components/simple/helper-page";
import {
  BookPage,
  HelpersPage,
  JobsPage,
  PageTitle,
  StartPage,
} from "@/components/simple/pages";
import { PostJobForm } from "@/components/simple/post-job-form";
import {
  BigButton,
  cardClass,
  NoticeBar,
  NoticeContext,
  type Notice,
} from "@/components/simple/simple-parts";
import { useAuth } from "@/lib/auth";
import { isGigDistrict } from "@/lib/gig-location";
import { getMyGigs } from "@/lib/gigs.functions";
import { getAvailableHelpers } from "@/lib/marketplace.functions";
import { getMyConversations } from "@/lib/messaging.functions";
import { getNegotiationsForGig } from "@/lib/negotiations.functions";
import {
  buildMyHelpers,
  buildTodos,
  type SimpleBid,
  type SimpleTarget,
} from "@/lib/simple-view";
import { useRescheduleProposals } from "@/lib/use-reschedule";
import { useStoredState } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";
import { getMyVerification } from "@/lib/verification.functions";
import { useI18n } from "@/lib/i18n";

/** Schriftgröße der ganzen Seite in Prozent. Alles ist in rem gesetzt und wächst deshalb mit. */
const TEXT_SIZES = [
  { percent: 100, label: "app.simpleView.normalText", className: "text-lg" },
  { percent: 115, label: "app.simpleView.largeText", className: "text-2xl" },
  { percent: 132, label: "app.simpleView.veryLargeText", className: "text-3xl" },
] as const;
const isTextSize = (v: unknown): v is number =>
  TEXT_SIZES.some((s) => s.percent === v);

/** Die vier Bereiche, die immer oben stehen. */
const PAGES = [
  { seite: undefined, label: "app.simpleView.start", icon: Home },
  { seite: "buchen", label: "app.common.book", icon: CalendarPlus },
  { seite: "termine", label: "app.common.appointments", icon: CalendarCheck },
  { seite: "helfer", label: "app.common.helper", icon: Users },
] as const;

/** Gut lesbares App-Design auf <body> - so gilt es auch für Dialoge - und Schriftgröße auf <html>. */
function useSimpleLook(percent: number) {
  useLayoutEffect(() => {
    document.body.classList.add("gm-simple");
    return () => document.body.classList.remove("gm-simple");
  }, []);
  useLayoutEffect(() => {
    document.documentElement.style.fontSize = `${percent}%`;
    return () => {
      document.documentElement.style.fontSize = "";
    };
  }, [percent]);
}

export function SimpleView({
  target,
  onNavigate,
}: {
  target: SimpleTarget;
  onNavigate: (target: SimpleTarget) => void;
}) {
  const { t } = useI18n();
  const { seite, helfer: helperId, teil } = target;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [textSize, setTextSize] = useStoredState<number>(
    "gm-simple-text-size",
    100,
    isTextSize,
  );
  useSimpleLook(textSize);

  const [notice, setNotice] = useState<Notice | null>(null);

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
      })),
  );

  const conversations = conversationsQuery.data?.conversations ?? [];
  const available = helpersQuery.data?.helpers ?? [];
  const queries = [gigsQuery, conversationsQuery, helpersQuery, ...bidQueries];
  const loading = queries.some((q) => q.isLoading);
  const failed = queries.some((q) => q.isLoadingError);

  // Die Reihenfolge wird einmal beim Öffnen festgelegt (Offenes oben) und bleibt dann so: Einträge, die beim Lesen
  // oder Antippen ihren Platz wechseln, verwirren. Neue Helfer kommen unten dazu.
  const [order, setOrder] = useState<string[]>([]);
  const sorted = buildMyHelpers(gigs, bids, conversations);
  const place = (id: string) =>
    order.includes(id) ? order.indexOf(id) : order.length;
  const mine = [...sorted].sort((a, b) => place(a.id) - place(b.id));
  const newIds = loading
    ? []
    : mine.map((h) => h.id).filter((id) => !order.includes(id));
  if (newIds.length > 0) setOrder([...order, ...newIds]);

  const proposals = useRescheduleProposals().data?.proposals;
  const todos = buildTodos(gigs, bids, conversations, new Date(), proposals);
  const profile = available.find((h) => h.id === helperId);
  const shownName =
    mine.find((h) => h.id === helperId)?.name ?? profile?.displayName;
  const last = gigs.find((g) => g.address && g.postal_code);

  // Eine Rückmeldung ("Anfrage ist angekommen") soll den Seitenwechsel nach dem Abschicken überstehen,
  // beim nächsten Antippen aber verschwinden.
  const show = (next: SimpleTarget) => {
    onNavigate(next);
    window.scrollTo({ top: 0 });
  };
  const go = (next: SimpleTarget) => {
    setNotice(null);
    show(next);
  };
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
      <BookPage helpers={available} mine={mine} loading={loading} go={go} />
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
    page = <JobsPage gigs={gigs} bids={bids} loading={loading} go={go} />;
  } else if (seite === "helfer") {
    page = <HelpersPage mine={mine} loading={loading} go={go} />;
  } else {
    page = <StartPage todos={todos} gigs={gigs} loading={loading} go={go} />;
  }
  const activePage = seite === "ausschreiben" ? "buchen" : seite;

  const needsId =
    verificationQuery.data && verificationQuery.data.status !== "verified";

  return (
    <NoticeContext.Provider value={setNotice}>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-sidebar px-4 py-3 sm:gap-x-6 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="font-brand text-2xl text-primary">
              GreenMatch
            </span>
            <LanguageSwitch className="h-12 text-lg [&_button]:min-w-12" />
          </div>
          <div
            role="group"
            aria-label={t("app.simpleView.textSize")}
            data-tour="simple-text-size"
            className="flex items-center gap-2"
          >
            <span aria-hidden className="hidden pr-1 text-lg font-semibold sm:inline">
              {t("app.simpleView.text")}
            </span>
            {TEXT_SIZES.map((s) => (
              <button
                key={s.percent}
                type="button"
                aria-label={t(s.label)}
                title={t(s.label)}
                aria-pressed={textSize === s.percent}
                onClick={() => setTextSize(s.percent)}
                className={cn(
                  "flex size-12 items-center justify-center rounded-xl border border-input font-bold leading-none",
                  s.className,
                  textSize === s.percent
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-secondary/60 hover:bg-accent",
                )}
              >
                A
              </button>
            ))}
          </div>
          <nav className="-mx-2 flex w-full flex-wrap items-center justify-between gap-x-2 font-semibold sm:mx-0 sm:w-auto sm:gap-x-6 sm:text-lg">
            <Link
              to="/dashboard"
              className="flex min-h-12 items-center gap-2 rounded-xl px-2 sm:px-3 hover:bg-accent"
            >
              <LayoutDashboard aria-hidden className="size-5 text-primary" />
              {t("app.simpleView.toTheNormalView")}
            </Link>
            <button
              type="button"
              className="flex min-h-12 items-center gap-2 rounded-xl px-2 sm:px-3 hover:bg-accent"
              onClick={async () => {
                await signOut();
                void navigate({ to: "/" });
              }}
            >
              <LogOut aria-hidden className="size-5 text-primary" />
              {t("app.common.signOut")}
            </button>
          </nav>
        </header>

        <nav
          aria-label={t("app.common.sections")}
          className="border-b border-border bg-sidebar px-4 py-3 sm:px-6"
        >
          <ul className="mx-auto grid max-w-4xl grid-cols-2 gap-3 md:grid-cols-4">
            {PAGES.map(({ seite: key, label, icon: Icon }) => {
              const active = key === activePage;
              const count =
                key === "termine"
                  ? todos.filter((x) => x.target.seite === "termine").length
                  : key === "helfer"
                    ? todos.filter((x) => x.target.seite === "helfer").length
                    : 0;
              return (
                <li key={label}>
                  <button
                    type="button"
                    data-tour={key && `simple-nav-${key}`}
                    aria-current={active ? "page" : undefined}
                    onClick={() => go(key ? { seite: key } : {})}
                    className={cn(
                      "relative flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2 text-xl font-semibold leading-tight transition-colors md:flex-row md:gap-2",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input hover:bg-accent",
                    )}
                  >
                    <Icon aria-hidden className="size-6 shrink-0" />
                    {t(label)}
                    {count > 0 && (
                      <span
                        className="absolute -right-1 -top-2 flex size-7 items-center justify-center rounded-full bg-sun text-base font-bold text-foreground"
                        aria-label={t("app.simpleView.waitingForYou", { count })}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <main className="min-w-0 flex-1 px-4 pb-40 pt-8 sm:px-10">
          <div className="mx-auto max-w-4xl">
            {helperId && (
              <BigButton
                look="plain"
                className="mb-8"
                onClick={() =>
                  go({ seite: seite === "buchen" ? "buchen" : "helfer" })
                }
              >
                <ArrowLeft aria-hidden className="size-6" />
                {t("app.simpleView.backToTheSelection")}
              </BigButton>
            )}
            {needsId && (
              <div className="mx-auto mb-10 max-w-4xl space-y-3 rounded-3xl border border-warning-line bg-warning-soft p-6 text-xl">
                {verificationQuery.data?.status === "in_review" ? (
                  <p>
                    {t("app.simpleView.wereCheckingYourIdRight")}
                  </p>
                ) : (
                  <>
                    <p>
                      <strong>{t("app.simpleView.yourIdIsStillMissing")}</strong>{" "}{t("app.simpleView.withoutTheCheckYouCant")}
                    </p>
                    <Link
                      to="/profile"
                      hash="verification"
                      className="flex min-h-12 items-center font-semibold underline underline-offset-4"
                    >
                      {t("app.simpleView.uploadIdInYourProfile")}
                    </Link>
                  </>
                )}
              </div>
            )}
            {failed && (
              <div className="mx-auto mb-10 max-w-4xl space-y-4 rounded-3xl border border-destructive bg-card p-6">
                <p className="text-xl">
                  {t("app.simpleView.partOfThePageCouldnt")}
                </p>
                <BigButton
                  onClick={() =>
                    queries.forEach((q) => q.isLoadingError && void q.refetch())
                  }
                >
                  {t("app.common.tryAgain")}
                </BigButton>
              </div>
            )}
            {page}
          </div>
        </main>
        <NoticeBar notice={notice} onClose={() => setNotice(null)} />
      </div>
    </NoticeContext.Provider>
  );
}
