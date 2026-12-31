// Server-only: Bevor ein Konto gelöscht wird, seine laufenden Aufträge ordentlich beenden.
// Sonst bliebe ein Auftrag „zugesagt“, obwohl es den Helfer nicht mehr gibt, oder er verschwände ohne Nachricht an den Helfer.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { emailTemplate, escapeHtml } from "@/lib/server/email.server";
import { notifyUserByEmail } from "@/lib/server/notifications.server";
import {
  isYouthUser,
  notifyCustomerGuardianRefused,
  notifyGuardiansAboutRefusal,
  releaseGigAfterRefusal,
  UNAVAILABLE_REASON,
} from "@/lib/server/refusal.server";

const RUNNING = ["pending_helper", "assigned", "in_progress"] as const;

/**
 * Löst alle Aufträge, in denen das Konto der Helfer ist, und benachrichtigt die Kunden. Wirft bei einem Datenbankfehler, dann darf das
 * Konto nicht gelöscht werden; erneut versuchen ist gefahrlos.
 * Gibt eine Funktion zurück, die NACH dem Löschen aufzurufen ist: Sie sagt den Helfern des Kontos ab. Dessen eigene Aufträge löscht die
 * Datenbank mit dem Konto, vorher wäre die Nachricht womöglich falsch.
 */
export async function settleGigsBeforeDeletion(userId: string): Promise<() => Promise<void>> {
  const [asHelper, asCustomer] = await Promise.all([
    supabaseAdmin.from("gigs").select("id, title, status, customer_id, scheduled_at").eq("assigned_helper_id", userId).in("status", [...RUNNING]),
    supabaseAdmin.from("gigs").select("id, title, assigned_helper_id").eq("customer_id", userId).in("status", [...RUNNING]),
  ]);
  if (asHelper.error) throw asHelper.error;
  if (asCustomer.error) throw asCustomer.error;

  for (const gig of asHelper.data ?? []) {
    // Ein begonnener Auftrag oder ein verstrichener Termin lässt sich nicht neu ausschreiben.
    const over = gig.status === "in_progress" || (!!gig.scheduled_at && new Date(gig.scheduled_at) <= new Date());
    const outcome = over ? await cancelForMissingHelper(gig.id, userId) : await releaseGigAfterRefusal(gig.id, userId, UNAVAILABLE_REASON);
    if (outcome !== "none") {
      await notifyCustomerGuardianRefused({ customerId: gig.customer_id, title: gig.title, outcome, neutral: true });
    }
  }

  return async () => {
    for (const gig of asCustomer.data ?? []) {
      if (!gig.assigned_helper_id) continue;
      try {
        await notifyHelperCustomerGone(gig.assigned_helper_id, gig.title);
      } catch (e) {
        // Das Konto ist schon gelöscht. Eine Mail, die nicht rausgeht, darf die übrigen nicht aufhalten.
        console.error("[Kontolöschung] Helfer nicht benachrichtigt:", { gig_id: gig.id }, e);
      }
    }
  };
}

async function cancelForMissingHelper(gigId: string, helperId: string): Promise<"cancelled" | "none"> {
  const { data, error } = await supabaseAdmin
    .from("gigs")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancellation_reason: UNAVAILABLE_REASON })
    .eq("id", gigId)
    .eq("assigned_helper_id", helperId)
    .in("status", [...RUNNING])
    .select("id");
  if (error) throw error;
  return data?.length ? "cancelled" : "none";
}

async function notifyHelperCustomerGone(helperId: string, title: string) {
  await notifyUserByEmail({
    userId: helperId,
    category: "gig_updates",
    subject: `Auftrag abgesagt: ${title}`,
    html: emailTemplate({
      heading: "Der Auftrag findet nicht statt",
      bodyLines: [`„${escapeHtml(title)}“ findet nicht statt. Der Auftraggeber ist nicht mehr bei GreenMatch. Bitte geh nicht zum Termin.`],
      ctaLabel: "Weitere Aufträge finden",
      ctaPath: "/marketplace",
    }),
    inApp: {
      title: "Der Auftrag findet nicht statt",
      body: `„${title}“: Der Auftraggeber ist nicht mehr bei GreenMatch.`,
      link: "/marketplace",
    },
  });
  if (await isYouthUser(helperId)) {
    await notifyGuardiansAboutRefusal({ childId: helperId, title, by: "customer", kind: "cancel" });
  }
}
