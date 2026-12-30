import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { containsPrivateContact } from "@/lib/contact-detection";
import { FEEDBACK_MOODS, MAX_COMMENT, MIN_JOBS } from "@/lib/feedback";
import { containsStreetAddress } from "@/lib/gig-location";
import { parseInput } from "@/lib/validation";

const feedbackSchema = z.object({
  mood: z.enum(FEEDBACK_MOODS),
  comment: z
    .string()
    .trim()
    .max(MAX_COMMENT)
    .refine(
      (v) => !containsPrivateContact(v) && !containsStreetAddress(v),
      "Bitte keine Telefonnummern, E-Mail-Adressen, Links oder Adressen in die Rückmeldung schreiben.",
    )
    .optional(),
});

/** Hat die Person schon genug Aufträge hinter sich, und kann die Antwort überhaupt gespeichert werden? */
export const getFeedbackReadiness = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } =
      await import("@/integrations/supabase/client.server");
    // Fehlt die Tabelle noch (Migration 20261230120000 nicht eingespielt), fragen wir nicht.
    const { error: missing } = await supabaseAdmin
      .from("app_feedback")
      .select("id")
      .limit(1);
    if (missing) return { ready: false };
    const done = (column: "customer_id" | "assigned_helper_id") =>
      supabaseAdmin
        .from("gigs")
        .select("id")
        .eq("status", "completed")
        .eq(column, context.userId)
        .limit(MIN_JOBS);
    const [asCustomer, asHelper] = await Promise.all([
      done("customer_id"),
      done("assigned_helper_id"),
    ]);
    return {
      ready:
        (asCustomer.data?.length ?? 0) + (asHelper.data?.length ?? 0) >=
        MIN_JOBS,
    };
  });

/** Speichert die Antwort ohne Bezug zur Person. Nur ob sie Helfer oder Auftraggeber ist, bleibt dabei. */
export const sendAppFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(feedbackSchema, data))
  .handler(async ({ context, data }) => {
    const { enforceUserRateLimit } =
      await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(context.userId, "app_feedback", 3, 86_400);
    const { supabaseAdmin } =
      await import("@/integrations/supabase/client.server");
    const { data: roles, error: rolesError } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (rolesError) throw rolesError;
    const { error } = await supabaseAdmin.from("app_feedback").insert({
      mood: data.mood,
      comment: data.comment || null,
      side: (roles ?? []).some((r) => r.role.startsWith("helper_"))
        ? "helper"
        : "customer",
    });
    if (error) throw error;
    return { ok: true as const };
  });
