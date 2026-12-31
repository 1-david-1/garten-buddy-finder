import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { inChunks } from "@/lib/chunks";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ADDRESS_IN_TEXT_MESSAGE, containsStreetAddress } from "@/lib/gig-location";

export const MESSAGE_MAX_LENGTH = 4000;

export interface ConversationSummary {
  id: string;
  lastMessageAt: string;
  otherUser: { id: string; displayName: string };
  lastMessage: { body: string; senderId: string; createdAt: string } | null;
  unreadCount: number;
  contextLabel: string | null;
}

export interface MessageItem {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
}

const conversationIdSchema = z.object({ conversationId: z.string().uuid() });
/** So viele Nachrichten auf einmal, ältere auf Knopfdruck. */
export const MESSAGE_PAGE = 200;
const messagesSchema = conversationIdSchema.extend({ before: z.string().datetime({ offset: true }).optional() });
const sendMessageSchema = conversationIdSchema.extend({
  body: z
    .string()
    .trim()
    .min(1, "Nachricht darf nicht leer sein.")
    .max(MESSAGE_MAX_LENGTH),
});

function otherParticipant(
  conversation: { participant_a: string; participant_b: string },
  userId: string,
) {
  return conversation.participant_a === userId
    ? conversation.participant_b
    : conversation.participant_a;
}

function assertParticipant(
  conversation: { participant_a: string; participant_b: string },
  userId: string,
) {
  if (
    conversation.participant_a !== userId &&
    conversation.participant_b !== userId
  ) {
    throw new Error("Kein Zugriff auf diese Konversation.");
  }
}

async function getContextLabel(
  supabase: SupabaseClient,
  gigId: string | null,
  listingId: string | null,
) {
  if (gigId) {
    const { data } = await supabase
      .from("gigs")
      .select("title")
      .eq("id", gigId)
      .maybeSingle();
    if (data?.title) return `Auftrag: ${data.title}`;
  }
  if (listingId) {
    const { data } = await supabase
      .from("service_listings")
      .select("title")
      .eq("id", listingId)
      .maybeSingle();
    if (data?.title) return `Angebot: ${data.title}`;
  }
  return null;
}

export const getMyConversations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: conversations, error } = await supabase
      .from("conversations")
      .select(
        "id, participant_a, participant_b, gig_id, listing_id, last_message_at",
      )
      .or(`participant_a.eq.${userId},participant_b.eq.${userId}`)
      .order("last_message_at", { ascending: false });
    if (error) throw error;
    if (!conversations?.length)
      return { conversations: [] as ConversationSummary[] };

    const titles = async (table: "gigs" | "service_listings", ids: (string | null)[]) => {
      const rows = await inChunks(ids.filter((id): id is string => !!id), async (part) => {
        const { data, error: titleError } = await supabase.from(table).select("id, title").in("id", part);
        if (titleError) throw titleError;
        return data ?? [];
      });
      return new Map(rows.map((r) => [r.id, r.title]));
    };
    const [names, overview, gigTitles, listingTitles] = await Promise.all([
      inChunks(conversations.map((c) => otherParticipant(c, userId)), async (part) => {
        const { data, error: profilesError } = await supabase.from("profiles").select("id, display_name").in("id", part);
        if (profilesError) throw profilesError;
        return data ?? [];
      }).then((rows) => new Map(rows.map((p) => [p.id, p.display_name]))),
      // Letzte Nachricht und ungelesene je Chat zählt die Datenbank, statt alle Nachrichten hierher zu laden.
      supabase.rpc("my_chat_overview").then(({ data, error: overviewError }) => {
        if (overviewError) throw overviewError;
        return new Map((data ?? []).map((row) => [row.conversation_id, row]));
      }),
      titles("gigs", conversations.map((c) => c.gig_id)),
      titles("service_listings", conversations.map((c) => c.listing_id)),
    ]);

    return {
      conversations: conversations.map((conversation): ConversationSummary => {
        const latest = overview.get(conversation.id);
        const gigTitle = gigTitles.get(conversation.gig_id ?? "");
        const listingTitle = listingTitles.get(conversation.listing_id ?? "");
        const otherUserId = otherParticipant(conversation, userId);
        return {
          id: conversation.id,
          lastMessageAt: conversation.last_message_at,
          otherUser: { id: otherUserId, displayName: names.get(otherUserId) || "Unbekannt" },
          lastMessage: latest ? { body: latest.body, senderId: latest.sender_id, createdAt: latest.created_at } : null,
          unreadCount: latest?.unread ?? 0,
          contextLabel: gigTitle ? `Auftrag: ${gigTitle}` : listingTitle ? `Angebot: ${listingTitle}` : null,
        };
      }),
    };
  });

export const getConversationDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => conversationIdSchema.parse(data))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { data: conversation, error } = await supabase
      .from("conversations")
      .select("id, participant_a, participant_b, gig_id, listing_id")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (error) throw error;
    if (!conversation) throw new Error("Konversation nicht gefunden.");
    assertParticipant(conversation, userId);
    const otherUserId = otherParticipant(conversation, userId);
    const [{ data: profile, error: profileError }, contextLabel] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("display_name")
          .eq("id", otherUserId)
          .maybeSingle(),
        getContextLabel(supabase, conversation.gig_id, conversation.listing_id),
      ]);
    if (profileError) throw profileError;
    return {
      conversation: {
        id: conversation.id,
        gigId: conversation.gig_id,
        otherUser: {
          id: otherUserId,
          displayName: profile?.display_name || "Unbekannt",
        },
        contextLabel,
      },
    };
  });

export const getConversationMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => messagesSchema.parse(data))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { data: conversation, error: conversationError } = await supabase
      .from("conversations")
      .select("participant_a, participant_b")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) throw new Error("Konversation nicht gefunden.");
    assertParticipant(conversation, userId);
    // Die neuesten zuerst holen: Die Datenbank liefert höchstens 1000 Zeilen, von vorn gelesen fehlten sonst die neuen.
    let query = supabase
      .from("messages")
      .select("id, sender_id, body, created_at")
      .eq("conversation_id", data.conversationId);
    if (data.before) query = query.lt("created_at", data.before);
    const { data: messages, error } = await query.order("created_at", { ascending: false }).limit(MESSAGE_PAGE);
    if (error) throw error;
    return {
      hasOlder: (messages ?? []).length === MESSAGE_PAGE,
      messages: (messages ?? []).reverse().map((message): MessageItem => ({
        id: message.id,
        senderId: message.sender_id,
        body: message.body,
        createdAt: message.created_at,
      })),
    };
  });

/** Sperre wegen Kontaktdaten: in diesem Chat ("chat") oder in allen Chats mit Jugendlichen ("youth") */
export interface ChatContactState {
  locked: "chat" | "youth" | null;
  /** So viele Nachrichten mit Kontaktdaten gehen noch bis zur Sperre, nur kurz vorher gesetzt */
  left: number | null;
}

export const getChatContactState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => conversationIdSchema.parse(data))
  .handler(async ({ context, data }): Promise<ChatContactState> => {
    const { data: state, error } = await context.supabase.rpc("my_chat_contact_state", {
      p_conversation_id: data.conversationId,
    });
    if (error) throw error;
    const { locked, left } = state as unknown as ChatContactState;
    return { locked, left };
  });

export const sendMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => sendMessageSchema.parse(data))
  .handler(async ({ context, data }) => {
    const { enforceUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "send_message", 30, 60, "Du sendest sehr schnell. Bitte warte einen Moment.");
    const { supabase, userId } = context;
    const { data: conversation, error: conversationError } = await supabase
      .from("conversations")
      .select("participant_a, participant_b, gig_id, listing_id")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) throw new Error("Konversation nicht gefunden.");
    assertParticipant(conversation, userId);

    // Adressschutz: Eine genaue Adresse darf im Chat erst genannt werden, wenn zwischen genau diesen beiden ein Auftrag
    // zugesagt ist. Der Chat selbst muss nicht zu diesem Auftrag gehören (z. B. weil er auf der Angebotsseite begann).
    if (containsStreetAddress(data.body)) {
      const parties = [conversation.participant_a, conversation.participant_b];
      const { data: shared, error: sharedError } = await supabase
        .from("gigs")
        .select("id")
        .in("customer_id", parties)
        .in("assigned_helper_id", parties)
        .in("status", ["assigned", "in_progress", "completed"])
        .limit(1);
      if (sharedError) throw sharedError;
      if (!shared?.length) throw new Error(ADDRESS_IN_TEXT_MESSAGE);
    }

    // Bewusst ohne .single(): Verwirft die Datenbank die Nachricht (private Kontaktdaten in Chats mit Jugendlichen), kommt keine Zeile
    // zurück. Mit .single() würde PostgREST daraus einen Fehler machen und auch den gezählten Versuch, die Sperre und die Meldung zurückrollen.
    const { data: inserted, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: data.conversationId,
        sender_id: userId,
        body: data.body,
      })
      .select("id, sender_id, body, created_at");
    if (error) throw error;
    const message = inserted?.[0];
    if (!message) {
      throw new Error(
        "Private Kontaktdaten (Telefonnummer, E-Mail, Messenger, Links) dürfen in Chats mit Jugendlichen nicht ausgetauscht werden. Bitte nutze die Plattform für die Kommunikation.",
      );
    }

    const recipientId = otherParticipant(conversation, userId);
    const [{ data: sender }, contextLabel] = await Promise.all([
      supabase
        .from("profiles")
        .select("display_name")
        .eq("id", userId)
        .maybeSingle(),
      getContextLabel(supabase, conversation.gig_id, conversation.listing_id),
    ]);
    const { notifyUserByEmail } =
      await import("@/lib/server/notifications.server");
    const { emailTemplate, escapeHtml } = await import("@/lib/server/email.server");
    // E-Mail-Bombing verhindern: höchstens eine Benachrichtigungs-Mail pro Empfänger und Chat
    // alle 5 Minuten (der Eintrag in der Glocke wird trotzdem immer angelegt).
    const { checkRateLimit } = await import("@/lib/server/rate-limit.server");
    const mayEmail = await checkRateLimit({
      action: "msg_email",
      key: `${recipientId}:${data.conversationId}`,
      max: 1,
      windowSeconds: 300,
    });
    await notifyUserByEmail({
      userId: recipientId,
      skipEmail: !mayEmail,
      category: "messages",
      subject: `Neue Nachricht von ${sender?.display_name ?? "einem Nutzer"}`,
      html: emailTemplate({
        heading: "Neue Nachricht erhalten",
        bodyLines: [
          `${escapeHtml(sender?.display_name ?? "Ein Nutzer")} hat dir geschrieben${contextLabel ? ` (${escapeHtml(contextLabel)})` : ""}.`,
          // Nutzertext: IMMER escapen, sonst landet fremdes HTML im Postfach des Empfängers.
          escapeHtml(data.body.length > 120 ? `${data.body.slice(0, 120)}…` : data.body),
        ],
        ctaLabel: "Nachricht lesen",
        ctaPath: `/messages/${data.conversationId}`,
      }),
      inApp: {
        title: `Neue Nachricht von ${sender?.display_name ?? "einem Nutzer"}`,
        body: data.body.length > 100 ? `${data.body.slice(0, 100)}…` : data.body,
        link: `/messages/${data.conversationId}`,
      },
    });
    return {
      message: {
        id: message.id,
        senderId: message.sender_id,
        body: message.body,
        createdAt: message.created_at,
      } satisfies MessageItem,
    };
  });

export const markConversationRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => conversationIdSchema.parse(data))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { data: conversation, error: conversationError } = await supabase
      .from("conversations")
      .select("participant_a, participant_b")
      .eq("id", data.conversationId)
      .maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) throw new Error("Konversation nicht gefunden.");
    assertParticipant(conversation, userId);
    const { error } = await supabase.from("conversation_reads").upsert(
      {
        conversation_id: data.conversationId,
        user_id: userId,
        last_read_at: new Date().toISOString(),
      },
      { onConflict: "conversation_id,user_id" },
    );
    if (error) throw error;
    // Wer den Chat liest, hat auch die Hinweise in der Glocke dazu gesehen.
    const { error: bellError } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("link", `/messages/${data.conversationId}`)
      .is("read_at", null);
    if (bellError) console.error("[chat] Hinweise nicht als gelesen markiert:", bellError.message);
    return { success: true };
  });

const startConversationSchema = z.object({
  otherUserId: z.string().uuid(),
  gigId: z.string().uuid().optional().nullable(),
  listingId: z.string().uuid().optional().nullable(),
});

/**
 * Findet eine bestehende Konversation mit diesem Nutzer (im selben Kontext:
 * gleicher Auftrag/gleiches Angebot, oder beide ohne Kontext) oder legt eine
 * neue an. Ohne diese Funktion gäbe es keinen Weg, ein Gespräch überhaupt zu
 * beginnen — man könnte nur auf bereits existierende Konversationen antworten.
 */
export const startConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => startConversationSchema.parse(data))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;

    if (data.otherUserId === userId) {
      throw new Error("Du kannst nicht mit dir selbst chatten.");
    }

    // Gibt es den Nutzer überhaupt? (Blockierung, Einschränkung und Verifizierung prüfen die
    // Datenbank-Trigger mit verständlichen Meldungen.)
    const { data: otherProfile } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", data.otherUserId)
      .maybeSingle();
    if (!otherProfile) {
      throw new Error("Dieser Nutzer wurde nicht gefunden.");
    }

    const [participantA, participantB] =
      userId < data.otherUserId
        ? [userId, data.otherUserId]
        : [data.otherUserId, userId];
    const gigId = data.gigId ?? null;
    const listingId = data.listingId ?? null;

    let existingQuery = supabase
      .from("conversations")
      .select("id")
      .eq("participant_a", participantA)
      .eq("participant_b", participantB);
    existingQuery = gigId
      ? existingQuery.eq("gig_id", gigId)
      : existingQuery.is("gig_id", null);
    existingQuery = listingId
      ? existingQuery.eq("listing_id", listingId)
      : existingQuery.is("listing_id", null);

    const { data: existing, error: existingError } =
      await existingQuery.maybeSingle();
    if (existingError) throw existingError;
    if (existing) return { conversationId: existing.id };

    // Nur neue Kontakte zählen: Einen vorhandenen Chat darf man beliebig oft öffnen.
    const { enforceUserRateLimit, releaseUserRateLimit } = await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(userId, "start_conversation", 20, 3600);
    const { data: created, error } = await supabase
      .from("conversations")
      .insert({
        participant_a: participantA,
        participant_b: participantB,
        gig_id: gigId,
        listing_id: listingId,
      })
      .select("id")
      .single();
    if (error) {
      await releaseUserRateLimit(userId, "start_conversation");
      throw error;
    }

    return { conversationId: created.id };
  });
