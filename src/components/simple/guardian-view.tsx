import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CalendarCheck, CircleCheck, Home, UserRound } from "lucide-react";
import {
  ChildDatesPage,
  ChildPage,
  DecidePage,
  GuardianStartPage,
} from "@/components/simple/guardian-pages";
import { HelpPage } from "@/components/simple/help-page";
import { IdPage } from "@/components/simple/id-page";
import { MyDataPage } from "@/components/simple/my-data-page";
import { IdBanner, SimpleFrame, useSimpleFrame } from "@/components/simple/simple-frame";
import { BigButton, cardClass } from "@/components/simple/simple-parts";
import type { SimpleViewProps } from "@/components/simple/simple-view";
import { UnsavedGuard } from "@/components/simple/unsaved";
import { GUARDIAN_OVERVIEW_KEY, useGuardianOverview } from "@/hooks/use-guardian-overview";
import { useAuth } from "@/lib/auth";
import { buildGuardianTodos } from "@/lib/simple-guardian";
import { cn } from "@/lib/utils";
import { SieByDefault, useI18n } from "@/lib/i18n";

/** Die vier Bereiche, die immer oben stehen. */
const PAGES = [
  { seite: undefined, label: "app.simpleView.start", icon: Home },
  { seite: "zustimmen", label: "app.simpleParent.decide", icon: CircleCheck },
  { seite: "termine", label: "app.common.appointments", icon: CalendarCheck },
  { seite: "kind", label: "app.simpleParent.child", icon: UserRound },
] as const;

/** Einfache Ansicht für Eltern: zustimmen, Termine des Kindes sehen, Konto des Kindes pausieren. */
export function SimpleGuardianView(props: SimpleViewProps) {
  return (
    <SieByDefault>
      <UnsavedGuard>
        <Pages {...props} />
      </UnsavedGuard>
    </SieByDefault>
  );
}

function Pages({ target, onNavigate, onLeave }: SimpleViewProps) {
  const { t, tm } = useI18n();
  const { seite } = target;
  const queryClient = useQueryClient();
  const frame = useSimpleFrame({ target, onNavigate });
  const { show, go, leave } = frame;
  const query = useGuardianOverview();
  const overview = query.data;
  const kids = overview?.children ?? [];

  const verification = overview?.verification;
  // Verlangen wir den Ausweis noch einmal, bleibt der Stand so, bis wir geprüft haben. Schon geschickt heißt aber: abwarten.
  const idStatus =
    verification?.status === "reverification_required" && verification.underReview
      ? "in_review"
      : verification?.status;
  const todos = buildGuardianTodos(kids, t);

  let page;
  if (seite === "hilfe") {
    page = <HelpPage role="guardian" go={go} />;
  } else if (seite === "daten") {
    page = (
      <MyDataPage
        role="guardian"
        status={idStatus}
        statusFailed={query.isLoadingError}
        go={go}
        onDeleted={() => void leave()}
      />
    );
  } else if (seite === "ausweis") {
    page = (
      <IdPage
        allowFace
        status={idStatus}
        failed={query.isLoadingError}
        onDone={() => {
          void queryClient.invalidateQueries({ queryKey: GUARDIAN_OVERVIEW_KEY });
          show({});
        }}
      />
    );
  } else if (!overview) {
    page = query.isLoadingError ? null : (
      <p className="text-xl">{t("app.simpleView.oneMoment")}</p>
    );
  } else if (kids.length === 0) {
    page = (
      <div className={cn(cardClass, "space-y-4 p-5 text-xl sm:p-7")}>
        <h1 className="font-brand text-3xl">{t("app.parents.noChildIsLinkedTo")}</h1>
        <p>{t("app.parents.toLinkOneOpenYour")}</p>
        <SwitchAccount />
      </div>
    );
  } else if (seite === "zustimmen") {
    page = (
      <DecidePage
        kids={kids}
        target={target}
        canDecide={idStatus === "verified"}
        go={go}
        show={show}
      />
    );
  } else if (seite === "termine") {
    page = <ChildDatesPage kids={kids} />;
  } else if (seite === "kind") {
    page = <ChildPage kids={kids} verified={idStatus === "verified"} />;
  } else {
    page = <GuardianStartPage todos={todos} kids={kids} go={go} />;
  }

  const waiting = (key: string) => todos.filter((x) => x.target.seite === key).length;

  return (
    <SimpleFrame
      frame={frame}
      seite={seite}
      areas={PAGES.map((p) => ({ ...p, count: p.seite ? waiting(p.seite) : 0 }))}
      activeArea={seite}
      onLeave={onLeave}
      banner={
        idStatus &&
        idStatus !== "verified" &&
        seite !== "ausweis" && (
          <IdBanner
            status={idStatus}
            hint={t("app.parents.beforeYouCanGiveYour")}
            reason={
              verification?.rejectedReason &&
              t("app.parents.rejected", { rejectedReason: tm(verification.rejectedReason) })
            }
            onStart={() => go({ seite: "ausweis" })}
          />
        )
      }
      failed={query.isLoadingError}
      onRetry={() => void query.refetch()}
    >
      {page}
    </SimpleFrame>
  );
}

/** Zeigt, welches Konto angemeldet ist, falls das Kind mit einem anderen verknüpft ist. */
function SwitchAccount() {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <>
      {user?.email && (
        <p className="[overflow-wrap:anywhere]">{t("app.parents.signedInAs", { email: user.email })}</p>
      )}
      <BigButton
        onClick={async () => {
          await signOut();
          void navigate({ to: "/auth", search: { next: "/eltern" }, ignoreBlocker: true });
        }}
      >
        {t("app.parents.switchAccount")}
      </BigButton>
    </>
  );
}
