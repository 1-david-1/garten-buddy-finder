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
      <p className="text-sm text-muted-foreground">Stand: 24. Dezember 2026</p>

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
          <strong>Jugendliche und Eltern:</strong> Geburtsdatum und E-Mail der Eltern (in einem getrennten, geschützten
          Bereich), Einverständniserklärung, Eltern-Konto, Freigaben je Auftrag.
        </li>
        <li>
          <strong>Ausweisprüfung:</strong> das geschwärzte Bild der Ausweis-Vorderseite (nur für die Prüfung), Prüfergebnis,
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
        <strong>Persönlicher Abgleich:</strong> Eltern und Auftraggeber von Jugendlichen zeigen den Ausweis einmal im
        Videogespräch oder vor Ort. Wir zeichnen nichts auf und speichern nur, dass und wann der Abgleich stattfand. Jeder
        Zugriff unseres Teams auf eine Ausweiskopie wird protokolliert.
      </p>

      <h2 className="pt-2 font-brand text-2xl">5. Dienstleister und Empfänger</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Supabase:</strong> Datenbank, Anmeldung und Dateispeicher. Server-Region:{" "}
          {operatorField(OPERATOR.databaseRegion, "Server-Region")}.
        </li>
        <li>
          <strong>Cloudflare:</strong> Hosting und Auslieferung der Website.
        </li>
        <li>
          <strong>Resend:</strong> Versand von E-Mails (Benachrichtigungen, Eltern-Freigaben).
        </li>
        <li>
          <strong>Google:</strong> nur wenn Sie sich mit Google anmelden. Schriften laden wir vom eigenen Server, nicht von
          Google.
        </li>
        <li>
          <strong>Andere Nutzer:</strong> Ihr Profil und Ihre Angebote sehen angemeldete Nutzer. Wer sich ohne Konto
          umsieht, sieht von geprüften Erwachsenen nur Leistung, Preis, Ort oder Stadtteil, Tag, Vertrauensstufe und
          Bewertungsschnitt, ohne Namen, Texte und Fotos. Jugendliche erscheinen dort nicht. Die genaue Adresse eines
          Auftrags sieht erst der Helfer, der ihn angenommen hat, und bei Jugendlichen deren Eltern.
        </li>
      </ul>
      <p>
        Mit den Dienstleistern bestehen Verträge zur Auftragsverarbeitung nach Art. 28 DSGVO. Supabase, Cloudflare, Resend und
        Google sind Unternehmen mit Sitz in den USA oder mit US-Bezug. Soweit Daten dorthin gelangen, stützen wir uns auf den
        Angemessenheitsbeschluss zum EU-US Data Privacy Framework oder auf Standardvertragsklauseln der EU-Kommission.
      </p>

      <h2 className="pt-2 font-brand text-2xl">6. Speicherdauer</h2>
      <ul className="list-disc space-y-1.5 pl-5">
        <li>Konto, Aufträge, Nachrichten und Bewertungen: bis Sie Ihr Konto löschen.</li>
        <li>Ausweiskopien: bis zur Entscheidung, höchstens 14 Tage.</li>
        <li>
          Nachweise über Zustimmungen und Eltern-Freigaben sowie das Protokoll der Kontolöschung: bis zum Ende des dritten
          Jahres nach der Löschung (Verjährung, §§ 195, 199 BGB). Die Nachweise enthalten keine Namen und Adressen und sind
          für den normalen Betrieb gesperrt.
        </li>
        <li>Server-Protokolle: nach den kurzen Standardfristen der Hoster.</li>
      </ul>

      <h2 className="pt-2 font-brand text-2xl">7. Cookies und lokaler Speicher</h2>
      <p>
        Wir setzen keine Werbe- oder Tracking-Cookies ein. Im lokalen Speicher Ihres Browsers legen wir nur technisch
        notwendige Daten ab: Ihre Anmeldung, die gewählte Sprache und Einstellungen Ihres Dashboards.
      </p>

      <h2 className="pt-2 font-brand text-2xl">8. Jugendliche und Eltern</h2>
      <p>
        Jugendliche ab 13 Jahren nutzen GreenMatch nur mit Einwilligung ihrer Erziehungsberechtigten. Diese können jederzeit
        Auskunft über die Daten ihres Kindes verlangen und deren Löschung beantragen. Mehr dazu:{" "}
        <Link to="/eltern-info" className="text-primary underline">
          Für Eltern
        </Link>
        .
      </p>

      <h2 className="pt-2 font-brand text-2xl">9. Sicherheit</h2>
      <p>
        Die Übertragung ist verschlüsselt. Der Zugriff auf Daten ist über Zugriffsregeln in der Datenbank auf die jeweils
        berechtigten Personen beschränkt, Eingaben wie Namen werden geprüft und HTML in Nutzertexten wird neutralisiert,
        Datei-Uploads sind auf Bilder begrenzt.
      </p>

      <h2 className="pt-2 font-brand text-2xl">10. Ihre Rechte</h2>
      <p>
        Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und
        Widerspruch gegen Verarbeitungen auf Grundlage berechtigter Interessen (Art. 15 bis 21 DSGVO) sowie das Recht, erteilte Einwilligungen zu widerrufen. Wenden Sie sich dazu an
        die oben genannte Adresse. Außerdem können Sie sich bei einer Datenschutz-Aufsichtsbehörde beschweren. Für Freiburg
        ist das der Landesbeauftragte für den Datenschutz und die Informationsfreiheit Baden-Württemberg.
      </p>

      <h2 className="pt-2 font-brand text-2xl">11. Änderungen</h2>
      <p>
        Wir passen diese Erklärung an, wenn sich die Plattform oder die Rechtslage ändert. Es gilt die jeweils hier
        veröffentlichte Fassung.
      </p>
    </PublicPage>
  );
}
