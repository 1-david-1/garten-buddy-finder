import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { WALK_STARTS, walkKind, type WalkMessages } from "@/lib/job-reminders";

/**
 * Was die Auftraggeber dem Helfer nach dem Rundgang geschickt haben, je Auftrag. Gelesen werden nur Nachrichten, die der Helfer auch
 * im Chat sieht, und davon nur die zum Rundgang.
 */
export const getWalkMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Record<string, WalkMessages>> => {
    const { supabase, userId } = context;
    const gigsWith = (status: ("assigned" | "in_progress" | "completed")[], limit: number) =>
      supabase
        .from("gigs")
        .select("id, customer_id")
        .eq("assigned_helper_id", userId)
        .in("status", status)
        .order("updated_at", { ascending: false })
        .limit(limit);
    // Erledigte Aufträge gehören dazu: Bis zur Zahlung kann der Auftraggeber noch offene Punkte schicken. Getrennt gefragt, damit
    // sie keinen anstehenden Auftrag verdrängen.
    const [active, finished] = await Promise.all([
      gigsWith(["assigned", "in_progress"], 100),
      gigsWith(["completed"], 30),
    ]);
    if (active.error) throw active.error;
    if (finished.error) throw finished.error;
    const gigs = [...active.data, ...finished.data];
    const walks: Record<string, WalkMessages> = Object.fromEntries(
      gigs.map((g) => [g.id, { brief: null, open: null }]),
    );
    if (!gigs.length) return walks;

    const { data: conversations, error: conversationsError } = await supabase
      .from("conversations")
      .select("id, gig_id")
      .in("gig_id", gigs.map((g) => g.id))
      .or(`participant_a.eq.${userId},participant_b.eq.${userId}`);
    if (conversationsError) throw conversationsError;
    if (!conversations?.length) return walks;

    const { data: messages, error: messagesError } = await supabase
      .from("messages")
      .select("id, conversation_id, sender_id, body")
      .in("conversation_id", conversations.map((c) => c.id))
      .neq("sender_id", userId)
      .or(WALK_STARTS.map(({ start }) => `body.like."${start}%"`).join())
      .order("created_at", { ascending: false })
      .limit(500);
    if (messagesError) throw messagesError;

    const customerOf = new Map(gigs.map((g) => [g.id, g.customer_id]));
    const gigOf = new Map(conversations.map((c) => [c.id, c.gig_id]));
    // Die neueste zuerst: Je Auftrag und Art zählt nur sie.
    for (const m of messages ?? []) {
      const gigId = gigOf.get(m.conversation_id);
      const kind = walkKind(m.body);
      if (!gigId || !kind || customerOf.get(gigId) !== m.sender_id) continue;
      walks[gigId][kind] ??= { id: m.id, body: m.body };
    }
    return walks;
  });
