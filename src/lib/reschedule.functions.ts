// Termin verschieben: Vorschlagen, annehmen, ablehnen, zurückziehen - für Auftraggeber und Helfer gleich.
// Die Regeln stehen in der Datenbank (Migration 20261225173604_reschedule_proposals.sql).
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { rpcError } from "@/lib/rpc-errors";
import {
  parseInput,
  proposalIdSchema,
  proposeDateSchema,
  respondRescheduleSchema,
} from "@/lib/validation";

export interface RescheduleProposal {
  id: string;
  gigId: string;
  newScheduledAt: string;
  /** true: selbst vorgeschlagen, die andere Seite ist dran */
  mine: boolean;
}

/** Offene Vorschläge, an denen ich beteiligt bin. */
export const getMyRescheduleProposals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{ available: boolean; proposals: RescheduleProposal[] }> => {
      const { supabase, userId } = context;
      const { data, error } = await supabase
        .from("gig_reschedule_proposals")
        .select("id, gig_id, proposed_by, new_scheduled_at")
        .eq("status", "pending")
        .or(`proposed_by.eq.${userId},recipient_id.eq.${userId}`);
      // Solange die Migration noch nicht eingespielt ist, bleibt das Verschieben einfach ausgeblendet.
      if (error?.code === "PGRST205" || error?.code === "42P01") {
        return { available: false, proposals: [] };
      }
      if (error) throw error;
      return {
        available: true,
        proposals: (data ?? []).map((p) => ({
          id: p.id,
          gigId: p.gig_id,
          newScheduledAt: p.new_scheduled_at,
          mine: p.proposed_by === userId,
        })),
      };
    },
  );

/** Sagt der anderen Seite Bescheid. Eine fehlgeschlagene Mail macht die gespeicherte Änderung nicht ungültig. */
async function tell(
  userId: string,
  gigId: string,
  heading: string,
  line: (title: string) => string,
) {
  try {
    const { supabaseAdmin } =
      await import("@/integrations/supabase/client.server");
    const { data: gig } = await supabaseAdmin
      .from("gigs")
      .select("title, customer_id")
      .eq("id", gigId)
      .maybeSingle();
    if (!gig) return;
    const path = gig.customer_id === userId ? "/my-gigs" : "/gigs";
    const { notifyUserByEmail } =
      await import("@/lib/server/notifications.server");
    const { emailTemplate, escapeHtml } =
      await import("@/lib/server/email.server");
    await notifyUserByEmail({
      userId,
      category: "gig_updates",
      subject: `${heading}: ${gig.title}`,
      html: emailTemplate({
        heading,
        bodyLines: [line(escapeHtml(gig.title))],
        ctaLabel: "Auftrag ansehen",
        ctaPath: path,
      }),
      inApp: { title: heading, body: `„${gig.title}“`, link: path },
    });
  } catch (e) {
    console.error("[reschedule] Benachrichtigung fehlgeschlagen", e);
  }
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("de-DE", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Europe/Berlin",
  });

export const proposeReschedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(proposeDateSchema, data))
  .handler(async ({ context, data }) => {
    const { enforceUserRateLimit, releaseUserRateLimit } =
      await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "reschedule_try", 60, 3600);
    await enforceUserRateLimit(context.userId, "reschedule", 10, 3600);
    const { data: row, error } = await context.supabase.rpc(
      "propose_reschedule",
      { p_gig_id: data.gigId, p_scheduled_at: data.scheduledAt },
    );
    if (error || !row) {
      // Zum Beispiel ein belegter Termin: Es ging kein Vorschlag raus, also zählt er auch nicht.
      await releaseUserRateLimit(context.userId, "reschedule");
      throw rpcError(error);
    }
    await tell(
      row.recipient_id,
      row.gig_id,
      "Neuer Termin vorgeschlagen",
      (title) =>
        `Für „${title}“ wurde ${when(row.new_scheduled_at)} vorgeschlagen. Du kannst annehmen oder ablehnen. Bis dahin gilt der bisherige Termin.`,
    );
    return { proposalId: row.id };
  });

export const respondReschedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(respondRescheduleSchema, data))
  .handler(async ({ context, data }) => {
    const { data: row, error } = await context.supabase.rpc(
      "respond_reschedule",
      { p_proposal_id: data.proposalId, p_accept: data.accept },
    );
    if (error || !row) throw rpcError(error);

    let gigStatus: string | null = null;
    let guardian: { message: string } | null = null;
    if (data.accept) {
      const { data: gig } = await context.supabase
        .from("gigs")
        .select("status")
        .eq("id", row.gig_id)
        .maybeSingle();
      gigStatus = gig?.status ?? null;
      // War es eine Anfrage, steht der Auftrag jetzt: Auftragsbestätigung an beide (nur beim ersten Mal).
      const { confirmContract } =
        await import("@/lib/server/contract.server");
      await confirmContract(row.gig_id);
      // Jugendliche: Die Eltern werden für den neuen Termin erneut gefragt.
      const { requestJobApprovalIfNeeded } =
        await import("@/lib/server/verification.server");
      guardian = await requestJobApprovalIfNeeded(row.gig_id);
    }
    await tell(
      row.proposed_by,
      row.gig_id,
      data.accept ? "Neuer Termin angenommen" : "Neuer Termin abgelehnt",
      (title) =>
        data.accept
          ? `„${title}“ findet jetzt am ${when(row.new_scheduled_at)} statt.`
          : `Dein Vorschlag für „${title}“ wurde abgelehnt. Es bleibt beim bisherigen Termin.`,
    );
    return { accepted: data.accept, gigStatus, guardian };
  });

export const withdrawReschedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(proposalIdSchema, data))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("withdraw_reschedule", {
      p_proposal_id: data.proposalId,
    });
    if (error) throw rpcError(error);
    return { ok: true };
  });
