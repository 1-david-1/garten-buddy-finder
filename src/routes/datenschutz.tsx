import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage } from "@/components/public-page";
import { OPERATOR, operatorField } from "@/lib/operator";

/**
 * Datenschutzerklärung (öffentlich, ohne Login).
 * ENTWURF auf Basis des tatsächlichen Datenflusses der App. Vor dem öffentlichen Start:
 *  - Betreiberangaben und Server-Region in src/lib/operator.ts eintragen,
 *  - Verträge zur Auftragsverarbeitung mit Supabase, Cloudflare und Resend abschließen (der Text setzt sie voraus),
 *  - anwaltlich bzw. durch einen Datenschutzbeauftragten prüfen lassen,
 *  - bei Änderungen am Datenfluss (neue Dienstleister, Analyse-Tools, Zahlungen) aktualisieren.
 */
export const Route = createFileRoute("/datenschutz")({
  head: () => ({
    meta: [
      { title: "Datenschutzerklärung · GreenMatch" },
      {
        name: "description",
        content:
          "Welche Daten GreenMatch verarbeitet, wozu, wie lange und welche Rechte Sie haben. Inklusive Ausweisprüfung und Jugendschutz.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <PublicPage title="Datenschutzerklärung">
      <p className="text-sm text-muted-foreground">Stand: 1. Januar 2027</p>

      <h2 className="pt-2 font-brand text-2xl">1. Verantwortlicher</h2>
      <p>
        Verantwortlich für die Datenverarbeitung auf GreenMatch ist{" "}
        {operatorField(OPERATOR.name, "Name")}, {operatorField(OPERATOR.street, "Straße und Hausnummer")},{" "}
        {operatorField(OPERATOR.city, "PLZ und Ort")}.
        Kontakt:{" "}
        <a href="mailto:david@inbox-elevate.de" className="text-primary underline">
          david@inbox-elevate.de
        </a>
        . Dieses Projekt verfolgt derzeit ausschließlich ideelle Zwecke, die Nutzung ist kostenlos.
      </p>

      <h2 className="pt-2 font-brand text-2xl">2. Welche Daten wir verarbeiten</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Konto und Profil:</strong> E-Mail-Adresse, Passwort (nur als geschützter Hash), Name, gewählte Rolle,
          Ort, Postleitzahl, Profiltext, bei Profis Firmenname und USt-IdNr.
        </li>
        <li>
          <strong>Gespeicherte Adresse (freiwillig):</strong> Auftraggeber können Straße, Hausnummer, Postleitzahl und
          Stadtteil speichern, damit neue Aufträge schon ausgefüllt sind. Sie liegt getrennt vom Profil, andere Nutzer
          sehen sie dort nicht. Im Profil können Sie sie jederzeit ändern oder löschen.
        </li>
        <li>
          <strong>Jugendliche und Eltern:</strong> Geburtsdatum und E-Mail der Eltern (in einem getrennten, geschützten
          Bereich), Einverständniserklärung, Eltern-Konto, Freigaben je Auftrag.
        </li>
        <li>
          <strong>Ausweisprüfung:</strong> das geschwärzte Bild der Ausweis-Vorderseite und, nur bei Auftraggebern und
          Eltern und nur freiwillig, ein Foto Ihres Gesichts (beides nur für die Prüfung), Prüfergebnis,
          Prüfdatum, Prüfverfahren und die Version der erteilten Einwilligung.
        </li>
        <li>
          <strong>Nutzung der Plattform:</strong> Aufträge, Gebote, Buchungen, Chat-Nachrichten, Bewertungen, Meldungen
          und Benachrichtigungen.
        </li>
        <li>
          <strong>Nachweise:</strong> welchen Bedingungen und Regeln Sie wann in welcher Fassung zugestimmt haben.
        </li>
        <li>
          <strong>Technische Daten:</strong> IP-Adresse, Zeitpunkt und Browser-Angaben in den Server-Protokollen des
          Hosters.
        </li>
      </ul>

      <h2 className="pt-2 font-brand text-2xl">3. Zwecke und Rechtsgrundlagen</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Bereitstellung der Plattform und Vermittlung von Aufträgen: Art. 6 Abs. 1 lit. b DSGVO.</li>
        <li>
          Ausweisprüfung: Ihre Einwilligung, Art. 6 Abs. 1 lit. a DSGVO und § 20 Abs. 2 PAuswG. Sie ist freiwillig: Wer kein
          Bild hochladen möchte, kann den Ausweis im Videogespräch oder vor Ort zeigen.
        </li>
        <li>
          Nutzung durch Jugendliche: Einwilligung der Erziehungsberechtigten, Art. 6 Abs. 1 lit. a und Art. 8 DSGVO.
        </li>
        <li>
          Sicherheit, Missbrauchsabwehr, Melden und Sperren: Art. 6 Abs. 1 lit. f DSGVO. Unser Interesse ist der Schutz aller
          Beteiligten, vor allem Minderjähriger.
        </li>
        <li>
          Nachweis von Zustimmungen und Abwehr von Rechtsansprüchen: Art. 6 Abs. 1 lit. f und Art. 17 Abs. 3 lit. e DSGVO.
        </li>
        <li>
          Benachrichtigungen per E-Mail zu Ihren Aufträgen: Art. 6 Abs. 1 lit. b DSGVO. Einstellungen dazu finden Sie in
          Ihrem Profil.
        </li>
        <li>Vertrauens-Schild und Rückfrage zur App: Art. 6 Abs. 1 lit. f DSGVO, siehe Abschnitt 5.</li>
      </ul>

      <h2 className="pt-2 font-brand text-2xl">4. Ausweisprüfung</h2>
      <p>
        Alle Nutzer weisen sich mit dem eigenen Ausweis aus, bei Jugendlichen zusätzlich ein Elternteil im eigenen
        Eltern-Konto. Benötigt werden nur Name, Geburtsdatum und Gültigkeit auf der Vorderseite. Alles andere schwärzen Sie
        vor dem Hochladen direkt im Browser. Dort wird das Bild auch neu erzeugt (Standort- und Zusatzdaten fallen weg) und
        als Kopie gekennzeichnet. Das Original wird nicht übertragen. Ein Mensch aus unserem Team prüft das Bild, eine
        automatische Gesichtserkennung findet nicht statt.
      </p>
      <p>
        Nach der Entscheidung löschen wir das Bild, spätestens 14 Tage nach dem Hochladen, auch wenn noch nicht geprüft wurde.
        Gespeichert bleiben nur Ergebnis, Prüfdatum, Prüfverfahren und die Fassung Ihrer Einwilligung. Sie können die
        Einwilligung jederzeit mit Wirkung für die Zukunft widerrufen.
      </p>
      <p>
        <strong>Fingerabdruck gegen Doppelkonten:</strong> Aus Name und Geburtsdatum berechnen wir mit einem geheimen Schlüssel
        eine Prüfsumme. Aus ihr lassen sich die Angaben nicht ablesen. Sie zeigt nur, ob dieselbe Person schon ein geprüftes
        Konto hat oder gesperrt wurde. Wir löschen sie mit Ihrem Konto, bei gesperrten Personen am Ende des dritten
        Jahres danach. Grundlage ist unser berechtigtes Interesse am Schutz der Nutzer, vor allem Minderjähriger (Art. 6 Abs. 1
        lit. f DSGVO).
      </p>
      <p>
        <strong>Gesichtsbild (freiwillig):</strong> Auftraggeber und Eltern können bei der Ausweisprüfung ein Foto ihres
        Gesichts mitschicken. Das Lichtbild auf dem Ausweis bleibt dann sichtbar, und ein Mensch aus unserem Team vergleicht
        beide Bilder. Wir werten das Gesicht nicht mit Technik aus und erzeugen daraus keine biometrischen Merkmale. Grundlage
        ist Ihre gesonderte Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Für das Foto gelten dieselben Regeln wie für die
        Ausweiskopie: privater Speicher, protokollierter Zugriff, Löschung nach der Entscheidung, spätestens nach 14 Tagen.
        Von Jugendlichen verlangen wir kein Gesichtsbild.
      </p>
      <p>
        <strong>Persönlicher Abgleich:</strong> Eltern und Auftraggeber von Jugendlichen zeigen den Ausweis einmal im
        Videogespräch oder vor Ort. Das entfällt, wenn ihr Gesichtsbild eindeutig zum Ausweis passt. Wir zeichnen nichts auf
        und speichern nur, dass und wann der Abgleich stattfand. Jeder Zugriff unseres Teams auf eine Ausweiskopie oder ein
        Gesichtsbild wird protokolliert.
      </p>

      <h2 className="pt-2 font-brand text-2xl">5. Vertrauens-Schild und Rückfrage zur App</h2>
      <p>
        <strong>Wozu das Schild da ist:</strong> Es soll das Vertrauen zwischen Auftraggebern und Helfern stärken, auch wenn
        noch niemand eine Bewertung geschrieben hat. Dafür verwenden wir nur die nötigsten Daten. Im Kern geht es darum, ob
        zugesagte Aufträge erledigt, abgesagt oder nicht eingehalten wurden. Diese Daten entstehen bei der Nutzung ohnehin,
        zusätzliche Angaben fragen wir dafür nicht ab.
      </p>
      <p>In das Schild eines Helfers fließt nur ein:</p>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>wie viele Aufträge erledigt und wie viele in den letzten 12 Monaten vom Helfer selbst abgesagt wurden,</li>
        <li>für wie viele verschiedene Auftraggeber die erledigten Aufträge waren,</li>
        <li>wie viele Auftraggeber in den letzten 12 Monaten gemeldet haben, dass der Helfer nicht gekommen ist,</li>
        <li>ob das Konto geprüft und nicht gesperrt oder eingeschränkt ist,</li>
        <li>der Bewertungsschnitt, sobald es mindestens drei Bewertungen gibt.</li>
      </ul>
      <p>
        Chat-Nachrichten, Alter, Wohnort und Pausen spielen keine Rolle. Andere Absagen durch Auftraggeber, Absagen durch
        Eltern und Abbrüche aus Sicherheitsgründen zählen nicht gegen den Helfer. Den Grund einer Absage werten wir nur
        daraufhin aus, ob es ein solcher Sicherheitsabbruch war oder ob der Helfer nicht gekommen sein soll.
      </p>
      <p>
        Eine einzelne Absage oder Meldung in 12 Monaten bleibt ohne Folgen für das Schild. Helfer sehen im eigenen Profil,
        ob eine Meldung vorliegt. Ist sie falsch, schreiben Sie uns, dann prüfen und berichtigen wir sie.
      </p>
      <p>
        Die App berechnet das Schild automatisch, wenn es angezeigt wird, und speichert es nicht dauerhaft. Andere sehen nur
        „Neu dabei“, „Verlässlich“ oder „Sehr verlässlich“. Wie es zustande kommt, sieht im Profil nur der Helfer selbst.
        Fehlt das Schild, steht dort kein Hinweis darauf. Es ändert weder die Reihenfolge in der Suche noch, welche Aufträge
        jemand annehmen darf. Bei Jugendlichen sehen es nur angemeldete Nutzer.
      </p>
      <p>
        <strong>Rückfrage zur App:</strong> Nach einigen erledigten Aufträgen fragen wir, wie Sie mit der App zurechtkommen.
        Die Antwort ist freiwillig und hilft uns, GreenMatch zu verbessern. Gespeichert werden nur Ihre Auswahl, Ihr
        Kommentar, falls Sie einen schreiben, das Datum und ob Sie Helfer oder Auftraggeber sind. Name und Konto speichern
        wir nicht dazu. Bitte schreiben Sie deshalb auch keine Namen oder Adressen in den Kommentar. Eine einzelne Antwort
        können wir später in der Regel nicht mehr Ihnen zuordnen. Gegen Missbrauch merken wir uns getrennt davon für kurze
        Zeit, wie oft ein Konto geantwortet hat.
      </p>
      <p>
        Grundlage ist unser berechtigtes Interesse an einem vertrauenswürdigen Marktplatz und an einer App, die gut
        funktioniert (Art. 6 Abs. 1 lit. f DSGVO). Sie können dem widersprechen, siehe Abschnitt 11.
      </p>

      <h2 className="pt-2 font-brand text-2xl">6. Dienstleister und Empfänger</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Supabase:</strong> Datenbank, Anmeldung und Dateispeicher. Server-Region:{" "}
          {operatorField(OPERATOR.databaseRegion, "Server-Region")}.
        </li>
        <li>
          <strong>Cloudflare:</strong> Hosting und Auslieferung der Website. Beim Anmelden, Registrieren und Zurücksetzen des
          Passworts prüft Cloudflare Turnstile außerdem, ob ein Mensch das Formular ausfüllt. Dafür verarbeitet Cloudflare
          unter anderem die IP-Adresse und technische Angaben zu Browser und Gerät. Grundlage ist unser berechtigtes Interesse
          am Schutz vor automatischen Anmeldungen und Missbrauch (Art. 6 Abs. 1 lit. f DSGVO). Mehr dazu:{" "}
          <a href="https://www.cloudflare.com/turnstile-privacy-policy/" className="text-primary underline">
            Datenschutzhinweise zu Turnstile
          </a>
          .
        </li>
        <li>
          <strong>Resend:</strong> Versand von E-Mails (Benachrichtigungen, Eltern-Freigaben, Zurücksetzen des Passworts).
        </li>
        <li>
          <strong>Google:</strong> nur wenn Sie sich mit Google anmelden. Schriften laden wir vom eigenen Server, nicht von
          Google.
        </li>
        <li>
          <strong>Andere Nutzer:</strong> Ihr Profil und Ihre Angebote sehen angemeldete Nutzer, bei Helfern samt
          Vertrauens-Schild. Wer sich ohne Konto umsieht, sieht von geprüften Erwachsenen nur Leistung, Preis, Ort oder
          Stadtteil, Tag, Vertrauens-Schild und Bewertungsschnitt, ohne Namen, Texte und Fotos. Jugendliche erscheinen
          dort nicht. Die genaue Adresse eines Auftrags sieht erst der Helfer, der ihn angenommen hat, und bei
          Jugendlichen deren Eltern.
        </li>
      </ul>
      <p>
        Mit den Dienstleistern bestehen Verträge zur Auftragsverarbeitung nach Art. 28 DSGVO. Supabase, Cloudflare, Resend und
        Google sind Unternehmen mit Sitz in den USA oder mit US-Bezug. Soweit Daten dorthin gelangen, stützen wir uns auf den
        Angemessenheitsbeschluss zum EU-US Data Privacy Framework oder auf Standardvertragsklauseln der EU-Kommission.
      </p>

      <h2 className="pt-2 font-brand text-2xl">7. Speicherdauer</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Konto, Aufträge, Nachrichten und Bewertungen: bis Sie Ihr Konto löschen.</li>
        <li>Gespeicherte Adresse: bis Sie sie im Profil oder Ihr Konto löschen.</li>
        <li>Ausweiskopien und Gesichtsbilder: bis zur Entscheidung, höchstens 14 Tage.</li>
        <li>
          Nachweise über Zustimmungen und Eltern-Freigaben sowie das Protokoll der Kontolöschung: bis zum Ende des dritten
          Jahres nach der Löschung (Verjährung, §§ 195, 199 BGB). Die Nachweise enthalten keine Namen und Adressen und sind
          für den normalen Betrieb gesperrt.
        </li>
        <li>
          Anmelde-Links per E-Mail: 10 Minuten gültig. Die Prüfsummen dazu löschen wir, sobald nach Ablauf eines Tages
          wieder jemand einen Link anfordert.
        </li>
        <li>Rückmeldungen zur App: 12 Monate.</li>
        <li>Server-Protokolle: nach den kurzen Standardfristen der Hoster.</li>
      </ul>

      <h2 className="pt-2 font-brand text-2xl">8. Cookies und lokaler Speicher</h2>
      <p>
        Wir setzen keine Werbe- oder Tracking-Cookies ein. Im lokalen Speicher Ihres Browsers legen wir nur technisch
        notwendige Daten ab: Ihre Anmeldung, die gewählte Sprache und Einstellungen Ihres Dashboards. Dazu kommt ein
        Vermerk, wann wir Sie zuletzt nach Ihrer Meinung zur App gefragt haben, damit wir nicht ständig fragen,
        und der Weg, mit dem Sie sich auf diesem Gerät am liebsten anmelden. Fordern Sie einen Anmelde-Link per E-Mail an,
        setzen wir für 15 Minuten ein technisch notwendiges Cookie. Daran erkennen wir, dass der Link im selben Browser
        geöffnet wird.
      </p>

      <h2 className="pt-2 font-brand text-2xl">9. Jugendliche und Eltern</h2>
      <p>
        Jugendliche ab 13 Jahren nutzen GreenMatch nur mit Einwilligung ihrer Erziehungsberechtigten. Diese können jederzeit
        Auskunft über die Daten ihres Kindes verlangen und deren Löschung beantragen. Mehr dazu:{" "}
        <Link to="/eltern-info" className="text-primary underline">
          Für Eltern
        </Link>
        .
      </p>

      <h2 className="pt-2 font-brand text-2xl">10. Sicherheit</h2>
      <p>
        Die Übertragung ist verschlüsselt. Der Zugriff auf Daten ist über Zugriffsregeln in der Datenbank auf die jeweils
        berechtigten Personen beschränkt, Eingaben wie Namen werden geprüft und HTML in Nutzertexten wird neutralisiert,
        Datei-Uploads sind auf Bilder begrenzt.
      </p>

      <h2 className="pt-2 font-brand text-2xl">11. Ihre Rechte</h2>
      <p>
        Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und
        Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 15 bis 21 DSGVO) sowie das Recht, erteilte Einwilligungen zu widerrufen. Wenden Sie sich dazu an
        die oben genannte Adresse. Außerdem können Sie sich bei einer Datenschutz-Aufsichtsbehörde beschweren. Für Freiburg
        ist das der Landesbeauftragte für den Datenschutz und die Informationsfreiheit Baden-Württemberg.
      </p>

      <h2 className="pt-2 font-brand text-2xl">12. Änderungen</h2>
      <p>
        Wir passen diese Erklärung an, wenn sich die Plattform oder die Rechtslage ändert. Es gilt die jeweils hier
        veröffentlichte Fassung.
      </p>
    </PublicPage>
  );
}
