// Server-only: abgelaufene Auktionen beenden und beide Seiten benachrichtigen.
// Läuft, wenn jemand die Auktion öffnet, und zusätzlich im Hintergrund bei jedem beliebigen Seitenaufruf (siehe src/server.ts).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { rpcError } from "@/lib/rpc-errors";
import { emailTemplate, escapeHtml } from "@/lib/server/email.server";
import { notifyUserByEmail } from "@/lib/server/notifications.server";

const euros = (cents: number) => (cents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });

async function tell(userId: string, category: "bid_updates" | "gig_updates", heading: string, body: string, path: string) {
  await notifyUserByEmail({
    userId,
    category,
    subject: heading,
    html: emailTemplate({ heading, bodyLines: [escapeHtml(body)], ctaLabel: "Ansehen", ctaPath: path }),
    inApp: { title: heading, body, link: path },
  });
}

/** Beendet eine abgelaufene Auktion. Nur der Aufruf, der sie wirklich beendet, benachrichtigt (alle späteren liefern ended = false). */
export async function closeAuction(listingId: string) {
  const { data, error } = await supabaseAdmin.rpc("end_auction_listing", { p_listing_id: listingId });
  if (error) throw rpcError(error);
  const result = Array.isArray(data) ? data[0] : data;

  if (result?.ended) {
    const { data: listing, error: listingError } = await supabaseAdmin
      .from("service_listings")
      .select("title, helper_id")
      .eq("id", listingId)
      .maybeSingle();
    if (listingError) console.error("[Auktion] Beendet, aber nicht benachrichtigt:", { listing_id: listingId }, listingError);
    if (listing && result.winner_id && result.winning_bid_cents) {
      await tell(
        result.winner_id,
        "bid_updates",
        "Du hast die Auktion gewonnen",
        `Dein Gebot von ${euros(result.winning_bid_cents)} für „${listing.title}“ war das höchste. Schlage jetzt einen Termin vor.`,
        "/my-gigs",
      );
      await tell(
        listing.helper_id,
        "gig_updates",
        "Deine Auktion ist beendet",
        `„${listing.title}“ ging für ${euros(result.winning_bid_cents)} weg. Bitte bestätige den Auftrag.`,
        "/gigs",
      );
    } else if (listing) {
      await tell(
        listing.helper_id,
        "gig_updates",
        "Deine Auktion ist beendet",
        result.reserve_not_met
          ? `Für „${listing.title}“ wurde dein Mindestpreis nicht erreicht. Du kannst das Angebot neu einstellen.`
          : `Für „${listing.title}“ gab es kein gültiges Gebot. Du kannst das Angebot neu einstellen.`,
        "/sell",
      );
    }
    if (result.gig_id) {
      const { requestJobApprovalIfNeeded } = await import("@/lib/server/verification.server");
      await requestJobApprovalIfNeeded(result.gig_id);
    }
  }
  return {
    ended: !!result?.ended,
    winnerId: result?.winner_id ?? null,
    winningBidCents: result?.winning_bid_cents ?? null,
    reserveNotMet: !!result?.reserve_not_met,
    gigId: result?.gig_id ?? null,
  };
}

/** Alle fälligen Auktionen beenden, höchstens einmal pro Minute über alle Serverinstanzen hinweg. Wirft nie. */
export async function endDueAuctions(): Promise<void> {
  try {
    const { data: due, error } = await supabaseAdmin.rpc("check_rate_limit", { _bucket: "auctions:end", _max: 1, _window_seconds: 60 });
    if (error || due !== true) return;
    const { data: listings, error: listError } = await supabaseAdmin
      .from("service_listings")
      .select("id")
      .eq("listing_type", "auction")
      .eq("status", "active")
      .lte("auction_end_time", new Date().toISOString())
      .limit(20);
    if (listError) throw listError;
    for (const l of listings ?? []) {
      try {
        await closeAuction(l.id);
      } catch (e) {
        console.error("[Auktion] Nicht beendet:", { listing_id: l.id }, e);
      }
    }
    const { error: purgeError } = await supabaseAdmin.rpc("purge_auction_addresses");
    if (purgeError) throw purgeError;
  } catch (e) {
    console.error("[Auktion]", e);
  }
}
