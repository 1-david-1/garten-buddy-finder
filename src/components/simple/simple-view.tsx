import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, LayoutDashboard, LogOut } from "lucide-react";
import { HelperPage } from "@/components/simple/helper-page";
import {
  BigButton,
  cardClass,
  Initials,
  NoticeBar,
  NoticeContext,
  type Notice,
} from "@/components/simple/simple-parts";
import { useAuth } from "@/lib/auth";
import { getMyGigs } from "@/lib/gigs.functions";
import { getAvailableHelpers } from "@/lib/marketplace.functions";
import { getMyConversations } from "@/lib/messaging.functions";
import { getNegotiationsForGig } from "@/lib/negotiations.functions";
import { buildMyHelpers, type SimpleBid } from "@/lib/simple-view";
import { useStoredState } from "@/lib/use-stored-state";
import { cn } from "@/lib/utils";
import { getMyVerification } from "@/lib/verification.functions";

/** Schriftgröße der ganzen Seite in Prozent. Alles ist in rem gesetzt und wächst deshalb mit. */
const TEXT_SIZES = [
  { percent: 100, label: "Normale Schrift", className: "text-lg" },
  { percent: 115, label: "Große Schrift", className: "text-2xl" },
  { percent: 132, label: "Sehr große Schrift", className: "text-3xl" },
] as const;
const isTextSize = (v: unknown): v is number =>
  TEXT_SIZES.some((s) => s.percent === v);

const NEW_HELPERS_SHOWN = 6;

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
  helperId,
  onSelect,
}: {
  helperId?: string;
  onSelect: (id: string | undefined) => void;
}) {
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
  const [allNew, setAllNew] = useState(false);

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
        gigTitle: g.title,
        helperId: n.helper_id,
        helperName: n.profiles?.display_name || "Helfer",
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
  const failed = queries.some((q) => q.isError);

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

  const mineIds = new Set(mine.map((h) => h.id));
  const others = available.filter((h) => !mineIds.has(h.id));

  // Am Computer steht rechts sofort der wichtigste Helfer; am Handy sieht man zuerst die Liste.
  // Einmal gewählt bleibt er stehen, auch wenn sich die Reihenfolge der Liste ändert.
  const [initialId, setInitialId] = useState<string>();
  const firstId = mine[0]?.id ?? others[0]?.id;
  useEffect(() => {
    if (!loading && !initialId && firstId) setInitialId(firstId);
  }, [loading, initialId, firstId]);
  const shownId = helperId ?? initialId;
  const profile = available.find((h) => h.id === shownId);
  const shownName =
    mine.find((h) => h.id === shownId)?.name ?? profile?.displayName;

  const select = (id: string | undefined) => {
    setNotice(null);
    onSelect(id);
    window.scrollTo({ top: 0 });
  };
  const refresh = useCallback(
    () => void queryClient.invalidateQueries(),
    [queryClient],
  );

  const entry = (id: string, name: string, hint: string, needsYou = false) => {
    const active = id === shownId;
    return (
      <li key={id}>
        <button
          type="button"
          aria-current={active ? "page" : undefined}
          onClick={() => select(id)}
          className={cn(
            "flex min-h-20 w-full items-center gap-4 rounded-2xl border px-4 py-3 text-left transition-colors",
            active
              ? "border-border hover:bg-accent/60 md:border-primary/60 md:bg-primary/15"
              : "border-border hover:bg-accent/60 md:border-transparent",
          )}
        >
          <Initials name={name} />
          <span className="min-w-0 flex-1">
            <span className="block break-words text-2xl font-semibold leading-tight">
              {name}
            </span>
            <span
              className={cn(
                "mt-1 block text-lg leading-snug",
                needsYou ? "text-amber-300" : "text-muted-foreground",
              )}
            >
              {hint}
            </span>
          </span>
          {needsYou && (
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-300 text-xl font-bold text-amber-950"
              role="img"
              aria-label="Hier wartet etwas auf dich"
            >
              !
            </span>
          )}
        </button>
      </li>
    );
  };

  const needsId =
    verificationQuery.data && verificationQuery.data.status !== "verified";

  return (
    <NoticeContext.Provider value={setNotice}>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        {/* Am Handy steht auf der Seite eines Helfers oben nur "Alle Helfer" - Einstellungen gibt es in der Liste */}
        <header
          className={cn(
            "flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-border bg-sidebar px-4 py-3 sm:px-6",
            helperId && "hidden md:flex",
          )}
        >
          <span className="font-brand text-2xl text-primary">
            GreenMatch<span className="text-foreground">.</span>
          </span>
          <div
            role="group"
            aria-label="Schriftgröße"
            className="flex items-center gap-2"
          >
            <span aria-hidden className="pr-1 text-lg font-semibold">
              Schrift
            </span>
            {TEXT_SIZES.map((s) => (
              <button
                key={s.percent}
                type="button"
                aria-label={s.label}
                title={s.label}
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
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-lg font-semibold">
            <Link
              to="/dashboard"
              className="flex min-h-12 items-center gap-2 rounded-xl px-3 hover:bg-accent"
            >
              <LayoutDashboard aria-hidden className="size-5 text-primary" />
              Zur normalen Ansicht
            </Link>
            <button
              type="button"
              className="flex min-h-12 items-center gap-2 rounded-xl px-3 hover:bg-accent"
              onClick={async () => {
                await signOut();
                void navigate({ to: "/" });
              }}
            >
              <LogOut aria-hidden className="size-5 text-primary" />
              Abmelden
            </button>
          </nav>
        </header>

        <div className="flex flex-1 flex-col md:flex-row">
          <nav
            aria-label="Helfer"
            className={cn(
              "shrink-0 border-border bg-sidebar px-4 py-8 md:block md:w-[min(24rem,38vw)] md:border-r md:py-0",
              helperId ? "hidden" : "flex-1 md:flex-none",
            )}
          >
            <div className="space-y-10 md:sticky md:top-0 md:max-h-screen md:overflow-y-auto md:py-8">
              <div>
                <h2 className="mb-3 px-2 font-brand text-xl">
                  Deine Helfer
                </h2>
                {mine.length > 0 ? (
                  <ul className="space-y-2">
                    {mine.map((h) => entry(h.id, h.name, h.hint, h.needsYou))}
                  </ul>
                ) : (
                  <p className="px-2 text-lg text-muted-foreground">
                    {loading
                      ? "Wird geladen …"
                      : "Noch niemand. Such dir unten jemanden aus."}
                  </p>
                )}
              </div>
              {others.length > 0 && (
                <div>
                  <h2 className="mb-3 px-2 font-brand text-xl">
                    Neue Helfer kennenlernen
                  </h2>
                  <ul className="space-y-2">
                    {(allNew ? others : others.slice(0, NEW_HELPERS_SHOWN)).map(
                      (h) =>
                        entry(
                          h.id,
                          h.displayName,
                          h.rating !== null
                            ? `${h.rating.toFixed(1).replace(".", ",")} von 5 Sternen`
                            : "Noch keine Bewertungen",
                        ),
                    )}
                  </ul>
                  {!allNew && others.length > NEW_HELPERS_SHOWN && (
                    <button
                      type="button"
                      onClick={() => setAllNew(true)}
                      className="mt-3 min-h-14 px-5 text-xl font-semibold text-primary underline underline-offset-4"
                    >
                      Alle {others.length} zeigen
                    </button>
                  )}
                </div>
              )}
            </div>
          </nav>

          <main
            className={cn(
              "min-w-0 flex-1 px-4 pb-40 pt-8 sm:px-10",
              !helperId && "hidden md:block",
            )}
          >
            {helperId && (
              <BigButton
                look="plain"
                className="mb-8 md:hidden"
                onClick={() => select(undefined)}
              >
                <ArrowLeft aria-hidden className="size-6" />
                Alle Helfer
              </BigButton>
            )}
            {needsId && (
              <div className="mx-auto mb-10 max-w-4xl space-y-3 rounded-3xl border border-amber-300/50 bg-amber-300/10 p-6 text-xl">
                {verificationQuery.data?.status === "in_review" ? (
                  <p>
                    Wir prüfen gerade deinen Ausweis. Bis dahin klappen
                    vielleicht noch nicht alle Knöpfe.
                  </p>
                ) : (
                  <>
                    <p>
                      <strong>Dein Ausweis fehlt noch.</strong> Ohne die Prüfung
                      kannst du nicht mit allen Helfern schreiben oder Termine
                      ausmachen.
                    </p>
                    <Link
                      to="/profile"
                      className="flex min-h-12 items-center font-semibold underline underline-offset-4"
                    >
                      Ausweis im Profil hochladen
                    </Link>
                  </>
                )}
              </div>
            )}
            {failed && (
              <div className="mx-auto mb-10 max-w-4xl space-y-4 rounded-3xl border border-destructive bg-card p-6">
                <p className="text-xl">
                  Ein Teil der Seite konnte nicht geladen werden. Prüfe, ob du
                  Internet hast, und versuche es noch einmal.
                </p>
                <BigButton
                  onClick={() =>
                    queries.forEach((q) => q.isError && void q.refetch())
                  }
                >
                  Noch einmal versuchen
                </BigButton>
              </div>
            )}
            {shownId && shownName ? (
              <HelperPage
                key={shownId}
                id={shownId}
                name={shownName}
                profile={profile}
                gigs={gigs}
                bids={bids.filter((b) => b.helperId === shownId)}
                conversations={conversations.filter(
                  (c) => c.otherUser.id === shownId,
                )}
                onChanged={refresh}
              />
            ) : loading ? (
              <p className={cn(cardClass, "mx-auto max-w-4xl p-6 text-xl")}>
                Einen Moment, deine Helfer werden geladen …
              </p>
            ) : (
              !failed && (
                <p className="text-xl">
                  {helperId
                    ? "Diesen Helfer gibt es hier nicht mehr. Wähle bitte jemand anderen aus der Liste."
                    : "Zurzeit ist leider kein Helfer verfügbar. Schau bitte später noch einmal vorbei."}
                </p>
              )
            )}
          </main>
        </div>
        <NoticeBar notice={notice} onClose={() => setNotice(null)} />
      </div>
    </NoticeContext.Provider>
  );
}
