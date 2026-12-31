import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { ContractNotice } from "@/components/contract-notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { SafetyActions } from "@/components/safety-actions";
import { CONTACT_WARNING, containsPrivateContact } from "@/lib/contact-detection";
import {
  getConversationDetail,
  getConversationMessages,
  markConversationRead,
  sendMessage,
  type MessageItem,
} from "@/lib/messaging.functions";
import {
  getGigDetails,
  proposeGigDate,
} from "@/lib/gigs.functions";
import { respondToBooking } from "@/lib/service-listings.functions";
import { useAppNavItems } from "@/lib/use-app-nav";
import { supabase } from "@/integrations/supabase/client";
import { mergeMessages } from "@/lib/chat-messages";
import { berlinInputToIso } from "@/lib/berlin-time";
import { useI18n } from "@/lib/i18n";
import { useChatContactState } from "@/lib/use-chat-contact-state";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute(
  "/_authenticated/messages/$conversationId",
)({
  beforeLoad: ({ params }) => {
    if (!UUID.test(params.conversationId)) throw redirect({ to: "/messages" });
  },
  loader: ({ params }) =>
    getConversationDetail({ data: { conversationId: params.conversationId } }),
  component: ConversationDetail,
  // Jeder Chat bekommt eine frische Seite. Sonst stünde ein angefangener Text beim Wechsel im nächsten Chat.
  remountDeps: ({ params }) => params,
});

function ConversationDetail() {
  const { t, tm, intl } = useI18n();
  const { conversationId } = Route.useParams();
  const { conversation } = Route.useLoaderData();
  const { navItems } = useAppNavItems();
  const getMessages = useServerFn(getConversationMessages);
  const send = useServerFn(sendMessage);
  const markRead = useServerFn(markConversationRead);
  const getGigFn = useServerFn(getGigDetails);
  const proposeDateFn = useServerFn(proposeGigDate);
  const respondFn = useServerFn(respondToBooking);
  const queryClient = useQueryClient();
  const contact = useChatContactState(conversationId);

  const [userId, setUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [dateProposal, setDateProposal] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id ?? null);
    });
  }, []);

  const gigQuery = useQuery({
    queryKey: ["gig", conversation.gigId],
    queryFn: () => getGigFn({ data: { gigId: conversation.gigId! } }),
    enabled: !!conversation.gigId,
  });

  const proposeDateMutation = useMutation({
    mutationFn: (input: { gigId: string; scheduledAt: string }) =>
      proposeDateFn({ data: input }),
    onSuccess: (res) => {
      toast.success(t("app.common.suggestedAppointmentSent"));
      if (res?.guardian) toast.info(tm(res.guardian.message));
      queryClient.invalidateQueries({ queryKey: ["gig", conversation.gigId] });
      setDateProposal("");
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  const respondMutation = useMutation({
    mutationFn: async (input: { gigId: string; accept: boolean; customerId: string; expectedScheduledAt?: string | null }) => {
      await respondFn({
        data: { gigId: input.gigId, accept: input.accept, expectedScheduledAt: input.expectedScheduledAt },
      });
      return input;
    },
    onSuccess: (input) => {
      toast.success(input.accept ? t("app.chat.appointmentConfirmed") : t("app.chat.requestDeclined"));
      queryClient.invalidateQueries({ queryKey: ["gig", conversation.gigId] });
    },
    onError: (err) => toast.error(tm((err as Error).message)),
  });

  useEffect(() => {
    let active = true;
    setMessages([]);
    setLoadFailed(false);
    setIsLoading(true);
    getMessages({ data: { conversationId } })
      .then((page) => {
        if (!active) return;
        setMessages((current) => mergeMessages(page.messages, current));
        setHasOlder(page.hasOlder);
      })
      .catch(() => active && setLoadFailed(true))
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [conversationId, getMessages, attempt]);

  // Gelesen ist nur, was wirklich zu sehen ist: nicht in einem Tab im Hintergrund.
  const seen = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    markRead({ data: { conversationId } })
      .then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }))
      .catch(() => undefined);
  }, [conversationId, markRead, queryClient]);
  // Nach einer Unterbrechung (Funkloch, Tab im Hintergrund) nachladen, was der Live-Kanal verpasst hat.
  const catchUp = useCallback(() => {
    getMessages({ data: { conversationId } })
      .then((page) => setMessages((current) => mergeMessages(current, page.messages)))
      .catch(() => undefined);
  }, [conversationId, getMessages]);
  useEffect(() => {
    seen();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      seen();
      catchUp();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [seen, catchUp]);

  async function loadOlder() {
    const first = messages[0];
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await getMessages({ data: { conversationId, before: first.createdAt } });
      setMessages((current) => mergeMessages(page.messages, current));
      setHasOlder(page.hasOlder);
    } catch (error) {
      toast.error(tm((error as Error).message));
    } finally {
      setLoadingOlder(false);
    }
  }

  useEffect(() => {
    const channel = supabase
      .channel(`messages:${conversationId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as {
            id: string;
            sender_id: string;
            body: string;
            created_at: string;
          };
          setMessages((current) =>
            current.some((message) => message.id === incoming.id)
              ? current
              : [
                  ...current,
                  {
                    id: incoming.id,
                    senderId: incoming.sender_id,
                    body: incoming.body,
                    createdAt: incoming.created_at,
                  },
                ],
          );
          seen();
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") catchUp();
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId, seen, catchUp]);

  // Nur bei einer neuen Nachricht nach unten springen, nicht beim Nachladen älterer.
  const newestId = messages.at(-1)?.id;
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [newestId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input.trim() || isSending) return;
    setIsSending(true);
    try {
      const { message } = await send({ data: { conversationId, body: input } });
      setMessages((current) =>
        current.some((item) => item.id === message.id)
          ? current
          : [...current, message],
      );
      setInput("");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? tm(error.message)
          : t("app.chat.theMessageCouldntBeSent"),
      );
    } finally {
      setIsSending(false);
      void contact.refresh();
    }
  }

  return (
    <DashboardShell
      title={t("app.common.messages")}
      navItems={navItems}
      activeKey="messages"
    >
      <section className="flex min-h-[calc(100dvh-13rem)] max-w-4xl flex-col overflow-hidden rounded-xl border border-border bg-card">
        <header className="flex flex-col gap-3 border-b border-border bg-muted/30 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-full bg-primary/15 font-medium text-primary">
              {conversation.otherUser.displayName.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1 basis-[60%] sm:basis-0">
              <h1 className="truncate font-medium">
                {conversation.otherUser.displayName}
              </h1>
              {conversation.contextLabel && (
                <p className="truncate text-xs text-muted-foreground">
                  {tm(conversation.contextLabel)}
                </p>
              )}
            </div>
            <SafetyActions
              userId={conversation.otherUser.id}
              userName={conversation.otherUser.displayName}
              gigId={conversation.gigId ?? undefined}
            />
          </div>
          {gigQuery.data?.gig && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <div className="flex flex-col">
                <span className="text-sm font-medium">
                  {gigQuery.data.gig.status === "pending_helper"
                    ? t("app.chat.arrangeAnAppointment")
                    : t("app.common.appointment")}
                </span>
                <span className="text-sm text-muted-foreground">
                  {gigQuery.data.gig.scheduled_at
                    ? new Date(gigQuery.data.gig.scheduled_at).toLocaleString(intl, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" })
                    : t("app.chat.noAppointmentSetYet")}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {/* Date Proposal for Customer */}
                {userId === gigQuery.data?.gig?.customer_id &&
                gigQuery.data?.gig?.status === "pending_helper" &&
                !gigQuery.data?.gig?.scheduled_at && (
                  <div className="flex flex-wrap gap-2">
                    <Input
                      type="datetime-local"
                      aria-label={t("app.chat.arrangeAnAppointment")}
                      value={dateProposal}
                      onChange={(e) => setDateProposal(e.target.value)}
                      className="w-52"
                    />
                    <Button
                      size="sm"
                      disabled={!dateProposal || proposeDateMutation.isPending}
                      onClick={() =>
                        proposeDateMutation.mutate({
                          gigId: conversation.gigId!,
                          scheduledAt: berlinInputToIso(dateProposal) ?? dateProposal,
                        })
                      }
                    >
                      {t("app.common.send")}
                    </Button>
                  </div>
                )}
                {/* Date Confirmation for Helper */}
                {userId === gigQuery.data?.gig?.assigned_helper_id &&
                gigQuery.data?.gig?.status === "pending_helper" &&
                gigQuery.data?.gig?.scheduled_at && (
                  <div className="flex flex-wrap gap-2">
                    <ContractNotice partner="customer" />
                    <Button
                      size="sm"
                      disabled={respondMutation.isPending}
                      onClick={() =>
                        respondMutation.mutate({
                          gigId: conversation.gigId!,
                          accept: true,
                          expectedScheduledAt: gigQuery.data?.gig?.scheduled_at,
                          customerId: gigQuery.data?.gig?.customer_id ?? "",
                        })
                      }
                    >
                      {t("app.common.confirm")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive"
                      disabled={respondMutation.isPending}
                      onClick={() =>
                        respondMutation.mutate({
                          gigId: conversation.gigId!,
                          accept: false,
                          customerId: gigQuery.data?.gig?.customer_id ?? "",
                        })
                      }
                    >
                      {t("app.common.decline")}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}
        </header>
        <div role="log" aria-label={t("app.common.messages")} aria-busy={isLoading} className="flex-1 space-y-3 overflow-y-auto p-4">
          {hasOlder && !isLoading && (
            <div className="text-center">
              <Button type="button" variant="outline" size="sm" disabled={loadingOlder} onClick={() => void loadOlder()}>
                {t("app.chat.olderMessages")}
              </Button>
            </div>
          )}
          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("app.chat.loadingMessages")}
            </p>
          ) : loadFailed ? (
            <div role="alert" className="space-y-3 py-8 text-center text-sm">
              <p className="text-muted-foreground">{t("app.chat.messagesCouldntBeLoaded")}</p>
              <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
                {t("app.common.tryAgain")}
              </Button>
            </div>
          ) : messages.length ? (
            messages.map((message) => {
              const fromOtherUser =
                message.senderId === conversation.otherUser.id;
              return (
                <div
                  key={message.id}
                  className={`flex ${fromOtherUser ? "justify-start" : "justify-end"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${fromOtherUser ? "rounded-bl-md bg-secondary" : "rounded-br-md bg-primary text-primary-foreground"}`}
                  >
                    <span className="sr-only">
                      {fromOtherUser ? conversation.otherUser.displayName : t("app.simpleChat.you")}:
                    </span>
                    <p className="whitespace-pre-wrap break-words">
                      {message.body}
                    </p>
                    <p
                      className={`mt-1 text-right text-xs ${fromOtherUser ? "text-muted-foreground" : "text-primary-foreground/90"}`}
                    >
                      {new Date(message.createdAt).toLocaleTimeString(intl, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t("app.chat.noMessagesYetWriteThe")}
            </p>
          )}
          <div ref={messagesEndRef} />
        </div>
        {contact.locked ? (
          <div role="status" className="space-y-1 border-t border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
            <p className="font-medium text-destructive">{contact.locked}</p>
            <p>
              {t("app.chat.lockedReview")}{" "}
              <Link to="/nutzungsbedingungen" hash="widerspruch" className="font-medium underline underline-offset-4">
                {t("app.chat.lockedAppeal")}
              </Link>
            </p>
          </div>
        ) : (
          <>
            {contact.warning ? (
              <p role="status" className="border-t border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive">
                {contact.warning}
              </p>
            ) : containsPrivateContact(input) ? (
              <p className="border-t border-destructive/40 bg-destructive/10 px-4 py-2 text-xs text-destructive">
                {tm(CONTACT_WARNING)}
              </p>
            ) : (
              <p className="border-t border-border bg-muted/20 px-4 py-1.5 text-xs text-muted-foreground">
                {t("app.chat.dontSharePrivateContactDetails")}
              </p>
            )}
            <form
              className="flex items-end gap-3 border-t border-border bg-muted/30 p-3"
              onSubmit={handleSubmit}
            >
              <Textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                aria-label={t("app.chat.writeAMessage")}
                placeholder={t("app.chat.writeAMessage")}
                className="min-h-11 max-h-32 resize-none"
                disabled={isSending}
                maxLength={4000}
              />
              <Button
                type="submit"
                size="icon"
                className="size-11 shrink-0"
                disabled={isSending || !input.trim()}
                aria-label={t("app.chat.sendMessage")}
              >
                <Send />
              </Button>
            </form>
          </>
        )}
      </section>
    </DashboardShell>
  );
}
