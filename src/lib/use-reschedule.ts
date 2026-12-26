import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getMyRescheduleProposals,
  proposeReschedule,
  respondReschedule,
  withdrawReschedule,
} from "@/lib/reschedule.functions";
import { useI18n } from "@/lib/i18n";

/** Alles, was sich durch einen neuen Termin ändern kann - in der einfachen wie in der normalen Ansicht. */
const AFFECTED = [
  "reschedule-proposals",
  "my-gigs",
  "my-partners",
  "helper-gigs",
  "helper-dashboard",
  "helper-booking-info",
];

export function useRescheduleProposals() {
  const fn = useServerFn(getMyRescheduleProposals);
  return useQuery({
    queryKey: ["reschedule-proposals"],
    queryFn: () => fn(),
    refetchInterval: 60_000,
  });
}

/** Die Rückmeldung als fertiger Satz; wie sie angezeigt wird, entscheidet die jeweilige Ansicht. */
export function useReschedule({
  onDone,
  onError,
}: {
  onDone: (message: string) => void;
  onError: (message: string) => void;
}) {
  const { t, tm } = useI18n();
  const queryClient = useQueryClient();
  const proposeFn = useServerFn(proposeReschedule);
  const respondFn = useServerFn(respondReschedule);
  const withdrawFn = useServerFn(withdrawReschedule);
  const settled = {
    onError: (e: unknown) =>
      onError(
        e instanceof Error && e.message
          ? tm(e.message)
          : t("app.useReschedule.failed"),
      ),
    onSettled: () => {
      for (const key of AFFECTED)
        void queryClient.invalidateQueries({ queryKey: [key] });
    },
  };

  const propose = useMutation({
    mutationFn: (input: { gigId: string; scheduledAt: string }) =>
      proposeFn({ data: input }),
    onSuccess: () =>
      onDone(
        t("app.useReschedule.sent"),
      ),
    ...settled,
  });
  const respond = useMutation({
    mutationFn: (input: { proposalId: string; accept: boolean }) =>
      respondFn({ data: input }),
    onSuccess: (res) =>
      onDone(
        !res.accepted
          ? t("app.useReschedule.declined")
          : (tm(res.guardian?.message) ??
              (res.gigStatus === "pending_helper"
                ? t("app.useReschedule.waitingForParents")
                : t("app.useReschedule.confirmed"))),
      ),
    ...settled,
  });
  const withdraw = useMutation({
    mutationFn: (proposalId: string) => withdrawFn({ data: { proposalId } }),
    onSuccess: () => onDone(t("app.useReschedule.withdrawn")),
    ...settled,
  });

  return {
    propose,
    respond,
    withdraw,
    pending: propose.isPending || respond.isPending || withdraw.isPending,
  };
}
