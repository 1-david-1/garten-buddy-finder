/**
 * Übersetzung für Texte, die nicht in der Oberfläche entstehen, sondern auf dem Server, in der Datenbank oder in
 * src/lib: Fehlermeldungen, Benachrichtigungen, Statusnamen. Diese Stellen bleiben deutsch (E-Mails und gespeicherte
 * Benachrichtigungen nutzen sie auch), übersetzt wird erst beim Anzeigen mit tm() aus useI18n().
 *
 * Links steht der deutsche Text wörtlich wie im Code. {name} steht für einen eingesetzten Wert (Name, Betrag, Termin).
 * Fehlt ein Text hier, erscheint er auf Deutsch. src/lib/__tests__/i18n-messages.test.ts prüft, dass keiner fehlt.
 */
import { appDe } from "@/lib/i18n-app-de";
import { appEn } from "@/lib/i18n-app-en";

export type TextVars = Record<
  string,
  string | number | boolean | null | undefined
>;

/** Setzt vars in die {Platzhalter} eines Textes ein. null, undefined und Wahrheitswerte ergeben nichts, wie in JSX. */
export function fillText(text: string, vars?: TextVars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (all, name: string) => {
    if (!(name in vars)) return all;
    const v = vars[name];
    return v === null || v === undefined || typeof v === "boolean"
      ? ""
      : String(v);
  });
}

export const MESSAGES_EN: Record<string, string> = {
  "Bitte keine Telefonnummern, E-Mail-Adressen, Links oder Adressen in die Rückmeldung schreiben.":
    "Please don’t put phone numbers, email addresses, links or addresses in your feedback.",
  "Du kannst dein eigenes Konto nicht sperren.":
    "You can't suspend your own account.",
  "Auf diesen Auftrag kannst du zurzeit nicht bieten.":
    "You can't bid on this job at the moment.",
  "Dieser Auftrag ist nicht für Jugendliche ausgeschrieben.":
    "This job isn't open to young people.",
  "Das Gebot darf höchstens {betrag} sein.":
    "The bid may be at most {betrag}.",
  "Dieser Chat ist zurzeit nicht möglich, weil kein Eltern-Konto verknüpft ist.":
    "This chat isn't possible at the moment because no parent account is linked.",
  "Zum Schutz von Jugendlichen ist hier nur eine Bewertung mit Sternen möglich, ohne Text.":
    "To protect young people, only a star rating without text is possible here.",
  "Dein Konto ist derzeit eingeschränkt. Du kannst keine Bewertungen schreiben oder ändern.":
    "Your account is currently restricted. You can't write or change reviews.",
  "Der Preis wurde gerade geändert. Bitte lade die Seite neu und prüfe das Angebot noch einmal.":
    "The price has just been changed. Please reload the page and check the listing again.",
  "Der Termin hat schon begonnen und kann nicht mehr einfach abgesagt werden. Bitte klärt es im Chat.":
    "The appointment has already started and can't simply be cancelled anymore. Please sort it out in the chat.",
  "{label}: Telefonnummern, E-Mail-Adressen und Messenger sind hier nicht erlaubt.":
    "{label}: phone numbers, email addresses and messenger names aren't allowed here.",
  // Sicherheits-Durchgang 26.12.2026
  "Der Betrag darf höchstens {betrag} sein.": "The amount may be at most {betrag}.",
  "Bitte keine Kontaktdaten und keine Adresse in den Grund schreiben.":
    "Please don't include contact details or an address in the reason.",
  "Diese Verhandlung ist zurzeit nicht möglich. Bei Fragen hilft dir das GreenMatch-Team.":
    "This negotiation isn't possible at the moment. If you have questions, the GreenMatch team will help you.",
  "Diese Blockierung dient deinem Schutz. Nur deine Eltern oder das GreenMatch-Team können sie aufheben.":
    "This block is there to protect you. Only your parents or the GreenMatch team can remove it.",
  "Bitte lade Fotos direkt bei GreenMatch hoch. Bilder von anderen Seiten sind nicht möglich.":
    "Please upload photos directly to GreenMatch. Images from other sites aren't possible.",
  "Mit einem Jugend-Konto kannst du keine Aufträge vergeben.":
    "You can't post jobs with a youth account.",
  "Der Titel darf keine spitzen Klammern enthalten.":
    "The title can't contain angle brackets.",
  "Eltern können ihr eigenes Kind nicht über GreenMatch beauftragen.":
    "Parents can't hire their own child through GreenMatch.",
  "Bitte keine genaue Adresse in Titel oder Beschreibung. Sie wird nach der Annahme automatisch angezeigt.":
    "Please don't put an exact address in the title or description. It is shown automatically once the job is accepted.",
  "Bitte trage zuerst einen Termin ein. Sobald er begonnen hat, kannst du den Auftrag abschließen.":
    "Please add an appointment first. Once it has started, you can complete the job.",
  "Du hast dein Gebot in dieser Auktion zurückgezogen und kannst hier nicht mehr bieten.":
    "You withdrew your bid in this auction and can't bid here any more.",
  "Das höchste Gebot wurde zurückgezogen":
    "The highest bid was withdrawn",
  "Der Preis deiner Auktion wurde angepasst. Sie läuft noch mindestens 24 Stunden, damit andere bieten können.":
    "The price of your auction was adjusted. It runs for at least another 24 hours so that others can bid.",
  "Der Termin hat noch nicht begonnen. Du kannst den Auftrag danach abschließen.":
    "The appointment hasn't started yet. You can complete the job afterwards.",
  "Bitte keine Telefonnummern, E-Mail-Adressen, Links oder Adressen ins Profil schreiben. Kontakt läuft über den Chat in GreenMatch.":
    "Please don't put phone numbers, email addresses, links or addresses in your profile. Contact takes place in the GreenMatch chat.",
  "Bitte keine Kontaktdaten und keine Adresse in die Nachricht zum Gebot schreiben.":
    "Please don't include contact details or an address in your bid message.",
  "Der Termin darf höchstens ein Jahr in der Zukunft liegen.":
    "The appointment can be at most one year in the future.",
  "Der Termin wurde inzwischen geändert. Bitte lade die Seite neu und prüfe ihn noch einmal.":
    "The appointment has been changed in the meantime. Please reload the page and check it again.",
  "Das waren sehr viele Anfragen in kurzer Zeit. Bitte warte eine Stunde und versuche es dann noch einmal.":
    "That was a lot of requests in a short time. Please wait an hour and then try again.",
  // Leistungen, Rollen, Status
  Rasenmähen: "Lawn mowing",
  Heckenschnitt: "Hedge trimming",
  "Unkraut jäten": "Weeding",
  "Blumenbeete pflegen": "Flower bed care",
  "Laub entfernen": "Leaf removal",
  Baumpflege: "Tree care",
  "Gartendesign / Umgestaltung": "Garden design / redesign",
  Bewässerungsanlage: "Irrigation system",
  Sonstiges: "Other",
  Weitere: "Other",
  "Buchungsanfrage: {service}": "Booking request: {service}",
  Auftraggeber: "Customer",
  "Jugendlicher Helfer (13–17)": "Teen helper (13–17)",
  "Nachbar-Helfer (18+)": "Neighborhood helper (18+)",
  "Profi-Gärtner": "Professional gardener",
  "Nicht begonnen": "Not started",
  "In Prüfung": "Being checked",
  Verifiziert: "Verified",
  Abgelehnt: "Declined",
  "Erneute Prüfung erforderlich": "New check required",
  Gesperrt: "Blocked",
  "Identität geprüft": "Identity verified",
  "Alter geprüft": "Age verified",
  "Verifizierung abgeschlossen": "Verification complete",
  Unbekannt: "Unknown",
  "Unbenannter Helfer": "Unnamed helper",
  "Als bezahlt markiert": "Marked as paid",
  Bezahlt: "Paid",
  "Zahlung offen": "Payment open",
  "Zahlung wird geklärt": "Payment being clarified",
  "Zahlung storniert": "Payment cancelled",
  Offen: "Open",
  "In Verhandlung": "Negotiating",
  Bestätigt: "Confirmed",
  Läuft: "In progress",
  Abgeschlossen: "Completed",
  Storniert: "Cancelled",
  Entwurf: "Draft",
  Angefragt: "Requested",
  Zugesagt: "Accepted",
  Besuch: "Visit",
  Erledigt: "Done",
  Ausgezahlt: "Paid out",
  "Wartet auf Zusage des Helfers": "Waiting for the helper to accept",
  "Anfrage – wartet auf deine Zusage": "Request – waiting for you to accept",
  "Helfer können Angebote machen. Du wirst benachrichtigt.":
    "Helpers can make offers. You'll be notified.",
  "Prüfe die Angebote und wähle einen Helfer.":
    "Check the offers and choose a helper.",
  "Warte auf die Antwort des Auftraggebers.": "Wait for the customer's answer.",
  "Der Helfer muss noch zusagen. Du wirst benachrichtigt.":
    "The helper still has to accept. You'll be notified.",
  "Der Helfer muss noch zusagen. Schlage einen Termin vor, falls noch keiner feststeht.":
    "The helper still has to accept. Suggest an appointment if none has been set yet.",
  "Nimm die Anfrage an oder lehne sie ab. Die genaue Adresse siehst du nach deiner Zusage.":
    "Accept or decline the request. You'll see the exact address once you've accepted.",
  "Der Termin steht. Nach der Arbeit bezahlst du den Helfer direkt und schließt den Auftrag ab.":
    "The appointment is set. After the work you pay the helper directly and complete the job.",
  "Der Termin steht. Nach der Arbeit schließt der Auftraggeber den Auftrag ab.":
    "The appointment is set. After the work the customer completes the job.",
  "Ist die Arbeit erledigt? Dann bezahle den Helfer direkt und schließe den Auftrag ab.":
    "Is the work done? Then pay the helper directly and complete the job.",
  "Nach der Arbeit bezahlt dich der Auftraggeber direkt und schließt den Auftrag ab.":
    "After the work the customer pays you directly and completes the job.",
  "Die Zahlung ist noch in Klärung.": "The payment is still being clarified.",
  "Bezahle den Helfer direkt und bestätige das hier.":
    "Pay the helper directly and confirm it here.",
  "Der Auftraggeber hat die Zahlung noch nicht bestätigt.":
    "The customer hasn't confirmed the payment yet.",

  // Aufgaben im Auftraggeber-Dashboard
  "„{title}“: Preisverhandlung läuft": "“{title}”: price being negotiated",
  "Sieh dir die Gebote an und antworte.": "Look at the bids and answer.",
  "Gebote ansehen": "View bids",
  "„{title}“: Wartet auf die Zusage des Helfers":
    "“{title}”: waiting for the helper to accept",
  "„{title}“: Termin fehlt noch": "“{title}”: no appointment yet",
  "Der Helfer muss noch zusagen.": "The helper still has to accept.",
  Details: "Details",
  "Termin vorschlagen": "Suggest appointment",
  "„{title}“: Zahlung bestätigen": "“{title}”: confirm payment",
  "Die Arbeit ist erledigt. Bezahle den Helfer direkt und bestätige das hier.":
    "The work is done. Pay the helper directly and confirm it here.",
  "Zahlung bestätigen": "Confirm payment",
  "„{title}“ ist erledigt": "“{title}” is done",
  "Eine kurze Bewertung hilft dem Helfer und anderen Kunden.":
    "A short review helps the helper and other customers.",
  Bewerten: "Review",
  "1 ungelesene Nachricht": "1 unread message",
  "{n} ungelesene Nachrichten": "{n} unread messages",
  "Antworte zeitnah, dann geht es schneller weiter.":
    "Reply soon and things will move along faster.",
  Lesen: "Read",
  Heute: "Today",
  Morgen: "Tomorrow",
  "In {n} Tagen": "In {n} days",

  // Einfache Ansicht
  "{name} schlägt einen neuen Termin vor": "{name} suggests a new appointment",
  "Dein Helfer": "Your helper",
  "den Helfer": "the helper",
  "dem Helfer": "the helper",
  "{name} hat nicht zugesagt": "{name} did not accept",
  "Dein Helfer hat nicht zugesagt": "Your helper did not accept",
  "Hat nicht zugesagt": "Did not accept",
  "Termin abgesagt": "Appointment cancelled",
  "{name} macht die Arbeit doch nicht": "{name} will not do the work after all",
  "Termin mit {name} wurde abgebrochen": "Appointment with {name} was broken off",
  "Termin mit {name} findet nicht statt": "Appointment with {name} is not taking place",
  "Bezahlung an {name} bestätigen": "Confirm payment to {name}",
  "Ist die Arbeit mit {name} fertig?": "Is the work with {name} finished?",
  "Termin mit {name} auswählen": "Choose an appointment with {name}",
  "{name} hat dir ein Angebot gemacht": "{name} made you an offer",
  "{name} hat dir geschrieben": "{name} wrote to you",
  "Hat dir schon geholfen": "Has already helped you",
  "Ihr habt euch geschrieben": "You've written to each other",
  "Bitte Bezahlung bestätigen": "Please confirm the payment",
  "Ist die Arbeit fertig?": "Is the work finished?",
  "Hat dir ein Angebot gemacht": "Made you an offer",
  "Hat dir geschrieben": "Wrote to you",
  "Termin fehlt noch": "No appointment yet",
  "Kommt {when}": "Coming {when}",
  "Muss noch zusagen": "Still has to accept",
  "Überlegt sich deinen Preis": "Is thinking about your price",
  Helfer: "Helper",
  "Ich bin krank oder verhindert": "I'm ill or can't make it",
  "Das Wetter passt nicht": "The weather isn't right",
  "Die Arbeit ist nicht mehr nötig": "The work is no longer needed",
  "Etwas anderes": "Something else",
  "Der Helfer ist nicht gekommen": "The helper didn't come",
  "„Nicht gekommen“ lässt sich erst melden, wenn der Termin begonnen hat.":
    "You can only report “didn't come” once the appointment has started.",

  // Allgemeine Meldungen
  "Ungültige Eingabe. Bitte prüfe deine Angaben.":
    "Invalid input. Please check your details.",
  "Das hat leider nicht geklappt. Bitte versuche es noch einmal.":
    "Unfortunately that didn't work. Please try again.",
  "Das hat nicht geklappt. Bitte versuche es noch einmal.":
    "That didn't work. Please try again.",
  "Zu viele Anfragen. Bitte versuche es in ein paar Minuten erneut.":
    "Too many requests. Please try again in a few minutes.",
  "Zu viele Anfragen. Bitte versuche es in einer Stunde noch einmal.":
    "Too many requests. Please try again in an hour.",
  "Zu viele Anfragen für heute. Bitte versuche es morgen noch einmal.":
    "Too many requests for today. Please try again tomorrow.",
  "Du kannst höchstens {n} Aufträge pro Stunde veröffentlichen. Bitte versuche es in einer Stunde noch einmal.":
    "You can post up to {n} jobs per hour. Please try again in an hour.",
  "Du kannst höchstens {n} Aufträge pro Tag veröffentlichen. Bitte versuche es morgen noch einmal.":
    "You can post up to {n} jobs per day. Please try again tomorrow.",
  "Dafür fehlt dir die Berechtigung.": "You don't have permission to do that.",
  "Nicht autorisiert": "Not authorized",
  "Nicht berechtigt.": "Not authorized.",
  "Bitte melde dich an.": "Please sign in.",
  "Bitte melde dich erneut an.": "Please sign in again.",
  "Dein Konto ist derzeit eingeschränkt.":
    "Your account is currently restricted.",
  "Dein Konto ist derzeit gesperrt.": "Your account is currently blocked.",
  "Dein Konto ist derzeit gesperrt. Bitte wende dich an das GreenMatch-Team.":
    "Your account is currently blocked. Please contact the GreenMatch team.",
  "Zurzeit sind keine neuen Registrierungen möglich. Bitte versuche es später noch einmal.":
    "New sign-ups aren't possible at the moment. Please try again later.",
  "Bitte eine gültige PLZ (5 Ziffern) angeben.":
    "Please enter a valid postal code (5 digits).",
  "Bitte eine gültige PLZ (5 Ziffern) in Freiburg oder Umgebung angeben.":
    "Please enter a valid postal code (5 digits) in Freiburg or nearby.",
  "Als Auftraggeber ist aktuell nur Freiburg und Umgebung (max. 10 km) möglich. Bitte eine passende PLZ angeben.":
    "As a customer, only Freiburg and the surrounding area (max. 10 km) is currently possible. Please enter a matching postal code.",
  "Bitte gib einen Titel an.": "Please enter a title.",
  "Bitte gib eine Adresse an.": "Please enter an address.",
  "Nur Auftraggeber können eine Adresse speichern.": "Only customers can save an address.",
  "Bitte wähle den Stadtteil aus der Liste.":
    "Please choose the district from the list.",
  "Bitte gib ein gültiges Geburtsdatum an.":
    "Please enter a valid date of birth.",
  "Ungültige Kennung.": "Invalid identifier.",
  "Ungültige Uhrzeit.": "Invalid time.",
  "Ungültiges Datum.": "Invalid date.",
  "Ungültiger Termin.": "Invalid appointment.",

  // Profil und Konto
  Name: "Name",
  Firmenname: "Business name",
  Stadt: "City",
  "Erlaubt sind Buchstaben, Ziffern, Leerzeichen sowie . _ ' und -.":
    "Letters, digits, spaces and . _ ' and - are allowed.",
  "Erlaubt sind Buchstaben, Ziffern, Leerzeichen sowie . _ ' & , ( ) / + und -.":
    "Letters, digits, spaces and . _ ' & , ( ) / + and - are allowed.",
  "Erlaubt sind Buchstaben, Leerzeichen sowie . ' ( ) / und -.":
    "Letters, spaces and . ' ( ) / and - are allowed.",
  "{label}: mindestens {min} Zeichen.": "{label}: at least {min} characters.",
  "{label}: höchstens {max} Zeichen.": "{label}: at most {max} characters.",
  "{label}: ungültige Zeichen. {hint}": "{label}: invalid characters. {hint}",
  "{label} muss mindestens einen Buchstaben enthalten.":
    "{label} has to contain at least one letter.",
  "{label}: Web-Adressen und E-Mail-Adressen sind hier nicht erlaubt.":
    "{label}: web addresses and email addresses aren't allowed here.",
  "{label}: ungültige Zeichenfolge.":
    "{label}: invalid sequence of characters.",
  "Der Löschgrund darf höchstens 500 Zeichen lang sein.":
    "The reason for deletion may be at most 500 characters long.",
  "Admin-Konten können nicht selbst gelöscht werden. Bitte einen anderen Admin kontaktieren.":
    "Admin accounts can't delete themselves. Please contact another admin.",
  "Dein Konto kann gerade nicht automatisch gelöscht werden. Bitte schreib dem GreenMatch-Team (Kontakt im Impressum), wir kümmern uns darum.":
    "Your account can't be deleted automatically right now. Please write to the GreenMatch team (contact details in the legal notice) and we'll take care of it.",
  "Dein Konto ist schon eingerichtet. Wenn du auf der anderen Seite mitmachen möchtest, lege bitte ein zweites Konto mit einer anderen E-Mail-Adresse an.":
    "Your account is already set up. If you'd like to join on the other side, please create a second account with a different email address.",
  "Bitte gib dein Geburtsdatum an.": "Please enter your date of birth.",
  "Für ein Helfer-Konto musst du mindestens 13 Jahre alt sein. Bitte prüfe dein Geburtsdatum.":
    "You have to be at least 13 years old for a helper account. Please check your date of birth.",
  "Du bist schon 18 oder älter. Bitte wähle „Nachbar 18+“.":
    "You're already 18 or older. Please choose the 18+ neighbor option.",
  "Für dieses Konto musst du mindestens 18 Jahre alt sein. Zwischen 13 und 17 wähle bitte das Jugend-Konto.":
    "You have to be at least 18 for this account. If you're between 13 and 17, please choose the teen account.",
  "Bitte gib deinen Firmennamen und deine USt-ID an.":
    "Please enter your business name and your VAT ID.",
  "Bitte gib deine Stadt an (Freiburg oder Umgebung, max. 10 km).":
    "Please enter your city (Freiburg or nearby, max. 10 km).",
  "Dein Geburtsdatum wurde schon geprüft oder wird gerade geprüft. Eine Änderung ist nur über das GreenMatch-Team möglich.":
    "Your date of birth has already been checked or is being checked. It can only be changed by the GreenMatch team.",
  "Die E-Mail der Eltern kann nach der Einreichung nicht mehr selbst geändert werden. Bitte wende dich an den Support.":
    "You can no longer change your parents' email yourself after submitting. Please contact support.",
  "Du bist jetzt volljährig": "You're now an adult",
  "Dein Konto wurde auf „Erwachsener Helfer“ umgestellt. Bitte verifiziere dich einmal neu mit deinem Ausweis, damit du weiter Aufträge annehmen kannst.":
    "Your account has been switched to adult helper. Please verify yourself once more with your ID so that you can keep accepting jobs.",

  // Adresse
  "Die genaue Adresse wird erst nach der Annahme des Auftrags angezeigt – und nur dem jeweils anderen.":
    "The exact address is only shown once the job has been accepted – and only to the other person.",
  "Bitte nenne hier noch keine genaue Adresse (Straße mit Hausnummer oder Postleitzahl). Sie wird nach der Annahme des Auftrags automatisch freigegeben – den Stadtteil darfst du nennen.":
    "Please don't give an exact address here yet (street with house number or postal code). It is released automatically once the job has been accepted – you may name the district.",
  "Bitte nenne hier noch keine genaue Adresse. Sie wird nach der Annahme des Auftrags automatisch angezeigt.":
    "Please don't give an exact address here yet. It is shown automatically once the job has been accepted.",
  "Bitte gib die Adresse an, an der gearbeitet werden soll.":
    "Please enter the address where the work is to be done.",
  "Bitte gib die Adresse an, an der die Arbeit stattfindet (Straße und Hausnummer).":
    "Please enter the address where the work takes place (street and house number).",
  "Bitte gib die Adresse mit Straße und Hausnummer an, zum Beispiel „Schwarzwaldstraße 12“.":
    "Please enter the address with street and house number, for example “Schwarzwaldstraße 12”.",
  "Ein Postfach oder eine Packstation ist keine Einsatzadresse. Bitte gib die Straße und Hausnummer an, an der gearbeitet wird.":
    "A PO box or parcel locker isn't a work address. Please enter the street and house number where the work takes place.",
  "In das Adressfeld gehören keine Telefonnummern, E-Mail-Adressen oder Links. Kontakt läuft über den Chat in GreenMatch.":
    "Phone numbers, email addresses and links don't belong in the address field. Contact runs through the GreenMatch chat.",
  "Bitte gib eine Freiburger Postleitzahl an, zum Beispiel 79102.":
    "Please enter a Freiburg postal code, for example 79102.",
  "Aufträge können aktuell nur innerhalb von Freiburg im Breisgau veröffentlicht werden (Postleitzahlen 79098 bis 79117).":
    "Jobs can currently only be posted within Freiburg im Breisgau (postal codes 79098 to 79117).",
  "Aufträge können aktuell nur innerhalb von Freiburg im Breisgau veröffentlicht werden (Postleitzahlen 79098 bis 79117). „{plz}“ gehört nicht dazu.":
    "Jobs can currently only be posted within Freiburg im Breisgau (postal codes 79098 to 79117). “{plz}” isn't one of them.",
  "Buchungen sind aktuell nur innerhalb von Freiburg im Breisgau möglich (Postleitzahlen 79098 bis 79117).":
    "Bookings are currently only possible within Freiburg im Breisgau (postal codes 79098 to 79117).",
  "Die Postleitzahl im Adressfeld ({a}) passt nicht zum PLZ-Feld ({b}).":
    "The postal code in the address field ({a}) doesn't match the postal code field ({b}).",
  "Aufträge sind nur in Freiburg im Breisgau möglich – „{city}“ liegt außerhalb.":
    "Jobs are only possible in Freiburg im Breisgau – “{city}” is outside.",
  "Es fehlt die Hausnummer. Bitte gib Straße und Hausnummer an.":
    "The house number is missing. Please enter street and house number.",
  "Die Straße sieht nicht wie ein echter Straßenname aus. Bitte schreibe sie vollständig aus.":
    "This doesn't look like a real street name. Please write it out in full.",
  "Das ist ein Platzhalter und keine echte Adresse. Bitte gib die Straße an, an der gearbeitet wird.":
    "This is a placeholder, not a real address. Please enter the street where the work takes place.",
  "Die Hausnummer ist ungültig. Bitte gib Straße und Hausnummer an.":
    "The house number is invalid. Please enter street and house number.",
  "Bitte prüfe die Schreibweise der Straße – sie wurde nicht als übliche Freiburger Straße erkannt.":
    "Please check the spelling of the street – it wasn't recognized as a common Freiburg street.",
  "Die Hausnummer ist ungewöhnlich hoch – bitte prüfen.":
    "The house number is unusually high – please check.",
  "Bitte keine Telefonnummern, E-Mail-Adressen oder Links in der Adresse.":
    "Please don't put phone numbers, email addresses or links in the address.",
  "{district} – genaue Adresse folgt nach der Annahme (wird noch abgestimmt)":
    "{district} – exact address follows after acceptance (still being arranged)",
  "wird noch abgestimmt": "still being arranged",

  // Aufträge: Inhalt prüfen
  "Der Titel ist zu kurz (mindestens {n} Zeichen).":
    "The title is too short (at least {n} characters).",
  "Der Titel ist zu lang (höchstens {n} Zeichen).":
    "The title is too long (at most {n} characters).",
  "Der Titel ergibt keinen Sinn. Bitte beschreibe kurz, was gemacht werden soll.":
    "The title doesn't make sense. Please describe briefly what needs to be done.",
  "Bitte nicht nur in Großbuchstaben schreiben.":
    "Please don't write in capital letters only.",
  "Bitte nicht so viele Ausrufe- oder Fragezeichen verwenden.":
    "Please don't use so many exclamation or question marks.",
  "Bitte beschreibe den Auftrag genauer (mindestens {n} Zeichen): Was ist zu tun, wie groß ist die Fläche, welches Werkzeug ist vorhanden?":
    "Please describe the job in more detail (at least {n} characters): what needs to be done, how big is the area, which tools are available?",
  "Die Beschreibung ist zu lang (höchstens {n} Zeichen).":
    "The description is too long (at most {n} characters).",
  "Die Beschreibung ergibt keinen Sinn. Bitte beschreibe den Auftrag in ganzen Sätzen.":
    "The description doesn't make sense. Please describe the job in full sentences.",
  "Hecke schneiden im Garten (ca. 8 m)": "Trim the garden hedge (about 8 m)",
  "Rasen mähen und Kanten schneiden": "Mow the lawn and trim the edges",
  "Der Rasen (ca. 60 m²) soll gemäht und die Beeteinfassung geschnitten werden. Mäher ist vorhanden.":
    "The lawn (about 60 m²) needs mowing and the bed edging needs trimming. A mower is available.",
  "Bitte keine Telefonnummern, E-Mail-Adressen oder Links angeben. Kontakt läuft sicher über den Chat in GreenMatch.":
    "Please don't include phone numbers, email addresses or links. Contact runs safely through the GreenMatch chat.",
  "Der Text enthält Begriffe, die nicht zu einem Gartenauftrag passen. Bitte beschreibe nur die Gartenarbeit.":
    "The text contains terms that don't fit a garden job. Please describe only the garden work.",
  "Das Budget ist zu niedrig (mindestens {n} €).":
    "The budget is too low (at least €{n}).",
  "Das Budget ist zu hoch für einen Gartenauftrag (höchstens {n} €).":
    "The budget is too high for a garden job (at most €{n}).",
  "Budget und Dauer passen nicht zusammen (mehr als {n} € pro Stunde). Bitte prüfe beides.":
    "Budget and duration don't match (more than €{n} per hour). Please check both.",
  "Der Termin ist ungültig.": "The appointment is invalid.",
  "Der Termin liegt in der Vergangenheit.": "The appointment is in the past.",
  "Der Termin liegt zu weit in der Zukunft (höchstens {n} Tage).":
    "The appointment is too far in the future (at most {n} days).",
  "Bitte beschreibe nur kurz, was gemacht werden soll.":
    "Please just describe briefly what needs to be done.",
  "{message} Beispiel: „{example}“.": "{message} Example: “{example}”.",

  // Aufträge: Ablauf
  "Bitte bestätige, dass die Tätigkeit geeignet, leicht und ungefährlich ist.":
    "Please confirm that the work is suitable, light and safe.",
  "Bitte akzeptiere zuerst die Kinderschutzregeln und die verbotenen Tätigkeiten (Profil → Verifizierung).":
    "Please first accept the child protection rules and prohibited activities (Profile → Verification).",
  "Du hast schon {n} offene Aufträge. Bitte schließe oder storniere einen, bevor du einen neuen veröffentlichst.":
    "You already have {n} open jobs. Please complete or cancel one before you post a new one.",
  "Diesen Auftrag hast du an dieser Adresse schon veröffentlicht. Bitte nutze den vorhandenen Auftrag.":
    "You've already posted this job at this address. Please use the existing job.",
  "Diesen Auftrag hast du an dieser Adresse schon veröffentlicht.":
    "You've already posted this job at this address.",
  "Du hast heute schon sehr viele Aufträge veröffentlicht. Bitte versuche es morgen erneut.":
    "You've already posted a lot of jobs today. Please try again tomorrow.",
  "Du hast in der letzten Stunde schon mehrere Aufträge veröffentlicht. Bitte warte etwas, bevor du den nächsten einstellst.":
    "You've already posted several jobs in the last hour. Please wait a while before you post the next one.",
  "Du kannst dich nicht selbst buchen.": "You can't book yourself.",
  "Dieses Angebot ist nicht (mehr) buchbar. Bitte lade die Seite neu.":
    "This listing can't be booked (anymore). Please reload the page.",
  "Dieser Auftrag wurde nicht gefunden.": "This job wasn't found.",
  "Auftrag nicht gefunden.": "Job not found.",
  "Diese Anfrage wurde schon beantwortet.":
    "This request has already been answered.",
  "Dieser Auftrag kann in seinem aktuellen Stand nicht mehr storniert werden.":
    "This job can no longer be cancelled in its current state.",
  "Dieser Auftrag kann nicht mehr abgebrochen werden.":
    "This job can no longer be stopped.",
  "Der Auftrag ist schon zugesagt. Bitte schlage einen neuen Termin vor, die andere Seite muss zustimmen.":
    "The job has already been accepted. Please suggest a new appointment; the other side has to agree.",
  "Dieser Termin kann nicht mehr verschoben werden.":
    "This appointment can no longer be rescheduled.",
  "Das ist schon der jetzige Termin. Bitte wähle einen anderen.":
    "That's already the current appointment. Please choose another one.",
  "Dieser Vorschlag gilt nicht mehr. Bitte lade die Seite neu.":
    "This suggestion is no longer valid. Please reload the page.",
  "Bitte gib einen Grund für die Stornierung an.":
    "Please give a reason for the cancellation.",
  "Nicht berechtigt, diesen Auftrag zu stornieren.":
    "You're not allowed to cancel this job.",
  "Der Termin muss in der Zukunft liegen.":
    "The appointment has to be in the future.",
  "Der Termin muss mindestens 2 Stunden in der Zukunft liegen.":
    "The appointment has to be at least 2 hours from now.",
  "Nur der Auftraggeber kann den Auftrag abschließen.":
    "Only the customer can complete the job.",
  "Dieser Auftrag kann in seinem aktuellen Status nicht abgeschlossen werden. Der Helfer muss ihn zuerst angenommen haben.":
    "This job can't be completed in its current status. The helper has to accept it first.",
  "Dieser Status wird automatisch gesetzt.":
    "This status is set automatically.",
  "Dieser Auftrag ist nicht möglich: Einer von euch hat den anderen blockiert.":
    "This job isn't possible: one of you has blocked the other.",
  "Dieser Auftrag ist zurzeit nicht möglich. Bitte wende dich an das GreenMatch-Team.":
    "This job isn't possible at the moment. Please contact the GreenMatch team.",
  "Dein Konto ist derzeit eingeschränkt. Du kannst keine Aufträge veröffentlichen.":
    "Your account is currently restricted. You can't post jobs.",
  "Bitte schließe zuerst deine Verifizierung ab, bevor du Aufträge erstellst oder veröffentlichst.":
    "Please complete your verification before you create or post jobs.",
  "Der Auftraggeber hat die Verifizierung noch nicht abgeschlossen.":
    "The customer hasn't completed verification yet.",
  "Der Helfer hat die Verifizierung noch nicht abgeschlossen.":
    "The helper hasn't completed verification yet.",
  "Bitte keine Telefonnummern, E-Mail-Adressen oder Links in Titel, Beschreibung oder Adresse. Kontakt läuft über den Chat in GreenMatch.":
    "Please don't put phone numbers, email addresses or links in the title, description or address. Contact runs through the GreenMatch chat.",
  "Bitte keine Telefonnummern, E-Mail-Adressen oder Links in der Nachricht. Kontakt läuft über den Chat in GreenMatch.":
    "Please don't put phone numbers, email addresses or links in the message. Contact runs through the GreenMatch chat.",
  "Mit dieser Person gibt es noch keine gemeinsamen Aufträge.":
    "You don't have any jobs together with this person yet.",
  "Auftrag abgeschlossen und als bezahlt markiert.":
    "Job completed and marked as paid.",
  "Als bezahlt markiert.": "Marked as paid.",
  "Der Auftrag ist abgeschlossen. Er war schon als bezahlt markiert.":
    "The job is completed. It was already marked as paid.",
  "Auftrag abgeschlossen. Die Zahlung ist noch in Klärung.":
    "Job completed. The payment is still being clarified.",
  "Auftrag als abgeschlossen markiert.": "Job marked as completed.",
  "Dein Vorschlag ist verschickt. Bis zur Antwort gilt der alte Termin.":
    "Your suggestion has been sent. Until there's an answer, the old appointment applies.",
  "Abgelehnt. Der alte Termin bleibt.": "Declined. The old appointment stays.",
  "Der neue Termin ist eingetragen. Vorher müssen die Eltern ihn noch freigeben.":
    "The new appointment has been entered. The parents still have to approve it first.",
  "Der neue Termin steht.": "The new appointment is set.",
  "Dein Vorschlag ist zurückgezogen.": "Your suggestion has been withdrawn.",

  // Buchung und Verfügbarkeit
  "Bitte schließe zuerst deine Verifizierung ab (Profil → Verifizierung). Danach kannst du buchen.":
    "Please complete your verification first (Profile → Verification). After that you can book.",
  "Dieser Nutzer ist kein Helfer.": "This user isn't a helper.",
  "Dieser Helfer ist für dich nicht buchbar.": "You can't book this helper.",
  "Dieser Helfer ist derzeit nicht buchbar.":
    "This helper can't be booked at the moment.",
  "Dieser Helfer ist nicht buchbar.": "This helper can't be booked.",
  "Dieser Helfer ist noch nicht verifiziert und kann nicht gebucht werden.":
    "This helper isn't verified yet and can't be booked.",
  "Dieser Helfer ist noch nicht freigeschaltet (Eltern-Zustimmung fehlt).":
    "This helper isn't activated yet (parental consent missing).",
  "Dieser Helfer macht gerade Urlaub.": "This helper is on vacation right now.",
  "Der Helfer ist zu diesem Zeitpunkt im Urlaub.":
    "The helper is on vacation at that time.",
  "Zu diesem Zeitpunkt gibt es schon einen anderen Termin. Bitte wähle eine andere Zeit.":
    "There is already another appointment at that time. Please choose a different time.",
  "Diese Person unter 18 kannst du derzeit nicht buchen.":
    "You can't book this person under 18 at the moment.",
  "Bevor du Jugendliche buchen kannst, brauchst du den persönlichen Abgleich deiner Identität (Profil → Verifizierung).":
    "Before you can book teens, your identity has to be confirmed in person (Profile → Verification).",
  "Dieses Helfer-Konto ist derzeit eingeschränkt.":
    "This helper account is currently restricted.",
  "Dieses Helfer-Konto ist derzeit gesperrt.":
    "This helper account is currently blocked.",
  "Termine sind frühestens {n} Stunden im Voraus buchbar.":
    "Appointments have to be booked at least {n} hours in advance.",
  "Der Helfer ist zu diesem Zeitpunkt nicht verfügbar (Urlaub).":
    "The helper isn't available at that time (vacation).",
  "Sonntags sind keine Termine möglich.":
    "No appointments are possible on Sundays.",
  "Jugendliche Helfer arbeiten nur zwischen 08:00 und 18:00 Uhr.":
    "Teen helpers only work between 08:00 and 18:00.",
  "An Schultagen können Jugendliche erst ab 13:00 Uhr arbeiten.":
    "On school days, teens can only work from 13:00.",
  "Hat Ihr Kind an diesem Tag vor {zeit} Uhr Schulschluss? Geben Sie den Termin nur frei, wenn dann kein Unterricht mehr ist.":
    "Does your child finish school before {zeit} that day? Only approve this appointment if there are no more lessons by then.",
  "Der Helfer ist zu dieser Zeit nicht verfügbar.":
    "The helper isn't available at that time.",
  "Zu diesem Zeitpunkt hat der Helfer schon einen anderen Termin.":
    "The helper already has another appointment at that time.",
  "Jugendliche Helfer dürfen höchstens 2 Stunden pro Tag arbeiten.":
    "Teen helpers may work at most 2 hours a day.",
  "Sperrzeiten können nur Helfer festlegen.":
    "Only helpers can set blocked times.",
  "Du kannst höchstens 100 Sperrzeiten anlegen.":
    "You can create at most 100 blocked times.",
  "Die Bezeichnung darf höchstens 40 Zeichen lang sein.":
    "The label may be at most 40 characters long.",
  "Die Bezeichnung enthält ungültige Zeichen.":
    "The label contains invalid characters.",
  "Das Ende muss nach dem Beginn liegen.": "The end has to be after the start.",
  "Sperrzeiten sind zwischen 05:00 und 23:00 Uhr möglich.":
    "Blocked times are possible between 05:00 and 23:00.",
  "„Gilt bis“ darf nicht vor „Gilt ab“ liegen.":
    "“Valid until” can't be before “Valid from”.",
  "Es sind höchstens {n} Zeitbereiche möglich.":
    "At most {n} time ranges are possible.",

  // Angebote, Auktionen, Preisvorschläge
  "Dieses Angebot gibt es nicht mehr.": "This listing no longer exists.",
  "Dieses Angebot ist nicht mehr verfügbar.":
    "This listing is no longer available.",
  "Für dieses Angebot ist kein Preis hinterlegt.":
    "No price is set for this listing.",
  "Du kannst dein eigenes Angebot nicht buchen.":
    "You can't book your own listing.",
  "Auf dein eigenes Angebot kannst du nicht bieten.":
    "You can't bid on your own listing.",
  "Dieses Angebot ist keine Auktion.": "This listing isn't an auction.",
  "Diese Auktion ist nicht mehr aktiv.": "This auction is no longer active.",
  "Diese Auktion ist schon beendet.": "This auction has already ended.",
  "Diese Auktion läuft noch.": "This auction is still running.",
  "Auktionen können nicht direkt gebucht werden.":
    "Auctions can't be booked directly.",
  "Bei einer Auktion kannst du nur bieten oder den Sofortpreis nehmen.":
    "In an auction you can only bid or take the buy-now price.",
  "Für dieses Angebot gibt es keinen Sofortpreis.":
    "There is no buy-now price for this listing.",
  "Bitte gib einen Betrag an.": "Please enter an amount.",
  "Dieser Betrag ist zu hoch.": "This amount is too high.",
  "Der Betrag darf höchstens {n} € sein.": "The amount may be at most €{n}.",
  "Der Betrag muss größer als 0 € sein.": "The amount has to be more than €0.",
  "Dieser Preisvorschlag wurde nicht gefunden.":
    "This price offer wasn't found.",
  "Dieser Preisvorschlag wurde schon beantwortet.":
    "This price offer has already been answered.",
  "Du hast für dieses Angebot schon einen offenen Preisvorschlag. Du findest ihn unter „Angebote von Helfern“ bei „Meine Preisvorschläge“.":
    "You already have an open price offer for this listing. You'll find it under “Helper listings” in “My price offers”.",
  "Dein Gebot ist zu niedrig. Biete mindestens {amount}.":
    "Your bid is too low. Bid at least {amount}.",
  "Bitte wähle eine Leistungsart aus.": "Please choose a type of work.",
  "Bitte gib einen Preis größer als 0€ an.":
    "Please enter a price higher than €0.",
  "Bitte gib einen Startpreis größer als 0€ an.":
    "Please enter a starting price higher than €0.",
  "Bitte gib ein Enddatum für die Auktion an.":
    "Please enter an end date for the auction.",
  "Das Auktionsende muss in der Zukunft liegen.":
    "The end of the auction has to be in the future.",
  "Das Ende der Auktion muss in der Zukunft liegen.":
    "The end of the auction has to be in the future.",
  "Der Mindestpreis darf nicht unter dem Startpreis liegen.":
    "The reserve price can't be lower than the starting price.",
  "Der Sofortkauf-Preis muss über dem Startpreis liegen.":
    "The buy-now price has to be higher than the starting price.",
  "Dein Konto ist derzeit eingeschränkt. Du kannst keine Angebote veröffentlichen.":
    "Your account is currently restricted. You can't publish listings.",
  "Bitte schließe zuerst deine Verifizierung ab, bevor du Angebote veröffentlichst (Profil → Verifizierung).":
    "Please complete your verification before you publish listings (Profile → Verification).",
  "Zum Veröffentlichen brauchst du zuerst die Zustimmung deiner Eltern (Profil → Verifizierung).":
    "To publish you first need your parents' consent (Profile → Verification).",
  "Dein Eltern-Konto ist nicht aktiv (nicht verknüpft oder pausiert) oder dein Konto ist gesperrt. Bitte prüfe Profil → Verifizierung.":
    "Your parent account isn't active (not linked or paused) or your account is blocked. Please check Profile → Verification.",
  "Es gibt schon ein Gebot, das mindestens so hoch ist wie der Sofortpreis. Möglich ist nur noch ein höheres Gebot.":
    "There's already a bid at or above the buy-now price. Only a higher bid is possible now.",
  "Eine Auktion mit Geboten kann erst gelöscht werden, wenn sie beendet ist.":
    "An auction with bids can only be deleted once it has ended.",
  "Die Anfrage steht im Eltern-Konto. Die E-Mail an die Eltern konnten wir aber nicht verschicken. Bitte selbst Bescheid geben.":
    "Your parents can see the request in their parent account. We couldn't send them the email. Please tell them yourself.",
  "Diese USt-ID stimmt nicht. Eine deutsche USt-ID besteht aus DE und 9 Ziffern.":
    "This VAT ID isn't valid. A German VAT ID consists of DE and 9 digits.",
  "Verkaufte Angebote können nicht gelöscht werden.":
    "Sold listings can't be deleted.",
  "Auktionen mit Geboten können nicht mehr pausiert werden.":
    "Auctions with bids can no longer be paused.",
  "Ein gebuchtes Angebot kann nicht mehr geändert werden.":
    "A booked listing can no longer be changed.",
  "Eine Auktion mit Geboten kann nicht mehr geändert werden.":
    "An auction with bids can no longer be changed.",
  "Bitte keine Telefonnummern, E-Mail-Adressen oder Links im Angebot. Kontakt läuft über den Chat in GreenMatch.":
    "Please don't put phone numbers, email addresses or links in the listing. Contact runs through the GreenMatch chat.",
  "Bitte keine genaue Adresse im Angebot, ein Stadtteil oder „Freiburg und Umgebung“ reicht. Gearbeitet wird bei der Kundin oder dem Kunden.":
    "Please don't put an exact address in the listing; a district or “Freiburg und Umgebung” is enough. The work takes place at the customer's.",
  "Preis auf Anfrage": "Price on request",
  "Preis nach Absprache": "Price by arrangement",
  "Preis nach Absprache (Verhandlungsbasis)":
    "Price by arrangement (negotiable)",
  "{amount} (Verhandlungsbasis)": "{amount} (negotiable)",
  "Auktion ab {amount}": "Auction from {amount}",
  "Auktion ab {amount}, Sofortkauf {buyNow}":
    "Auction from {amount}, buy now {buyNow}",

  // Gebote
  "Nur Helfer können Gebote abgeben": "Only helpers can place bids",
  "Du hast den Urlaubsmodus aktiviert und kannst aktuell keine Gebote abgeben.":
    "You've turned on vacation mode and can't place bids right now.",
  "Auf diesen Auftrag kann nicht mehr geboten werden.":
    "You can no longer bid on this job.",
  "Du kannst nicht auf deinen eigenen Auftrag bieten.":
    "You can't bid on your own job.",
  "Der Kunde hat dir schon ein Gegenangebot gemacht. Öffne „Meine Gebote“, um es anzunehmen oder ein neues Gebot abzugeben.":
    "The customer has already made you a counteroffer. Open “My offers” to accept it or place a new bid.",
  "Du hast auf diesen Auftrag schon ein Gebot abgegeben. Es wartet auf die Antwort des Kunden.":
    "You've already bid on this job. Your bid is waiting for the customer's answer.",
  "Dein Gebot wurde abgegeben. Deine Eltern sind schon einverstanden und wurden nur informiert.":
    "Your bid has been placed. Your parents have already agreed and were just informed.",
  "Dein neues Gebot wurde abgegeben. Deine Eltern sind schon einverstanden und wurden nur informiert.":
    "Your new bid has been placed. Your parents have already agreed and were just informed.",
  "Auf diesen Auftrag kannst du nicht bieten. Mögliche Gründe: Er ist für eine andere Altersgruppe, oder deine Verifizierung ist noch nicht abgeschlossen.":
    "You can't bid on this job. Possible reasons: it's for a different age group, or your verification isn't complete yet.",
  "Gebot nicht gefunden.": "Bid not found.",
  "Das Gebot wurde inzwischen geändert. Bitte lade die Seite neu.":
    "The bid has changed in the meantime. Please reload the page.",
  "Dieser Auftrag ist nicht mehr offen und wurde bereits vergeben oder beendet.":
    "This job is no longer open; it has already been assigned or ended.",
  "Dieser Auftrag ist nicht mehr offen.": "This job is no longer open.",
  "Du hast bereits ein Gegenangebot gemacht. Jetzt ist der Helfer dran.":
    "You've already made a counteroffer. Now it's the helper's turn.",
  "Das Gegenangebot entspricht dem Gebot. Nimm das Gebot einfach an.":
    "The counteroffer is the same as the bid. Simply accept the bid.",
  "Du hast dem Helfer ein Gegenangebot gemacht. Er muss es erst annehmen oder darauf antworten.":
    "You've made the helper a counteroffer. They have to accept it or reply first.",

  // Nachrichten und Bewertungen
  "Nachricht darf nicht leer sein.": "The message can't be empty.",
  "Kein Zugriff auf diese Konversation.":
    "You don't have access to this conversation.",
  "Konversation nicht gefunden.": "Conversation not found.",
  "Du sendest sehr schnell. Bitte warte einen Moment.":
    "You're sending very quickly. Please wait a moment.",
  "Private Kontaktdaten (Telefonnummer, E-Mail, Messenger, Links) dürfen in Chats mit Jugendlichen nicht ausgetauscht werden. Bitte nutze die Plattform für die Kommunikation.":
    "Private contact details (phone number, email, messenger, links) must not be exchanged in chats with teens. Please use the platform to communicate.",
  "Bitte gib keine privaten Kontaktdaten weiter (Telefonnummer, E-Mail, Messenger, Links). In Chats mit Jugendlichen werden solche Nachrichten nicht zugestellt, wiederholte Versuche führen zur Sperre der Kommunikation.":
    "Please don't share private contact details (phone number, email, messenger, links). In chats with teens such messages aren't delivered, and repeated attempts lead to a communication block.",
  "Du kannst nicht mit dir selbst chatten.": "You can't chat with yourself.",
  "Dieser Nutzer wurde nicht gefunden.": "This user wasn't found.",
  "Zum Schutz von Jugendlichen ist der Chat nur bei einem gemeinsamen Auftrag möglich.":
    "To protect teens, the chat is only possible when you have a job together.",
  "Dieser Chat ist zurzeit angehalten. Bitte wende dich an das GreenMatch-Team.":
    "This chat is on hold at the moment. Please contact the GreenMatch team.",
  "Nachricht nicht möglich: Einer von euch hat den anderen blockiert.":
    "Message not possible: one of you has blocked the other.",
  "Bitte schließe zuerst deine Verifizierung ab, bevor du Nachrichten sendest.":
    "Please complete your verification before you send messages.",
  "Dein Konto ist derzeit eingeschränkt. Du kannst keine Nachrichten senden.":
    "Your account is currently restricted. You can't send messages.",
  "Dein Konto ist derzeit eingeschränkt. Du kannst keine neuen Kontakte aufnehmen.":
    "Your account is currently restricted. You can't make new contacts.",
  "Auftrag muss abgeschlossen sein, um bewertet zu werden.":
    "A job has to be completed before it can be reviewed.",
  "Auftrag hat keinen zugewiesenen Helfer.":
    "No helper is assigned to this job.",
  "Nicht berechtigt, diesen Auftrag zu bewerten.":
    "You're not allowed to review this job.",
  "Bitte keine Kontaktdaten und keine Adresse in die Bewertung schreiben.":
    "Please don't put contact details or an address in the review.",

  // Melden und Blockieren
  "Unangemessene Nachricht": "Inappropriate message",
  "Sexualisierte Nachricht oder Kontaktaufnahme":
    "Sexualized message or contact",
  "Druck oder Drohung": "Pressure or threats",
  "Gefährliche Tätigkeit": "Dangerous activity",
  "Verbotene Tätigkeit": "Prohibited activity",
  "Versuch, die Kommunikation außerhalb der Plattform zu verlagern":
    "Attempt to move communication off the platform",
  "Falsche Altersangabe": "False age",
  "Falsche Identitätsangabe": "False identity",
  "Änderung des Auftrags": "Change to the job",
  Belästigung: "Harassment",
  Betrugsverdacht: "Suspected fraud",
  "Sonstige Sicherheitsgefahr": "Other safety risk",
  "Du hast in kurzer Zeit viele Meldungen gesendet. Bitte versuche es später erneut oder wende dich an den Support.":
    "You've sent many reports in a short time. Please try again later or contact support.",
  "Du hast heute schon sehr viele Meldungen abgeschickt. Bitte wende dich direkt an das GreenMatch-Team. Bei Gefahr: Notruf 112.":
    "You've already sent a lot of reports today. Please contact the GreenMatch team directly. In danger: emergency number 112.",
  "Du kannst dich nicht selbst melden.": "You can't report yourself.",
  "Du kannst dich nicht selbst blockieren.": "You can't block yourself.",

  // Bilder und Ausweis
  "Die Datei ist leer.": "The file is empty.",
  "Die Datei ist größer als {n} MB.": "The file is larger than {n} MB.",
  "Erlaubt sind nur Bilder (JPG, PNG oder WebP). PDFs und andere Dateien sind nicht möglich.":
    "Only images are allowed (JPG, PNG or WebP). PDFs and other files aren't possible.",
  "Die Datei ist kein gültiges Bild (JPG, PNG oder WebP).":
    "The file isn't a valid image (JPG, PNG or WebP).",
  "Das Bild konnte nicht gelesen werden. Bitte wähle eine andere Datei.":
    "The image couldn't be read. Please choose another file.",
  "Die Bildmaße sind ungültig.": "The image dimensions are invalid.",
  "Das Bild ist zu klein. Bitte lade ein größeres, gut lesbares Foto hoch.":
    "The image is too small. Please upload a larger, clearly legible photo.",
  "Das Bild ist nach der Verarbeitung noch größer als {n} MB.":
    "The image is still larger than {n} MB after processing.",
  "Das Bild konnte nicht verarbeitet werden.":
    "The image couldn't be processed.",
  "Upload fehlgeschlagen.": "Upload failed.",
  "Upload fehlgeschlagen ({label}).": "Upload failed ({label}).",
  "Bitte wähle ein anderes Bild ({label}). {message}":
    "Please choose a different image ({label}). {message}",
  "Auf der Kopie sind nicht benötigte Angaben sichtbar (z. B. Ausweisnummer, Seriennummer, CAN oder Unterschrift). Bitte schwärze sie dauerhaft und lade die Bilder erneut hoch.":
    "The copy shows details that aren't needed (e.g. ID number, serial number, CAN or signature). Please black them out permanently and upload the images again.",
  "Auf der Kopie sind nicht benötigte Angaben sichtbar (z. B. Ausweisnummer, Seriennummer, CAN, Lichtbild oder Unterschrift). Bitte schwärze sie dauerhaft und lade die Kopie erneut hoch.":
    "The copy shows details that aren't needed (e.g. ID number, serial number, CAN, photo or signature). Please black them out permanently and upload the copy again.",
  "Das Geburtsdatum ist ungültig.": "The date of birth is invalid.",
  "Der Ausweis ist abgelaufen.": "The ID has expired.",
  "Der Name auf dem Ausweis passt nicht zum Profil („{name}“).":
    "The name on the ID doesn't match the profile (“{name}”).",
  "Das Geburtsdatum weicht vom Profil ab.":
    "The date of birth differs from the profile.",
  "Die Person ist noch nicht 18.": "The person isn't 18 yet.",
  "Die Person ist nicht zwischen 13 und 17 Jahre alt.":
    "The person isn't between 13 and 17 years old.",

  // Jugendliche und Eltern
  "Du hast zu viele Einladungen verschickt. Bitte versuche es später erneut.":
    "You've sent too many invitations. Please try again later.",
  "Diese Tätigkeit wird Jugendlichen nicht vermittelt: Baumpflege bedeutet Klettern, Sägen und Arbeiten in der Höhe.":
    "This activity isn't offered to teens: tree care means climbing, sawing and working at height.",
  "Diese Tätigkeit ist für Jugendliche nicht möglich: Baumpflege (Klettern, Sägen, Arbeiten in der Höhe) wird Jugendlichen nicht vermittelt.":
    "This activity isn't possible for teens: tree care (climbing, sawing, working at height) isn't offered to teens.",
  "Diese Tätigkeit ist für Jugendliche nicht möglich: Es werden nur leichte, geeignete und ungefährliche Tätigkeiten vermittelt.":
    "This activity isn't possible for teens: only light, suitable and safe activities are offered.",
  "Diese Tätigkeit ist für Jugendliche nur ohne sehr gefährliche Geräte (z. B. Motor-/Kettensäge, Benzin- oder Stangenheckenschere, Bagger) und ohne Leiter oder Gerüst möglich.":
    "This activity is only possible for teens without very dangerous equipment (e.g. power saw or chainsaw, petrol or pole hedge trimmer, excavator) and without a ladder or scaffolding.",
  "Heckenschnitt ist für Jugendliche nur ohne sehr gefährliche Geräte (z. B. Motor-/Kettensäge, Benzin- oder Stangenheckenschere) und ohne Leiter bei niedrigen Hecken möglich.":
    "Hedge trimming is only possible for teens without very dangerous equipment (e.g. power saw or chainsaw, petrol or pole hedge trimmer) and without a ladder, for low hedges.",
  "Für Jugendliche nicht möglich: In Titel oder Beschreibung steht ein gefährliches Gerät, eine Leiter oder ein Gerüst oder ein chemisches Mittel.":
    "Not possible for teens: the title or description mentions dangerous equipment, a ladder or scaffolding, or a chemical product.",
  "Rasenmähen ist erst ab {n} Jahren möglich, weil Rasenmäher Maschinen sind. Das gilt auch mit Zustimmung der Eltern.":
    "Lawn mowing is only possible from age {n} because lawn mowers are machines. This also applies with parental consent.",
  "Arbeiten mit Akku-, Elektro- oder Motorgeräten sind erst ab {n} Jahren möglich. Mit Handwerkzeug, zum Beispiel einer Handschere, geht es.":
    "Work with battery, electric or motorized equipment is only possible from age {n}. It's fine with hand tools, for example hand shears.",
  "Jugendliche dürfen sonntags nicht arbeiten.":
    "Teens may not work on Sundays.",
  "Jugendliche dürfen an gesetzlichen Feiertagen nicht arbeiten ({holiday}).":
    "Teens may not work on public holidays ({holiday}).",
  "Jugendliche dürfen an gesetzlichen Feiertagen nicht arbeiten.":
    "Teens may not work on public holidays.",
  "Jugendliche dürfen höchstens 2 Stunden pro Tag arbeiten.":
    "Teens may work at most 2 hours a day.",
  "Jugendliche dürfen höchstens an 5 Tagen pro Woche arbeiten.":
    "Teens may work on at most 5 days a week.",
  "Jugendliche dürfen nur zwischen 08:00 und 18:00 Uhr arbeiten.":
    "Teens may only work between 08:00 and 18:00.",
  "Jugendliche dürfen nur zwischen 08:00 und 18:00 Uhr arbeiten – der Auftrag kann jetzt nicht gestartet werden.":
    "Teens may only work between 08:00 and 18:00 – the job can't be started now.",
  "An diesem Tag hat der Jugendliche schon Aufträge – höchstens 2 Stunden pro Tag sind erlaubt.":
    "The teen already has jobs on this day – at most 2 hours a day are allowed.",
  "Aufträge für Jugendliche sind zurzeit nicht möglich.":
    "Jobs for teens aren't possible at the moment.",
  "Für Jugendliche muss ein fester Termin (zwischen 08:00 und 18:00 Uhr) feststehen.":
    "For teens, a fixed appointment (between 08:00 and 18:00) has to be set.",
  "Für Jugendliche ist die Freigabe der Eltern für diesen Auftrag nötig.":
    "For teens, the parents have to approve this job.",
  "Für Jugendliche ist die Freigabe der Eltern für dieses Angebot nötig.":
    "For teens, the parents have to approve this listing.",
  "Für Jugendliche ist zuerst die Zustimmung der Eltern zum Konto nötig.":
    "For teens, the parents first have to agree to the account.",
  "Für Aufträge mit Jugendlichen muss sich der Auftraggeber einmal persönlich beim GreenMatch-Team ausweisen (kurzes Videogespräch oder vor Ort). Das ist noch offen.":
    "For jobs with teens, the customer has to show their ID to the GreenMatch team once in person (short video call or on site). This is still open.",
  "Ein Gebot eines Jugendlichen kann nicht geändert werden. Bitte ein neues Gebot mit Freigabe der Eltern abgeben.":
    "A teen's bid can't be changed. Please place a new bid with the parents' approval.",
  "Ein laufender Auftrag eines Jugendlichen kann nicht mehr geändert werden. Bitte brich ihn ab und erstelle einen neuen.":
    "A teen's job in progress can no longer be changed. Please stop it and create a new one.",
  "Dein Profil ist noch nicht freigeschaltet. Es fehlen Eltern-Konto oder Einwilligung.":
    "Your profile isn't activated yet. The parent account or consent is missing.",
  Neujahr: "New Year's Day",
  "Heilige Drei Könige": "Epiphany",
  "Tag der Arbeit": "Labour Day",
  "Tag der Deutschen Einheit": "German Unity Day",
  Allerheiligen: "All Saints' Day",
  "1. Weihnachtstag": "Christmas Day",
  "2. Weihnachtstag": "Boxing Day",
  Karfreitag: "Good Friday",
  Ostermontag: "Easter Monday",
  "Christi Himmelfahrt": "Ascension Day",
  Pfingstmontag: "Whit Monday",
  Fronleichnam: "Corpus Christi",
  "Der Helfer ist minderjährig: Wir haben die Eltern um Freigabe gebeten. Der Auftrag startet, sobald sie zustimmen.":
    "The helper is a minor: we've asked the parents for approval. The job starts as soon as they agree.",
  "Der Helfer ist minderjährig. Sobald Termin und Ort feststehen, bitten wir die Eltern um Freigabe.":
    "The helper is a minor. As soon as the appointment and place are set, we'll ask the parents for approval.",
  "Die Eltern des minderjährigen Helfers wurden bereits um Freigabe gebeten.":
    "The minor helper's parents have already been asked for approval.",
  "Der Helfer ist minderjährig. Die Freigabe der Eltern steht noch aus.":
    "The helper is a minor. The parents' approval is still pending.",
  "Zuerst musst du dich verifizieren (Profil → Verifizierung).":
    "You have to verify yourself first (Profile → Verification).",
  "Dir fehlt noch ein Eltern-Konto. Deine Eltern müssen es anlegen (Profil → Verifizierung), bevor du Aufträge annehmen kannst.":
    "You still need a parent account. Your parents have to set it up (Profile → Verification) before you can accept jobs.",
  "Dir fehlt noch ein Eltern-Konto. Deine Eltern müssen es anlegen (Profil → Verifizierung).":
    "You still need a parent account. Your parents have to set it up (Profile → Verification).",
  "Deine Eltern haben dein Konto pausiert. Bitte sprich mit ihnen.":
    "Your parents have paused your account. Please talk to them.",
  "Deine Eltern wurden schon gefragt. Sobald sie diesen Auftrag in ihrem Eltern-Konto freigeben, kannst du ihn annehmen.":
    "Your parents have already been asked. As soon as they approve this job in their parent account, you can accept it.",
  "Für die Freigabe deiner Eltern muss der Termin (Datum und Uhrzeit) feststehen. Bitte klärt ihn mit dem Auftraggeber.":
    "For your parents' approval, the appointment (date and time) has to be set. Please arrange it with the customer.",
  "Für die Freigabe deiner Eltern muss der Ort (Adresse oder PLZ) feststehen. Bitte klärt ihn mit dem Auftraggeber.":
    "For your parents' approval, the place (address or postal code) has to be set. Please arrange it with the customer.",
  "Es ist keine E-Mail-Adresse deiner Eltern hinterlegt.":
    "No email address of your parents is on file.",
  "Wir haben deine Eltern per E-Mail um Freigabe für diesen Auftrag gebeten ({email}). Sobald sie im Eltern-Konto zustimmen, kannst du ihn annehmen.":
    "We've asked your parents by email to approve this job ({email}). As soon as they agree in the parent account, you can accept it.",
  "Deine Eltern wurden schon gefragt. Sobald sie dein Angebot in ihrem Eltern-Konto freigeben, wird es veröffentlicht.":
    "Your parents have already been asked. As soon as they approve your listing in their parent account, it will be published.",
  "Wir haben deine Eltern per E-Mail um Freigabe gebeten ({email}). Dein Angebot wird veröffentlicht, sobald sie im Eltern-Konto zustimmen.":
    "We've asked your parents by email for approval ({email}). Your listing will be published as soon as they agree in the parent account.",
  "Deine Eltern wurden für dieses Gebot schon gefragt. Sobald sie im Eltern-Konto zustimmen, wird es abgegeben.":
    "Your parents have already been asked about this bid. As soon as they agree in the parent account, it will be placed.",
  "Dein Gebot ist noch nicht abgegeben: Wir haben deine Eltern per E-Mail um Freigabe gebeten ({email}). Sobald sie im Eltern-Konto zustimmen, wird es abgegeben.":
    "Your bid hasn't been placed yet: we've asked your parents by email for approval ({email}). As soon as they agree in the parent account, it will be placed.",
  "Dauerfreigabe: Sie haben diesem Auftraggeber dauerhaft erlaubt, Aufträge für Ihr Kind zu vergeben.":
    "Standing approval: you've permanently allowed this customer to give your child jobs.",
  "Sie haben für diesen Auftrag festgelegt, dass Sie nicht mehr gefragt werden möchten.":
    "You've set that you don't want to be asked again for this job.",
  "Der Auftrag entspricht dem Stand Ihrer ersten Freigabe (keine Verhandlung, nichts geändert).":
    "The job matches your first approval (no negotiation, nothing changed).",
  "Sie haben diesen Auftrag schon freigegeben; das neue Gebot gehört zur selben Verhandlung.":
    "You've already approved this job; the new bid belongs to the same negotiation.",

  // Benachrichtigungen
  "Neue Buchungsanfrage": "New booking request",
  "Ein Kunde möchte dich für „{title}“ buchen.":
    "A customer would like to book you for “{title}”.",
  "Ein Kunde möchte „{title}“ bei dir buchen ({when}). Bitte bestätige oder lehne die Anfrage ab.":
    "A customer would like to book “{title}” with you ({when}). Please confirm or decline the request.",
  "Termin vorgeschlagen": "Appointment suggested",
  "„{title}“: {when}. Passt das nicht, melde dich bitte im Chat.":
    "“{title}”: {when}. If that doesn't suit you, please get in touch in the chat.",
  "Der Auftraggeber hat bestätigt, dass er dich bezahlt hat. Stimmt das nicht, melde dich bitte bei uns.":
    "The customer has confirmed that they've paid you. If that's not right, please contact us.",
  "Auftrag abgeschlossen": "Job completed",
  "„{title}“ wurde als abgeschlossen markiert.":
    "“{title}” has been marked as completed.",
  "„{title}“ wurde als abgeschlossen markiert. {payout}":
    "“{title}” has been marked as completed. {payout}",
  "Auftrag zurückgezogen": "Job withdrawn",
  "„{title}“ wurde vom Auftraggeber zurückgezogen.":
    "The customer has withdrawn “{title}”.",
  "Auftrag storniert": "Job cancelled",
  "„{title}“ wurde storniert. Grund: {reason}":
    "“{title}” has been cancelled. Reason: {reason}",
  "Vom Auftraggeber zurückgezogen": "Withdrawn by the customer",
  "Auftrag abgebrochen": "Job stopped",
  "„{title}“ wurde aus Sicherheitsgründen abgebrochen.":
    "“{title}” has been stopped for safety reasons.",
  "Neue Nachricht von {name}": "New message from {name}",
  "Neue Nachricht erhalten": "New message received",
  "Neue Nachricht": "New message",
  "{name} hat dir geschrieben.": "{name} wrote to you.",
  "Ein Nutzer": "A user",
  "einem Nutzer": "a user",
  "Neues Gebot erhalten": "New bid received",
  "{name} hat {amount} für „{title}“ geboten.":
    "{name} bid {amount} for “{title}”.",
  "Ein Helfer": "A helper",
  "Der Auftrag wurde anderweitig vergeben": "The job was given to someone else",
  "Für „{title}“ hat sich der Auftraggeber für ein anderes Gebot entschieden.":
    "For “{title}” the customer chose a different bid.",
  "Du hast ein Gegenangebot erhalten": "You've received a counteroffer",
  "Der Kunde hat dir für „{title}“ ein Gegenangebot von {amount} gemacht (dein Gebot: {bid}). Du kannst es annehmen, ein neues Gebot abgeben oder ablehnen.":
    "The customer made you a counteroffer of {amount} for “{title}” (your bid: {bid}). You can accept it, place a new bid or decline.",
  "Dein Gebot wurde angenommen": "Your bid was accepted",
  "Dein Gebot ({bid}) für „{title}“ wurde angenommen. Bitte bestätige den Auftrag unter „Meine Aufträge“.":
    "Your bid ({bid}) for “{title}” was accepted. Please confirm the job under “My jobs”.",
  "Der Helfer hat dein Gegenangebot angenommen":
    "The helper accepted your counteroffer",
  "Der Helfer hat dein Gegenangebot von {amount} für „{title}“ angenommen. Bitte lege den Termin fest.":
    "The helper accepted your counteroffer of {amount} for “{title}”. Please set the appointment.",
  "Neues Gebot für deinen Auftrag": "New bid for your job",
  "Der Helfer hat dir für „{title}“ ein neues Gebot von {amount} gemacht.":
    "The helper made you a new bid of {amount} for “{title}”.",
  "Dein Gebot wurde abgelehnt": "Your bid was declined",
  "Ein Helfer hat sein Gebot zurückgezogen": "A helper withdrew their bid",
  "Dein Gebot für „{title}“ wurde abgelehnt.":
    "Your bid for “{title}” was declined.",
  "Ein Helfer hat sein Gebot für „{title}“ zurückgezogen.":
    "A helper withdrew their bid for “{title}”.",
  "Neuer Termin vorgeschlagen": "New appointment suggested",
  "Für „{title}“ wurde {when} vorgeschlagen. Du kannst annehmen oder ablehnen. Bis dahin gilt der bisherige Termin.":
    "{when} was suggested for “{title}”. You can accept or decline. Until then the current appointment applies.",
  "Neuer Termin angenommen": "New appointment accepted",
  "Neuer Termin abgelehnt": "New appointment declined",
  "„{title}“ findet jetzt am {when} statt.":
    "“{title}” now takes place on {when}.",
  "Dein Vorschlag für „{title}“ wurde abgelehnt. Es bleibt beim bisherigen Termin.":
    "Your suggestion for “{title}” was declined. The current appointment stays.",
  "Du hast die Auktion gewonnen": "You won the auction",
  "Dein Gebot von {amount} für „{title}“ war das höchste. Schlage jetzt einen Termin vor.":
    "Your bid of {amount} for “{title}” was the highest. Now suggest an appointment.",
  "Deine Auktion ist beendet": "Your auction has ended",
  "„{title}“ ging für {amount} weg. Bitte bestätige den Auftrag.":
    "“{title}” went for {amount}. Please confirm the job.",
  "Für „{title}“ wurde dein Mindestpreis nicht erreicht. Du kannst das Angebot neu einstellen.":
    "Your reserve price wasn't reached for “{title}”. You can list it again.",
  "Für „{title}“ gab es kein gültiges Gebot. Du kannst das Angebot neu einstellen.":
    "There was no valid bid for “{title}”. You can list it again.",
  "Neuer Preisvorschlag": "New price offer",
  "Jemand schlägt dir {amount} für „{title}“ vor.":
    "Someone offers you {amount} for “{title}”.",
  "Gegenangebot erhalten": "Counteroffer received",
  "Für „{title}“ bietet dir der Helfer {amount} an. Du kannst annehmen oder absagen.":
    "The helper offers you {amount} for “{title}”. You can accept or decline.",
  "Preisvorschlag zurückgezogen": "Price offer withdrawn",
  "Preisvorschlag abgelehnt": "Price offer declined",
  "Der Preisvorschlag für „{title}“ wurde zurückgezogen.":
    "The price offer for “{title}” was withdrawn.",
  "Dein Preisvorschlag für „{title}“ wurde leider abgelehnt.":
    "Unfortunately your price offer for “{title}” was declined.",
  "Gegenangebot angenommen": "Counteroffer accepted",
  "Preisvorschlag angenommen": "Price offer accepted",
  "Dein Gegenangebot für „{title}“ wurde angenommen. Bitte bestätige den Auftrag.":
    "Your counteroffer for “{title}” was accepted. Please confirm the job.",
  "Dein Preisvorschlag für „{title}“ wurde angenommen. Schlage jetzt einen Termin vor.":
    "Your price offer for “{title}” was accepted. Now suggest an appointment.",
  "Dein Angebot wurde gebucht": "Your listing was booked",
  "„{title}“ wurde zum Sofortpreis gebucht. Bitte bestätige den Auftrag.":
    "“{title}” was booked at the buy-now price. Please confirm the job.",
  "Buchung bestätigt": "Booking confirmed",
  "Buchungsanfrage abgelehnt": "Booking request declined",
  "Deine Buchungsanfrage für „{title}“ wurde bestätigt.":
    "Your booking request for “{title}” was confirmed.",
  "Deine Buchungsanfrage für „{title}“ wurde leider abgelehnt.":
    "Unfortunately your booking request for “{title}” was declined.",
  "Ausweisprüfung nicht bestanden": "ID check not passed",
  "Eltern-Konto verknüpft": "Parent account linked",
  "Reiche jetzt die Unterlagen ein, falls noch nicht geschehen.":
    "Now submit the documents if you haven't done so yet.",
  "Konto pausiert": "Account paused",
  "Konto wieder aktiv": "Account active again",
  "Deine Eltern haben dein Konto pausiert.":
    "Your parents have paused your account.",
  "Du kannst wieder bieten.": "You can place bids again.",
  "Eltern-Konto getrennt": "Parent account unlinked",
  "Neue Aufträge sind gesperrt.": "New jobs are blocked.",
  "Helfer kann den Auftrag nicht übernehmen": "Helper can't take on the job",
  "„{title}“: keine Freigabe der Eltern. {next}":
    "“{title}”: no approval from the parents. {next}",
  "„{title}“: Der Helfer steht zurzeit nicht zur Verfügung. {next}":
    "“{title}”: The helper is currently unavailable. {next}",
  "Der Helfer steht zurzeit nicht zur Verfügung.":
    "The helper is currently unavailable.",
  "Der Auftrag findet nicht statt": "The job isn't happening",
  "„{title}“: Der Auftraggeber ist nicht mehr bei GreenMatch.":
    "“{title}”: The customer is no longer on GreenMatch.",
  "Dein Auftrag ist wieder offen, andere Helfer können dir ein Gebot machen.":
    "Your job is open again and other helpers can bid on it.",
  "Die Buchung wurde deshalb abgebrochen. Du kannst einen anderen Helfer buchen.":
    "The booking was therefore cancelled. You can book another helper.",
  "Die Eltern des Helfers haben den Auftrag nicht freigegeben.":
    "The helper's parents didn't approve the job.",
  "Eltern-Zustimmung erteilt": "Parental consent given",
  "Eltern-Zustimmung fehlt": "Parental consent missing",
  "Du bist freigeschaltet und kannst jetzt bieten.":
    "You're activated and can now place bids.",
  "Ohne Zustimmung kannst du keine Gebote abgeben.":
    "Without consent you can't place bids.",
  "Freigabe der Eltern erteilt": "Parents' approval given",
  "Keine Freigabe der Eltern": "No approval from the parents",
  "Deine Eltern haben {what} freigegeben": "Your parents approved {what}",
  "Deine Eltern haben die Freigabe für {what} zurückgezogen":
    "Your parents withdrew the approval for {what}",
  "Deine Eltern haben {what} nicht freigegeben":
    "Your parents didn't approve {what}",
  "dein Gebot": "your bid",
  "dein Angebot": "your listing",
  "Das Gebot für „{title}“ wurde abgegeben.":
    "The bid for “{title}” has been placed.",
  "„{title}“ ist jetzt veröffentlicht.": "“{title}” is now published.",
  "„{title}“ wurde nicht freigegeben. Sprich am besten mit deinen Eltern darüber.":
    "“{title}” wasn't approved. It's best to talk to your parents about it.",
  "„{title}“ wurde nicht mehr freigegeben. Sprich am besten mit deinen Eltern darüber.":
    "“{title}” is no longer approved. It's best to talk to your parents about it.",
  "Du kannst jetzt bieten.": "You can place bids now.",
  "Unterlagen nicht bestätigt": "Documents not confirmed",
  "Kein Grund angegeben": "No reason given",
  "Einwilligung deiner Eltern liegt vor":
    "Your parents have given their consent",
  "Dein Konto wurde eingeschränkt": "Your account has been restricted",
  "Ein Chat ist für dich gesperrt":
    "A chat is blocked for you",
  "Unser System hat automatisch eine Sperre gesetzt, weil du in einem Chat zehnmal private Kontaktdaten geschickt hast. Du kannst in diesem Chat und in Chats mit Jugendlichen nicht mehr schreiben. Das regelt Abschnitt 10 der Nutzungsbedingungen. Ein Mensch aus unserem Team prüft den Fall. Du kannst innerhalb von 6 Monaten kostenlos widersprechen.":
    "Our system automatically set a block because you sent private contact details ten times in one chat. You can no longer write in this chat or in chats with teens. This is covered by section 10 of the terms of use. A person on our team is reviewing the case. You can object free of charge within 6 months.",
  "Du kannst in diesem Chat nicht mehr schreiben, weil du hier zu oft Kontaktdaten geschickt hast.":
    "You can no longer write in this chat because you sent contact details here too often.",
  "Du kannst Jugendlichen derzeit nicht schreiben, weil du in einem anderen Chat zu oft Kontaktdaten geschickt hast.":
    "You can't write to teens for now because you sent contact details too often in another chat.",
  "Du kannst vorerst keine Nachrichten senden":
    "You can't send messages for now",
  "„{title}“ – {when}": "“{title}” – {when}",
  "Buchung: {title}": "Booking: {title}",
  "Termin wird noch abgestimmt · ca. {n} Minuten":
    "Appointment still being arranged · about {n} minutes",
  Auftrag: "Job",
  "„{plz}“ gehört nicht dazu.": "“{plz}” isn't part of it.",
  "Auftrag: {title}": "Job: {title}",
  "Angebot: {title}": "Listing: {title}",
  "Du bist verifiziert": "You're verified",
  "Ein Auftrag Ihres Kindes wurde storniert":
    "One of your child's jobs has been cancelled",
  "Ein Gebot Ihres Kindes wurde abgelehnt":
    "One of your child's bids has been declined",
  "Ihr Kind hat einen Auftrag storniert": "Your child has cancelled a job",
  "Ihr Kind hat eine Buchungsanfrage abgelehnt":
    "Your child has declined a booking request",
  "Ihr Kind hat ein Gebot zurückgezogen": "Your child has withdrawn a bid",
  "Ausweisprüfung: bitte noch einmal einreichen":
    "ID check: please submit again",
  "Verstoß gegen Jugendschutz-Regeln": "Breach of the youth protection rules",
  // Gespeicherte Werte der Leistungen, wie sie in „Buchungsanfrage: …“ stehen
  rasenmähen: "Lawn mowing",
  heckenschnitt: "Hedge trimming",
  unkraut: "Weeding",
  blumenbeete: "Flower bed care",
  laub: "Leaf removal",
  baumpflege: "Tree care",
  gartendesign: "Garden design / redesign",
  bewässerung: "Irrigation system",
  sonstiges: "Other",
  "GreenMatch wird gerade gewartet. Bitte versuche es in Kürze noch einmal.":
    "GreenMatch is currently being serviced. Please try again shortly.",
  "Das hat leider nicht geklappt. Bitte versuche es erneut.":
    "Unfortunately that didn't work. Please try again.",
  "RESEND_API_KEY fehlt in der Server-Umgebung (.env / Hosting). Ohne diesen Schlüssel werden keine E-Mails versendet.":
    "RESEND_API_KEY is missing in the server environment (.env / hosting). Without this key no emails are sent.",
  // Anmeldung und neues Passwort
  "Die beiden Passwörter sind nicht gleich.":
    "The two passwords don't match.",
  "Der Code stimmt nicht. Bitte nimm den Code, der gerade in der App steht.":
    "The code is wrong. Please use the one currently shown in the app.",
  "Der zweite Anmeldeschritt ist in Supabase ausgeschaltet. Bitte dort unter Authentication > Multi-Factor einschalten.":
    "The second sign-in step is turned off in Supabase. Please turn it on there under Authentication > Multi-Factor.",
  "Dieses Handy ist nicht mehr eingerichtet. Bitte lade die Seite neu.":
    "This phone is no longer set up. Please reload the page.",
  "E-Mail-Adresse oder Passwort stimmt nicht. Bitte versuche es noch einmal.":
    "The email address or password is wrong. Please try again.",
  "Bitte bestätige zuerst deine E-Mail-Adresse. Den Link findest du in deinem Postfach, vielleicht auch im Spam-Ordner.":
    "Please confirm your email address first. You'll find the link in your inbox, or perhaps in your spam folder.",
  "Für diese E-Mail-Adresse gibt es schon ein Konto. Bitte melde dich an oder setze dein Passwort zurück.":
    "There is already an account for this email address. Please sign in or reset your password.",
  "Bitte wähle ein anderes Passwort als bisher.":
    "Please choose a different password from your current one.",
  "Dieses Passwort ist zu unsicher. Nimm mindestens {n} Zeichen und nichts, was leicht zu erraten ist.":
    "This password isn't secure enough. Use at least {n} characters and nothing that is easy to guess.",
  "Die E-Mail ist schon unterwegs. Eine neue geht erst in etwa einer Minute.":
    "The email is already on its way. A new one can be sent in about a minute.",
  "Gerade gehen keine weiteren E-Mails raus. Nimm den Link aus der neuesten E-Mail, ältere Links gelten nicht mehr. Ist keine da, versuche es in einer Stunde noch einmal.":
    "No more emails can be sent right now. Use the link from the newest email, older links no longer work. If there is none, try again in an hour.",
  "Das waren sehr viele Versuche. Bitte warte ein paar Minuten.":
    "That was a lot of attempts. Please wait a few minutes.",
  "Bitte prüfe deine E-Mail-Adresse.":
    "Please check your email address.",
  "Der Link ist abgelaufen. Bitte fordere einen neuen an.":
    "The link has expired. Please request a new one.",
  "Die Anmeldung wurde abgebrochen.":
    "The sign-in was cancelled.",
  "Bitte bestätige zuerst die Sicherheitsprüfung.": "Please confirm the security check first.",
  "Die Sicherheitsprüfung ist abgelaufen. Bitte bestätige sie noch einmal.":
    "The security check has expired. Please confirm it again.",
  "Die Sicherheitsprüfung dauert gerade zu lange. Bitte versuche es noch einmal.":
    "The security check is taking too long. Please try again.",
  "Die Sicherheitsprüfung lädt nicht. Bitte prüfe deine Internetverbindung oder schalte einen Werbeblocker kurz aus.":
    "The security check isn't loading. Please check your internet connection or briefly turn off any ad blocker.",
  "Die Sicherheitsprüfung hat nicht geklappt. Bitte versuche es noch einmal.":
    "The security check didn't work. Please try again.",
  "Die Sicherheitsprüfung ist gerade nicht erreichbar. Bitte versuche es in ein paar Minuten noch einmal.":
    "The security check can't be reached right now. Please try again in a few minutes.",
  "Bitte setze hier kurz das Häkchen.": "Please tick the box here.",
  "Bitte lade zuerst die Sicherheitsprüfung neu.": "Please reload the security check first.",
  "Prüfung neu laden": "Reload the check",
  "Keine Verbindung. Bitte prüfe deine Internetverbindung und versuche es noch einmal.":
    "No connection. Please check your internet connection and try again.",
  "Bitte gib deinen Namen an.":
    "Please enter your name.",
  "Bitte wähle, ob du helfen oder Hilfe finden möchtest.":
    "Please choose whether you want to help or find help.",
};

const DE_WORDS: Record<string, string> = {
  Montag: "Monday",
  Dienstag: "Tuesday",
  Mittwoch: "Wednesday",
  Donnerstag: "Thursday",
  Freitag: "Friday",
  Samstag: "Saturday",
  Sonntag: "Sunday",
  "Mo.": "Mon",
  "Di.": "Tue",
  "Mi.": "Wed",
  "Do.": "Thu",
  "Fr.": "Fri",
  "Sa.": "Sat",
  "So.": "Sun",
  Januar: "January",
  Februar: "February",
  März: "March",
  April: "April",
  Mai: "May",
  Juni: "June",
  Juli: "July",
  August: "August",
  September: "September",
  Oktober: "October",
  November: "November",
  Dezember: "December",
  Jan: "Jan",
  Feb: "Feb",
  Mär: "Mar",
  Apr: "Apr",
  Jun: "Jun",
  Jul: "Jul",
  Aug: "Aug",
  Sep: "Sep",
  Okt: "Oct",
  Nov: "Nov",
  Dez: "Dec",
  heute: "today",
  morgen: "tomorrow",
  am: "on",
  um: "at",
  "ca.": "about",
  "Std.": "hrs",
  "Min.": "min",
  Minuten: "minutes",
  Stunden: "hours",
};
const WORD_LIST = Object.keys(DE_WORDS)
  .sort((a, b) => b.length - a.length)
  .map((w) => w.replace(".", "\\."))
  .join("|");
const WORD_RE = new RegExp(
  `(?<![A-Za-zÄÖÜäöüß])(?:${WORD_LIST})(?![A-Za-zÄÖÜäöüß])`,
  "g",
);
const FORMAT_ONLY_RE = new RegExp(
  `^(?:(?:${WORD_LIST}|Uhr)(?![A-Za-zÄÖÜäöüß])|[\\d\\s.,:()€·–-])+$`,
);

/** Deutsch formatierte Beträge, Tage und Uhrzeiten auf Englisch. null, wenn der Text noch etwas anderes enthält. */
function translateFormat(text: string): string | null {
  if (!FORMAT_ONLY_RE.test(text)) return null;
  return text
    .replace(
      /(\d{1,3}(?:\.\d{3})+|\d+)(,\d{2})?\s€/g,
      (_, whole: string, cents?: string) =>
        `€${Number(whole.replace(/\./g, "")).toLocaleString("en-GB")}${cents ? cents.replace(",", ".") : ""}`,
    )
    .replace(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g, "$1/$2/$3")
    .replace(/\b(\d{1,2})\.(\d{1,2})\.(?!\d)/g, "$1/$2")
    .replace(/\b(\d{1,2})\.(?=\s[A-ZÄÖÜ])/g, "$1")
    .replace(/\b1 Std\./g, "1 hr")
    .replace(WORD_RE, (w) => DE_WORDS[w])
    .replace(/\s?Uhr/g, "");
}

type Template = { re: RegExp; names: string[]; en: string; size: number };
let index: { exact: Map<string, string>; templates: Template[] } | null = null;

/** Nachschlagewerk Deutsch -> Englisch; wird erst gebaut, wenn jemand auf Englisch stellt. */
function lookup() {
  if (index) return index;
  const exact = new Map<string, string>();
  const templates: Template[] = [];
  for (const [de, en] of Object.entries(MESSAGES_EN)) {
    if (!/\{\w+\}/.test(de)) {
      exact.set(de, en);
      continue;
    }
    const names: string[] = [];
    const source = de
      .split(/(\{\w+\})/)
      .map((part) => {
        const name = part.match(/^\{(\w+)\}$/)?.[1];
        if (!name) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        names.push(name);
        return "(.+?)";
      })
      .join("");
    templates.push({
      re: new RegExp(`^${source}$`, "s"),
      names,
      en,
      size: de.replace(/\{\w+\}/g, "").length,
    });
  }
  // Die genaueste Vorlage zuerst
  templates.sort((a, b) => b.size - a.size);
  // Texte der Oberfläche, die der Server wortgleich benutzt
  for (const [key, de] of Object.entries(appDe)) {
    if (!exact.has(de) && !/\{\w+\}/.test(de)) exact.set(de, appEn[key]);
  }
  index = { exact, templates };
  return index;
}

function find(text: string): string | null {
  const { exact, templates } = lookup();
  const hit = exact.get(text) ?? translateFormat(text);
  if (hit !== null && hit !== undefined) return hit;
  for (const { re, names, en } of templates) {
    const m = re.exec(text);
    if (!m) continue;
    // Eingesetzte Namen sind Eingaben von Menschen und bleiben, wie sie sind.
    return fillText(
      en,
      Object.fromEntries(
        names.map((n, i) => [n, n === "name" ? m[i + 1] : toEnglish(m[i + 1])]),
      ),
    );
  }
  return null;
}

function toEnglish(text: string): string {
  const whole = find(text);
  if (whole !== null) return whole;
  // Der Server fasst mehrere Meldungen zu einem Text zusammen: Satz für Satz, längste bekannte Folge zuerst.
  const parts = text.split(/(?<=[.!?“])\s+/);
  if (parts.length < 2) return text;
  const out: string[] = [];
  let known = false;
  for (let i = 0; i < parts.length;) {
    let next = i + 1;
    let piece = parts[i];
    for (let j = parts.length; j > i; j--) {
      if (j - i === parts.length) continue;
      const hit = find(parts.slice(i, j).join(" "));
      if (hit === null) continue;
      piece = hit;
      next = j;
      known = true;
      break;
    }
    out.push(piece);
    i = next;
  }
  return known ? out.join(" ") : text;
}

/** Deutsche Meldung in der gewählten Sprache. Unbekannte Texte (z. B. Eingaben von Menschen) bleiben unverändert. */
export function translateMessage(message: string, locale: "de" | "en"): string {
  return locale === "en" && message ? toEnglish(message) : message;
}
