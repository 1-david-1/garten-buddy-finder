/**
 * Fehlercodes der Datenbank-Funktionen in verständliche Meldungen übersetzen.
 * Die Codes stehen in supabase/migrations/20261225000000_security_lockdown.sql; ein Test stellt sicher, dass keiner fehlt.
 */
const RPC_MESSAGES: Record<string, string> = {
  // Angebote, Auktionen, Preisvorschläge
  listing_not_found: "Dieses Angebot gibt es nicht mehr.",
  listing_not_active: "Dieses Angebot ist nicht mehr verfügbar.",
  price_changed: "Der Preis wurde gerade geändert. Bitte lade die Seite neu und prüfe das Angebot noch einmal.",
  listing_has_no_price: "Für dieses Angebot ist kein Preis hinterlegt.",
  cannot_purchase_own_listing: "Du kannst dein eigenes Angebot nicht buchen.",
  cannot_bid_own_listing: "Auf dein eigenes Angebot kannst du nicht bieten.",
  bid_withdrawn: "Du hast dein Gebot in dieser Auktion zurückgezogen und kannst hier nicht mehr bieten.",
  not_an_auction: "Dieses Angebot ist keine Auktion.",
  auction_not_active: "Diese Auktion ist nicht mehr aktiv.",
  auction_ended: "Diese Auktion ist schon beendet.",
  auction_not_ended_yet: "Diese Auktion läuft noch.",
  auctions_cannot_be_booked_directly: "Auktionen können nicht direkt gebucht werden.",
  auctions_require_bid_or_buy_now: "Bei einer Auktion kannst du nur bieten oder den Sofortpreis nehmen.",
  buy_now_below_bid: "Es gibt schon ein Gebot, das mindestens so hoch ist wie der Sofortpreis. Möglich ist nur noch ein höheres Gebot.",
  buy_now_not_available: "Für dieses Angebot gibt es keinen Sofortpreis.",
  amount_missing: "Bitte gib einen Betrag an.",
  amount_too_high: "Dieser Betrag ist zu hoch.",
  offer_not_found: "Dieser Preisvorschlag wurde nicht gefunden.",
  offer_not_pending: "Dieser Preisvorschlag wurde schon beantwortet.",
  offer_already_open: "Du hast für dieses Angebot schon einen offenen Preisvorschlag. Du findest ihn unter „Angebote von Helfern“ bei „Meine Preisvorschläge“.",
  // Buchung
  address_missing: "Bitte gib die Adresse an, an der gearbeitet werden soll.",
  scheduled_too_soon: "Der Termin muss mindestens 2 Stunden in der Zukunft liegen.",
  account_restricted: "Dein Konto ist derzeit eingeschränkt.",
  buyer_not_verified: "Bitte schließe zuerst deine Verifizierung ab (Profil → Verifizierung). Danach kannst du buchen.",
  user_blocked: "Dieser Helfer ist für dich nicht buchbar.",
  helper_not_bookable: "Dieser Helfer ist derzeit nicht buchbar.",
  helper_on_vacation: "Der Helfer ist zu diesem Zeitpunkt im Urlaub.",
  helper_not_available: "Zu diesem Zeitpunkt gibt es schon einen anderen Termin. Bitte wähle eine andere Zeit.",
  youth_cannot_book: "Mit einem Jugend-Konto kannst du keine Aufträge vergeben.",
  guardian_cannot_book_own_child: "Eltern können ihr eigenes Kind nicht über GreenMatch beauftragen.",
  youth_booking_not_possible: "Diese Person unter 18 kannst du derzeit nicht buchen.",
  live_check_required:
    "Bevor du Jugendliche buchen kannst, brauchst du den persönlichen Abgleich deiner Identität (Profil → Verifizierung).",
  // Aufträge
  negotiation_changed: "Das Gebot wurde inzwischen geändert. Bitte lade die Seite neu.",
  gig_no_longer_open: "Dieser Auftrag ist nicht mehr offen und wurde bereits vergeben oder beendet.",
  gig_not_found: "Dieser Auftrag wurde nicht gefunden.",
  gig_not_pending_helper: "Diese Anfrage wurde schon beantwortet.",
  appointment_started: "Der Termin hat schon begonnen und kann nicht mehr einfach abgesagt werden. Bitte klärt es im Chat.",
  gig_not_cancellable: "Dieser Auftrag kann in seinem aktuellen Stand nicht mehr storniert werden.",
  gig_already_accepted:
    "Der Auftrag ist schon zugesagt. Bitte schlage einen neuen Termin vor, die andere Seite muss zustimmen.",
  reschedule_not_possible: "Dieser Termin kann nicht mehr verschoben werden.",
  same_date: "Das ist schon der jetzige Termin. Bitte wähle einen anderen.",
  proposal_outdated: "Dieser Vorschlag gilt nicht mehr. Bitte lade die Seite neu.",
  reason_required: "Bitte gib einen Grund für die Stornierung an.",
  date_in_past: "Der Termin muss in der Zukunft liegen.",
  date_too_far: "Der Termin darf höchstens ein Jahr in der Zukunft liegen.",
  date_changed: "Der Termin wurde inzwischen geändert. Bitte lade die Seite neu und prüfe ihn noch einmal.",
  too_many_requests: "Das waren sehr viele Anfragen in kurzer Zeit. Bitte warte eine Stunde und versuche es dann noch einmal.",
  // Konto
  registration_closed: "Zurzeit sind keine neuen Registrierungen möglich. Bitte versuche es später noch einmal.",
  not_authorized: "Dafür fehlt dir die Berechtigung.",
  not_authenticated: "Bitte melde dich an.",
};

const GENERIC = "Das hat leider nicht geklappt. Bitte versuche es noch einmal.";

export function rpcError(error: { message?: string } | null | undefined): Error {
  const msg = error?.message ?? "";
  const minBid = msg.match(/bid_too_low:(\d+)/);
  if (minBid) {
    const euros = (Number(minBid[1]) / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
    return new Error(`Dein Gebot ist zu niedrig. Biete mindestens ${euros}.`);
  }
  // Ganzer Code, nicht nur ein Teil davon
  const code = msg.match(/[a-z]+(?:_[a-z]+)+/g)?.find((c) => c in RPC_MESSAGES);
  if (code) return new Error(RPC_MESSAGES[code]);
  // Meldungen der Datenbank-Regeln sind deutsche Sätze. Alles andere ist Technik und hilft niemandem.
  if (/^[A-ZÄÖÜ„].*[.!?]$/s.test(msg) && !/\b(the|violates|denied|invalid)\b/i.test(msg)) return new Error(msg);
  if (msg) console.error("[rpc]", msg);
  return new Error(GENERIC);
}
