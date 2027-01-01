/** Logik der einfachen Ansicht für Eltern, ohne React und daher testbar. */
import type { GuardianApprovalItem, GuardianChildOverview } from "@/lib/server/guardian.server";
import type { GuardianOfferItem } from "@/lib/server/youth-offers.server";
import type { SimpleTodo } from "@/lib/simple-view";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** Eine Entscheidung: über einen Auftrag oder über ein Angebot oder Gebot des Kindes */
export type Decision = { id: string; child: GuardianChildOverview; createdAt: string } & (
  | { type: "job"; item: GuardianApprovalItem }
  | { type: "offer"; item: GuardianOfferItem }
);

export function allDecisions(children: GuardianChildOverview[]): Decision[] {
  return children.flatMap((child) => [
    ...child.approvals.map((item) => ({
      type: "job" as const,
      id: item.requestId,
      createdAt: item.createdAt,
      child,
      item,
    })),
    ...child.offers.map((item) => ({
      type: "offer" as const,
      id: item.approvalId,
      createdAt: item.createdAt,
      child,
      item,
    })),
  ]);
}

/** Was noch zu entscheiden ist. Was am längsten wartet, läuft zuerst ab und steht deshalb vorn. */
export const openDecisions = (children: GuardianChildOverview[]): Decision[] =>
  allDecisions(children)
    .filter((d) => d.item.status === "pending")
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));

export type ChildJob = { child: GuardianChildOverview; item: GuardianApprovalItem };

/** Freigegebene Aufträge des Kindes. Abgesagte stehen unter „vorbei“. */
export function childJobs(
  children: GuardianChildOverview[],
  now: Date = new Date(),
): { coming: ChildJob[]; past: ChildJob[] } {
  const all = children
    .flatMap((child) =>
      child.approvals
        .filter((item) => item.status === "approved")
        .map((item) => ({ child, item })),
    )
    .sort((a, b) =>
      (a.item.job.scheduledAt ?? "9999") < (b.item.job.scheduledAt ?? "9999") ? -1 : 1,
    );
  const isComing = ({ item: { job } }: ChildJob) =>
    job.gigStatus === "in_progress" ||
    (["pending_helper", "assigned"].includes(job.gigStatus) &&
      (!job.scheduledAt || new Date(job.scheduledAt) > now));
  return {
    coming: all.filter(isComing),
    past: all.filter((x) => !isComing(x)).reverse(),
  };
}

/** Zurückziehen geht nur, solange die Arbeit nicht begonnen hat. */
export const canWithdraw = (item: GuardianApprovalItem): boolean =>
  item.status === "approved" && ["pending_helper", "assigned"].includes(item.job.gigStatus);

export function buildGuardianTodos(children: GuardianChildOverview[], t: Translate): SimpleTodo[] {
  return [
    ...children
      .filter((c) => !c.consentGiven)
      .map((c) => ({
        key: `${c.childId}-consent`,
        text: t("app.simpleParent.todoConsent", { name: c.childName }),
        target: { seite: "kind" as const },
      })),
    ...openDecisions(children).map((d) => ({
      key: d.id,
      text: t(
        d.type === "job"
          ? "app.simpleParent.todoJob"
          : d.item.kind === "bid"
            ? "app.simpleParent.todoBid"
            : "app.simpleParent.todoListing",
        { name: d.child.childName },
      ),
      target: { seite: "zustimmen" as const, anfrage: d.id },
    })),
  ];
}
