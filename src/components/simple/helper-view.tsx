import { useCallback, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Home, Inbox, MessageSquare } from "lucide-react";
import { HelpPage } from "@/components/simple/help-page";
import { HelperIdPage } from "@/components/simple/helper-id-page";
import {
  CustomerPage,
  CustomersPage,
  HelperDatesPage,
  HelperStartPage,
  RequestsPage,
  WorkPage,
} from "@/components/simple/helper-pages";
import { MyDataPage } from "@/components/simple/my-data-page";
import {
  IdBanner,
  SimpleFrame,
  useSeenCancelled,
  useSimpleFrame,
} from "@/components/simple/simple-frame";
import type { SimpleViewProps } from "@/components/simple/simple-view";
import { BigButton } from "@/components/simple/simple-parts";
import { UnsavedGuard } from "@/components/simple/unsaved";
import { useAuth } from "@/lib/auth";
import { getAvailableGigs } from "@/lib/gigs.functions";
import { getHelperGigs } from "@/lib/helper-dashboard.functions";
import { getMyConversations } from "@/lib/messaging.functions";
import { getMyRequests } from "@/lib/negotiations.functions";
import { rememberSimpleView } from "@/lib/simple-choice";
import {
  buildCustomers,
  buildHelperTodos,
  cancelledJobs,
  type WorkFilter,
} from "@/lib/simple-helper";
import { useRescheduleProposals } from "@/lib/use-reschedule";
import { getMyVerification } from "@/lib/verification.functions";
import { useI18n } from "@/lib/i18n";

/** Die vier Bereiche, die immer oben stehen. */
const PAGES = [
  { seite: undefined, label: "app.simpleView.start", icon: Home },
  { seite: "anfragen", label: "app.simpleHelper.requests", icon: Inbox },
  { seite: "termine", label: "app.common.appointments", icon: CalendarCheck },
  { seite: "nachrichten", label: "app.common.messages", icon: MessageSquare },
] as const;

/** Einfache Ansicht für Helfer: Anfragen beantworten, Arbeit finden, Termine und Nachrichten. */
export function SimpleHelperView(props: SimpleViewProps & { isYouth: boolean }) {
  return (
    <UnsavedGuard>
      <Pages {...props} />
    </UnsavedGuard>
  );
}

function Pages({ target, onNavigate, onLeave, isYouth }: SimpleViewProps & { isYouth: boolean }) {
  const { t } = useI18n();
  const { seite, person, teil } = target;
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { seen, markSeen } = useSeenCancelled();
  const [filter, setFilter] = useState<WorkFilter>({ work: "", district: "" });
  const frame = useSimpleFrame({
    target,
    onNavigate,
    jump: teil === "nachrichten" ? "nachrichten" : null,
  });
  const { show, go, leave } = frame;

  const gigsFn = useServerFn(getHelperGigs);
  const offersFn = useServerFn(getMyRequests);
  const openFn = useServerFn(getAvailableGigs);
  const conversationsFn = useServerFn(getMyConversations);
  const verificationFn = useServerFn(getMyVerification);

  // Dieselben Cache-Schlüssel wie in der normalen Ansicht: Der Wechsel lädt nichts doppelt.
  const jobsQuery = useQuery({
    queryKey: ["helper-gigs"],
    queryFn: () => gigsFn(),
    refetchInterval: 60_000,
  });
  const offersQuery = useQuery({
    queryKey: ["helper-requests"],
    queryFn: () => offersFn(),
    refetchInterval: 60_000,
  });
  const conversationsQuery = useQuery({
    queryKey: ["dashboard-conversations"],
    queryFn: () => conversationsFn(),
    refetchInterval: 30_000,
  });
  const openQuery = useQuery({
    queryKey: ["available-gigs"],
    queryFn: () => openFn(),
    enabled: seite === "arbeit",
  });
  const verificationQuery = useQuery({
    queryKey: ["my-verification"],
    queryFn: () => verificationFn(),
  });
  const proposals = useRescheduleProposals().data?.proposals;

  const jobs = jobsQuery.data ?? [];
  const offers = offersQuery.data ?? [];
  const conversations = conversationsQuery.data?.conversations ?? [];
  const queries = [jobsQuery, offersQuery, conversationsQuery];
  const loading = queries.some((q) => q.isLoading);
  const checked = [...queries, openQuery, verificationQuery];

  const verification = verificationQuery.data;
  // Verlangen wir den Ausweis noch einmal, bleibt der Stand so, bis wir geprüft haben. Schon geschickt heißt aber: abwarten.
  const idStatus =
    verification?.status === "reverification_required" &&
    (verification.identity?.state === "pending" || verification.guardian?.state === "pending")
      ? "in_review"
      : verification?.status;

  const cancelled = cancelledJobs(jobs, seen);
  const todos = buildHelperTodos({ jobs, offers, conversations, proposals, cancelled }, t);
  const customers = buildCustomers(jobs, conversations);
  const customer = customers.find((c) => c.id === person);
  const refresh = useCallback(() => void queryClient.invalidateQueries(), [queryClient]);

  let page;
  if (seite === "nachrichten" && person) {
    page = customer ? (
      <CustomerPage
        key={person}
        id={person}
        name={customer.name}
        jobs={jobs}
        isYouth={isYouth}
        conversations={conversations.filter((c) => c.otherUser.id === person)}
        toMessages={teil === "nachrichten"}
        onChanged={refresh}
      />
    ) : (
      <p className="text-xl">
        {t(loading ? "app.simpleView.oneMoment" : "app.simpleHelper.customerGone")}
      </p>
    );
  } else if (seite === "nachrichten") {
    page = <CustomersPage customers={customers} loading={loading} go={go} />;
  } else if (seite === "anfragen") {
    page = <RequestsPage jobs={jobs} offers={offers} isYouth={isYouth} loading={loading} go={go} />;
  } else if (seite === "arbeit") {
    page = (
      <WorkPage
        gigs={openQuery.data?.gigs ?? []}
        offers={offers}
        isYouth={isYouth}
        loading={openQuery.isLoading}
        filter={filter}
        onFilter={setFilter}
        go={show}
      />
    );
  } else if (seite === "termine") {
    page = (
      <HelperDatesPage
        jobs={jobs}
        cancelled={cancelled}
        onSeen={(id) => markSeen([id])}
        isYouth={isYouth}
        loading={loading}
        go={go}
      />
    );
  } else if (seite === "ausweis") {
    page = (
      <HelperIdPage
        verification={verification}
        status={idStatus}
        failed={verificationQuery.isLoadingError}
        onDone={() => show({ seite: "ausweis" })}
      />
    );
  } else if (seite === "daten") {
    page = (
      <MyDataPage
        role="helper"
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
    page = <HelpPage role="helper" go={go} />;
  } else {
    page = (
      <HelperStartPage todos={todos} jobs={jobs} isYouth={isYouth} loading={loading} go={go} />
    );
  }

  const waiting = (key: string) => todos.filter((x) => x.target.seite === key).length;
  const safetyMissing =
    idStatus === "verified" && verification && !verification.consents.helperSafetyAccepted;

  return (
    <SimpleFrame
      frame={frame}
      seite={seite}
      areas={PAGES.map((p) => ({ ...p, count: p.seite ? waiting(p.seite) : 0 }))}
      activeArea={seite === "arbeit" ? "anfragen" : seite}
      onLeave={onLeave}
      onBack={person ? () => go({ seite: "nachrichten" }) : undefined}
      banner={
        seite === "ausweis" ? null : safetyMissing ? (
          <div className="mb-10 space-y-3 rounded-3xl border border-warning-line bg-warning-soft p-6 text-xl">
            <p>{t("app.simpleHelper.safetyMissing")}</p>
            <BigButton onClick={() => go({ seite: "ausweis" })}>
              {t("app.simpleHelper.safetyRead")}
            </BigButton>
          </div>
        ) : idStatus && idStatus !== "verified" ? (
          <IdBanner
            status={idStatus}
            hint={t("app.simpleHelper.withoutId")}
            onStart={() => go({ seite: "ausweis" })}
          />
        ) : null
      }
      failed={checked.some((q) => q.isLoadingError)}
      onRetry={() => checked.forEach((q) => q.isLoadingError && void q.refetch())}
    >
      {page}
    </SimpleFrame>
  );
}
