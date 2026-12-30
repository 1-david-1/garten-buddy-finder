import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import {
  EMPTY_VISIT,
  briefText,
  isVisits,
  lastWishes,
  openPointsText,
  sentToHelper,
  type Visit,
  type Visits,
} from "@/lib/job-walk";
import { sendMessage, startConversation } from "@/lib/messaging.functions";
import { useStoredState } from "@/lib/use-stored-state";

type Job = {
  id: string;
  title: string;
  service_type: string;
  created_at: string;
  assigned_helper_id: string | null;
  helper_name?: string | null;
};

/**
 * Die Rundgänge, je Auftrag einer. Sie liegen im Browser; der Helfer erfährt davon erst durch die Nachricht, und die geht über den
 * gewohnten Chat mit allen seinen Prüfungen. Nachgeschlagen wird nur mit der Nummer eigener Aufträge, deshalb sieht ein anderes Konto
 * auf demselben Gerät nichts davon.
 */
export function useVisits(jobs: Job[]) {
  const { t, tm } = useI18n();
  const [visits, setVisits] = useStoredState<Visits>(
    "gm-walk:v1",
    {},
    isVisits,
  );
  const of = (id: string): Visit => visits[id] ?? EMPTY_VISIT;
  const change = (id: string, next: Partial<Visit>) =>
    setVisits((all) => ({
      ...all,
      [id]: { ...(all[id] ?? EMPTY_VISIT), ...next },
    }));

  const start = useServerFn(startConversation);
  const write = useServerFn(sendMessage);
  const send = useMutation({
    mutationFn: async ({ job, body }: { job: Job; body: string; field: "sent" | "sentOpen" }) => {
      const { conversationId } = await start({
        data: { otherUserId: job.assigned_helper_id!, gigId: job.id },
      });
      await write({ data: { conversationId, body } });
    },
    onSuccess: (_, { job, body, field }) => {
      const sentTo = job.assigned_helper_id ?? undefined;
      // Was an jemand anderen ging, zählt für diesen Helfer nicht mehr mit.
      const { sent, sentOpen } = sentToHelper(of(job.id), job.assigned_helper_id);
      change(job.id, { sent, sentOpen, sentTo, [field]: body });
      toast.success(
        t(field === "sent" ? "app.walk.sentToast" : "app.walk.sentOpen", {
          name: job.helper_name ?? t("app.common.helper"),
        }),
      );
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  return {
    of,
    change,
    last: (job: Job) => lastWishes(visits, job, jobs),
    brief: (job: Job) =>
      briefText(job.service_type, of(job.id), tm(job.title), t),
    open: (job: Job) =>
      openPointsText(job.service_type, of(job.id), tm(job.title), t),
    send,
  };
}
export type VisitStore = ReturnType<typeof useVisits>;
