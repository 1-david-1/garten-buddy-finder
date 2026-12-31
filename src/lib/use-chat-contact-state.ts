import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getChatContactState } from "@/lib/messaging.functions";
import { useI18n } from "@/lib/i18n";

/** Sperre oder Warnung wegen Kontaktdaten in diesem Chat, als fertiger Text. Durchgesetzt wird die Sperre in der Datenbank. */
export function useChatContactState(conversationId: string | undefined) {
  const { t } = useI18n();
  const stateFn = useServerFn(getChatContactState);
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["chat-contact-state", conversationId],
    queryFn: () => stateFn({ data: { conversationId: conversationId! } }),
    enabled: !!conversationId,
  });
  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ["chat-contact-state"] }),
    [queryClient],
  );
  return {
    locked: data?.locked ? t(data.locked === "chat" ? "app.chat.lockedChat" : "app.chat.lockedYouth") : null,
    warning: data?.left ? t(data.left === 1 ? "app.chat.contactLeftOne" : "app.chat.contactLeft", { n: data.left }) : null,
    refresh,
  };
}
