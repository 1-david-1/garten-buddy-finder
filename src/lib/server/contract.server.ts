// Server-only: Auftragsbestätigung an beide Seiten, sobald ein Auftrag zustande gekommen ist.
//
// Sie nennt beide Vertragspartner beim Namen und stellt klar, dass GreenMatch nur vermittelt. Dass der Helfer den Hinweis
// bei der Zusage gesehen hat, wird mit Fassung und Zeitpunkt gespeichert (für Auftraggeber passiert das schon beim
// Veröffentlichen bzw. über die Nutzungsbedingungen).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { CONTRACT_NOTICE_VERSION } from "@/lib/consent-texts";
import { emailTemplate, escapeHtml } from "@/lib/server/email.server";
import { notifyUserByEmail } from "@/lib/server/notifications.server";

/**
 * Wirft nie: Eine fehlgeschlagene Mail darf die Zusage nicht rückgängig machen.
 * `newAcceptance`: Der Auftrag war gerade noch eine Anfrage. Hat derselbe Helfer früher schon einmal zugesagt (und wurde danach
 * z. B. neu gebucht), bekommen beide trotzdem eine neue Bestätigung.
 */
export async function confirmContract(gigId: string, newAcceptance = false): Promise<void> {
  try {
    const { data: gig } = await supabaseAdmin
      .from("gigs")
      .select(
        "id, title, customer_id, assigned_helper_id, scheduled_at, budget_cents, status",
      )
      .eq("id", gigId)
      .maybeSingle();
    if (!gig?.assigned_helper_id || gig.status !== "assigned") return;

    // Schon bestätigt (doppelter Klick)? Dann keine zweite Mail.
    const { error } = await supabaseAdmin
      .from("gig_safety_confirmations")
      .insert({
        gig_id: gig.id,
        user_id: gig.assigned_helper_id,
        text_version: CONTRACT_NOTICE_VERSION,
      });
    if (error?.code === "23505") {
      if (!newAcceptance) return;
      // Nur die erste von zwei gleichzeitigen Zusagen trifft noch den alten Zeitpunkt.
      const { data: renewed, error: renewError } = await supabaseAdmin
        .from("gig_safety_confirmations")
        .update({ text_version: CONTRACT_NOTICE_VERSION, confirmed_at: new Date().toISOString() })
        .eq("gig_id", gig.id)
        .eq("user_id", gig.assigned_helper_id)
        .lt("confirmed_at", new Date(Date.now() - 60_000).toISOString())
        .select("gig_id");
      if (renewError) console.error("[contract] Nachweis nicht erneuert:", renewError.message);
      else if (!renewed?.length) return;
    } else if (error)
      console.error("[contract] Nachweis nicht gespeichert:", error.message);

    const { data: people } = await supabaseAdmin
      .from("profiles")
      .select("id, display_name")
      .in("id", [gig.customer_id, gig.assigned_helper_id]);
    const name = (id: string) =>
      escapeHtml(people?.find((p) => p.id === id)?.display_name?.trim() || "—");
    const when = gig.scheduled_at
      ? new Date(gig.scheduled_at).toLocaleString("de-DE", {
          timeZone: "Europe/Berlin",
          dateStyle: "full",
          timeStyle: "short",
        })
      : "noch offen";
    const price = (gig.budget_cents / 100).toLocaleString("de-DE", {
      style: "currency",
      currency: "EUR",
    });

    await Promise.all(
      [gig.customer_id, gig.assigned_helper_id].map((userId) =>
        notifyUserByEmail({
          userId,
          category: "gig_updates",
          subject: `Auftragsbestätigung: ${gig.title}`,
          html: emailTemplate({
            heading: "Euer Auftrag steht",
            bodyLines: [
              `<strong>${escapeHtml(gig.title)}</strong><br/>Termin: ${when}<br/>Vereinbarter Preis: ${price}`,
              `<strong>Vertragspartner:</strong> ${name(gig.customer_id)} (Auftraggeber) und ${name(gig.assigned_helper_id as string)} (Helfer).`,
              "<strong>GreenMatch ist nicht Vertragspartner.</strong> Wir haben nur den Kontakt vermittelt. Für die Arbeit, die Sicherheit vor Ort, die Geräte und die Bezahlung seid ihr beide verantwortlich.",
              "Klärt vor Beginn, welche Haftpflicht greift und ob die Hilfe als Minijob angemeldet werden muss.",
            ],
            ctaLabel: "Arbeit, Versicherung, Schaden",
            ctaPath: "/arbeit-und-versicherung",
          }),
        }),
      ),
    );
  } catch (e) {
    console.error("[contract]", e);
  }
}
