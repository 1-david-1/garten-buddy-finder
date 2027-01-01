import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, Send } from "lucide-react";
import {
  BigButton,
  cardClass,
  fieldClass,
  problemText,
  Section,
  useNotice,
} from "@/components/simple/simple-parts";
import { useUnsaved } from "@/components/simple/unsaved";
import { supabase } from "@/integrations/supabase/client";
import {
  CONTACT_WARNING,
  containsPrivateContact,
} from "@/lib/contact-detection";
import {
  getConversationMessages,
  markConversationRead,
  MESSAGE_MAX_LENGTH,
  sendMessage,
  startConversation,
} from "@/lib/messaging.functions";
import { whenInWords, type SimpleConversation } from "@/lib/simple-view";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { useChatContactState } from "@/lib/use-chat-contact-state";

const SHOWN = 4;

/**
 * Alle Nachrichten mit einem Helfer an einem Ort. In der normalen App kann es je Auftrag eine eigene Unterhaltung geben;
 * hier werden sie zusammengelegt, damit keine Antwort in einer anderen Unterhaltung untergeht.
 */
export function SimpleChat({
  helperId,
  helperName,
  conversations,
}: {
  helperId: string;
  helperName: string;
  /** Unterhaltungen mit diesem Helfer, die neueste zuerst */
  conversations: SimpleConversation[];
}) {
  const { t, tm, intl } = useI18n();
  const queryClient = useQueryClient();
  const notify = useNotice();
  const getFn = useServerFn(getConversationMessages);
  const sendFn = useServerFn(sendMessage);
  const startFn = useServerFn(startConversation);
  const readFn = useServerFn(markConversationRead);
  const [text, setText] = useState("");
  const [all, setAll] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const ids = conversations.map((c) => c.id);
  const idKey = [...ids].sort().join(",");
  const contact = useChatContactState(ids[0]);
  const unreadKey = conversations
    .filter((c) => c.unreadCount > 0)
    .map((c) => c.id)
    .join(",");

  const query = useQuery({
    queryKey: ["simple-messages", helperId, idKey],
    queryFn: async () => {
      const lists = await Promise.all(
        ids.map((conversationId) => getFn({ data: { conversationId } })),
      );
      return lists
        .flatMap((l) => l.messages)
        .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    },
    enabled: ids.length > 0,
    refetchInterval: 30_000,
  });

  // Neue Nachrichten sofort zeigen
  useEffect(() => {
    if (!idKey) return;
    let channel = supabase.channel(`simple-messages:${helperId}`);
    for (const id of idKey.split(",")) {
      channel = channel.on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${id}`,
        },
        () => {
          void queryClient.invalidateQueries({
            queryKey: ["simple-messages", helperId],
          });
          void queryClient.invalidateQueries({
            queryKey: ["dashboard-conversations"],
          });
        },
      );
    }
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [idKey, helperId, queryClient]);

  // Erst als gelesen melden, wenn die Nachrichten wirklich auf dem Bildschirm zu sehen waren
  const loaded = query.isSuccess;
  useEffect(() => {
    const el = listRef.current;
    if (!el || !unreadKey || !loaded) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void Promise.all(
          unreadKey
            .split(",")
            .map((conversationId) => readFn({ data: { conversationId } })),
        )
          .then(() =>
            queryClient.invalidateQueries({
              queryKey: ["dashboard-conversations"],
            }),
          )
          .catch(() => undefined); // bleibt dann einfach als ungelesen markiert
      },
      { threshold: 0.5 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [unreadKey, loaded, readFn, queryClient]);

  const send = useMutation({
    mutationFn: async (body: string) => {
      const conversationId =
        ids[0] ??
        (await startFn({ data: { otherUserId: helperId } })).conversationId;
      await sendFn({ data: { conversationId, body } });
    },
    onSuccess: () => {
      setText("");
      notify({
        tone: "good",
        text: t("app.simpleChat.yourMessageToHasBeen", { helperName }),
      });
      void queryClient.invalidateQueries({
        queryKey: ["simple-messages", helperId],
      });
    },
    onError: (e) => notify({ tone: "bad", text: problemText(e, t, tm) }),
    onSettled: () => {
      void contact.refresh();
      return queryClient.invalidateQueries({ queryKey: ["dashboard-conversations"] });
    },
  });

  useUnsaved("chat", !!text.trim() && !send.isPending);

  const messages = query.data ?? [];
  const shown = all ? messages : messages.slice(-SHOWN);

  return (
    <Section id="nachrichten" title={t("app.common.messages")} icon={<MessageSquare />}>
      <div className={cn(cardClass, "space-y-5 p-5 sm:p-7")}>
      {query.isLoadingError && (
        <div className="space-y-3">
          <p className="text-xl text-destructive">
            {t("app.simpleChat.theMessagesCouldntBeLoaded")}
          </p>
          <BigButton look="plain" onClick={() => query.refetch()}>
            {t("app.common.tryAgain")}
          </BigButton>
        </div>
      )}
      {messages.length > shown.length && (
        <BigButton look="plain" onClick={() => setAll(true)}>
          {t("app.simpleChat.showOlderMessages")}
        </BigButton>
      )}
      <div ref={listRef} className="space-y-4">
        {query.isLoading && (
          <p className="text-xl">{t("app.simpleChat.loadingMessages")}</p>
        )}
        {shown.map((m) => {
          const theirs = m.senderId === helperId;
          return (
            <div
              key={m.id}
              className={cn(
                "max-w-[90%] rounded-3xl border px-5 py-4",
                theirs
                  ? "rounded-bl-md border-border bg-secondary"
                  : "ml-auto rounded-br-md border-primary/40 bg-primary/15",
              )}
            >
              <p className="text-lg text-muted-foreground">
                <strong className="text-foreground">
                  {theirs ? helperName : t("app.simpleChat.you")}
                </strong>
                , {whenInWords(m.createdAt, undefined, intl)}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-xl">
                {m.body}
              </p>
            </div>
          );
        })}
      </div>

      {contact.locked ? (
        <div role="status" className="space-y-3 text-xl">
          <p className="font-semibold text-destructive">{contact.locked}</p>
          <p>
            {t("app.chat.lockedReview")}{" "}
            <Link to="/nutzungsbedingungen" hash="widerspruch" className="font-semibold underline underline-offset-4">
              {t("app.chat.lockedAppeal")}
            </Link>
          </p>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (send.isPending) return;
            if (!text.trim()) {
              notify({
                tone: "bad",
                text: t("app.simpleChat.pleaseWriteSomethingInThe"),
              });
              return;
            }
            send.mutate(text);
          }}
        >
          <label htmlFor="simple-message" className="block text-xl font-semibold">
            {t("app.simpleChat.writeSomethingTo", { helperName })}
          </label>
          <textarea
            id="simple-message"
            rows={3}
            maxLength={MESSAGE_MAX_LENGTH}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              notify(null);
            }}
            className={fieldClass}
          />
          {containsPrivateContact(text) && (
            <p role="alert" className="text-lg font-semibold text-destructive">
              {tm(CONTACT_WARNING)}
            </p>
          )}
          {contact.warning && (
            <p role="status" className="text-lg font-semibold text-destructive">
              {contact.warning}
            </p>
          )}
          <BigButton type="submit" disabled={send.isPending}>
            <Send aria-hidden className="size-6" />
            {send.isPending ? t("app.common.sending") : t("app.simpleChat.sendMessage")}
          </BigButton>
        </form>
      )}
      </div>
    </Section>
  );
}
