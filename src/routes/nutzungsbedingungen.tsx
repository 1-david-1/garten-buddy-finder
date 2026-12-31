import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { PublicPage } from "@/components/public-page";
import { OPERATOR, operatorField } from "@/lib/operator";

/**
 * Nutzungsbedingungen (öffentlich). ENTWURF: vor dem öffentlichen Start anwaltlich prüfen lassen.
 * Bei inhaltlichen Änderungen TERMS_VERSION in src/lib/consent-texts.ts erhöhen, dann wird jede Person neu gefragt.
 * Die Abschnittsnummern 7 und 10 werden in Benachrichtigungen genannt (Migration 20261224000000, safety.server.ts).
 *
 * Zur Haftung (Abschnitt 11): Ein vollständiger Ausschluss wäre nach § 309 Nr. 7 BGB unwirksam. Dann gälte die
 * unbeschränkte gesetzliche Haftung. Die Begrenzung hier geht deshalb nur so weit, wie sie üblicherweise hält.
 */
export const Route = createFileRoute("/nutzungsbedingungen")({
  head: () => ({
    meta: [
      { title: "Nutzungsbedingungen · GreenMatch" },
      {
        name: "description",
        content: "Die Regeln für GreenMatch: wer mit wem einen Vertrag schließt, Jugendschutz, Haftung, Melden und Sperren.",
      },
    ],
  }),
  component: TermsPage,
});

function Section({ n, id, title, children }: { n: number; id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-3 pt-2">
      <h2 className="font-brand text-2xl">
        {n}. {title}
      </h2>
      {children}
    </section>
  );
}

const LIST = "list-disc space-y-1.5 pl-5";
const A = "text-primary underline";

function TermsPage() {
  return (
    <PublicPage title="Nutzungsbedingungen">
      <p className="text-sm text-muted-foreground">Stand: 31. Dezember 2026</p>

      <Section n={1} title="Worum es geht">
        <p>
          Diese Bedingungen gelten zwischen dir und {operatorField(OPERATOR.name, "Name des Betreibers")} („GreenMatch“, „wir“)
          für die Nutzung der Plattform. Die Nutzung ist derzeit kostenlos. Wir erheben keine Gebühr und keine Provision.
        </p>
      </Section>

      <Section n={2} title="Was GreenMatch ist und was nicht">
        <p>
          GreenMatch ist ein Online-Marktplatz. Auftraggeber und Helfer finden sich hier, schreiben miteinander und einigen
          sich selbst. Wir werden nicht Partei ihres Vertrags, sind nicht Arbeitgeber der Helfer und führen keine
          Gartenarbeiten aus.
        </p>
        <p>Das heißt in der Praxis:</p>
        <ul className={LIST}>
          <li>Helfer entscheiden frei, ob, wann und für wen sie arbeiten. Eine Absage hat keine Nachteile.</li>
          <li>Preise legen nur Auftraggeber und Helfer fest.</li>
          <li>Wir geben keine Weisungen zur Arbeit und teilen keine Aufträge zu.</li>
          <li>Helfer dürfen auch außerhalb von GreenMatch und für andere arbeiten.</li>
        </ul>
        <p>
          Zeitliche Grenzen und gesperrte Tätigkeiten für Minderjährige sind keine Weisungen, sondern setzen den
          gesetzlichen Jugendschutz um.
        </p>
        <h3 className="pt-2 font-semibold">Was zu unserer Leistung gehört</h3>
        <ul className={LIST}>
          <li>der Betrieb der Plattform, also Anzeigen, Suche, Chat und Buchung,</li>
          <li>die Ausweisprüfung in dem Umfang, den Abschnitt 3 beschreibt,</li>
          <li>die Bearbeitung von Meldungen nach Abschnitt 10,</li>
          <li>die Zeit- und Tätigkeitssperren für Minderjährige nach den Angaben, die in der App stehen.</li>
        </ul>
        <h3 className="pt-2 font-semibold">Was nicht zu unserer Leistung gehört</h3>
        <p>Das übernehmen Auftraggeber und Helfer selbst. Wir schulden es nicht und kontrollieren es nicht:</p>
        <ul className={LIST}>
          <li>die Ausführung und Qualität der Arbeit,</li>
          <li>die Sicherheit von Garten, Wegen und Geräten sowie die Einweisung,</li>
          <li>die Aufsicht über Minderjährige vor Ort und auf dem Weg,</li>
          <li>Versicherung, Anmeldung und Bezahlung,</li>
          <li>ob Angaben anderer Nutzer stimmen, soweit wir sie nicht nach Abschnitt 3 prüfen.</li>
        </ul>
        <p>
          Erfahren wir von einer konkreten Gefahr, handeln wir nach Abschnitt 10. Wir überwachen Aufträge und Chats
          nicht laufend. Nur nach privaten Kontaktdaten sucht ein automatischer Filter.
        </p>
      </Section>

      <Section n={3} title="Konto und Ausweisprüfung">
        <ul className={LIST}>
          <li>Mitmachen kannst du ab 18 Jahren, als Helfer ab 13 Jahren mit Zustimmung deiner gesetzlichen Vertretung.</li>
          <li>Deine Angaben müssen stimmen. Jede Person darf nur ein eigenes Konto nutzen und es nicht weitergeben.</li>
          <li>Du weist dich mit deinem eigenen Ausweis aus. Fremde oder veränderte Ausweise sind verboten.</li>
          <li>
            Das Häkchen bedeutet nur: Name und Alter wurden anhand eines Ausweisbilds geprüft. Es ist keine Aussage über
            Zuverlässigkeit, Können oder Vorstrafen.
          </li>
          <li>
            Eltern und Auftraggeber von Jugendlichen weisen sich zusätzlich einmal persönlich aus, per Videogespräch oder vor
            Ort.
          </li>
          <li>Änderst du deinen Namen, prüfen wir deinen Ausweis erneut. Wer dauerhaft gesperrt ist, darf kein neues Konto anlegen.</li>
        </ul>
      </Section>

      <Section n={4} title="Der Auftrag: ein Vertrag zwischen euch">
        <p>
          Der Vertrag entsteht, wenn beide Seiten in der App zugesagt haben. Bei Minderjährigen braucht er zusätzlich die
          Freigabe der gesetzlichen Vertretung. Welche Art von Vertrag es ist, hängt davon ab, wie ihr die Arbeit
          tatsächlich gestaltet. Einen Überblick gibt die Seite{" "}
          <Link to="/arbeit-und-versicherung" className={A}>
            Arbeit, Versicherung, Schaden
          </Link>
          .
        </p>
        <p>
          Angebote sind mit „Privat“ oder „Gewerblich“ gekennzeichnet. Die Angabe macht der Helfer selbst. Bei privaten
          Helfern gelten die besonderen Vorschriften zum Verbraucherschutz für den Vertrag nicht, zum Beispiel das
          Widerrufsrecht. Gewerbliche Helfer müssen dich selbst über ihre Pflichtangaben und dein Widerrufsrecht informieren.
        </p>
      </Section>

      <Section n={5} title="Pflichten der Auftraggeber">
        <ul className={LIST}>
          <li>Du beschreibst Arbeit, Dauer und Gefahren vollständig und richtig.</li>
          <li>Du weist in die Arbeit ein und stellst nur sichere, funktionierende Geräte.</li>
          <li>
            Bist du rechtlich Arbeitgeber, meldest du die Beschäftigung an (Minijob: Haushaltsscheck) und meldest
            Arbeitsunfälle bei der Unfallkasse.
          </li>
          <li>Du bezahlst den vereinbarten Preis direkt an den Helfer.</li>
        </ul>
      </Section>

      <Section n={6} title="Pflichten der Helfer">
        <ul className={LIST}>
          <li>Du sagst nur zu, was du kannst und darfst, und arbeitest sorgfältig.</li>
          <li>Um Steuern, Gewerbe und Versicherung kümmerst du dich selbst.</li>
          <li>Schäden und Verletzungen meldest du dem Auftraggeber sofort.</li>
        </ul>
      </Section>

      <Section n={7} id="jugendschutz" title="Jugendschutz und verbotenes Verhalten">
        <p>Für Helfer unter 18 Jahren gilt immer:</p>
        <ul className={LIST}>
          <li>nur leichte, ungefährliche Arbeit, höchstens 2 Stunden am Tag und an höchstens 5 Tagen pro Woche,</li>
          <li>nur zwischen 08:00 und 18:00 Uhr, nicht vor oder während der Schule, nicht an Sonn- und Feiertagen,</li>
          <li>unter 16 Jahren nur mit Handwerkzeug, also ohne Rasenmäher, Akku- oder Elektrogeräte,</li>
          <li>nie mit Kettensäge, Häcksler oder Leiter, nie mit Chemikalien, schweren Lasten oder an Gewässern.</li>
        </ul>
        <p>
          Wer mit Minderjährigen schreibt, darf keine privaten Kontaktdaten austauschen oder verlangen. Verboten sind außerdem
          Belästigung, Drohung, Diskriminierung, falsche Angaben, Spam, Umgehung der Schutzfunktionen und alle rechtswidrigen
          Inhalte.
        </p>
      </Section>

      <Section n={8} title="Bezahlung">
        <p>
          Bezahlt wird direkt zwischen Auftraggeber und Helfer. GreenMatch nimmt kein Geld entgegen, verwahrt keines und
          überweist keines. „Zahlung bestätigen“ in der App ist nur eine Notiz des Auftraggebers.
        </p>
      </Section>

      <Section n={9} title="Reihenfolge der Angebote, Bewertungen, Inhalte">
        <ul className={LIST}>
          <li>
            Angebote erscheinen nach Datum, die neuesten zuerst. Gibst du eine Postleitzahl ein, stehen Angebote mit ähnlicher
            Postleitzahl vorn. Andere Kriterien gibt es nicht, niemand kann sich einen besseren Platz kaufen.
          </li>
          <li>Bewerten kann nur, wer an einem abgeschlossenen Auftrag beteiligt war.</li>
          <li>
            Für deine Texte und Fotos bist du verantwortlich. Du erlaubst uns, sie auf der Plattform anzuzeigen, solange sie
            online sind.
          </li>
        </ul>
      </Section>

      <Section n={10} id="melden" title="Melden, Sperren, Widerspruch">
        <p>
          Jede Person kann Inhalte und Konten melden, in der App oder per E-Mail an{" "}
          <a href={`mailto:${OPERATOR.email}`} className={A}>
            {OPERATOR.email}
          </a>
          , auch ohne Konto. Unter dieser Adresse erreichen uns auch Behörden, auf Deutsch oder Englisch. Ein Mensch prüft die
          Meldung. Bei Verstößen können wir Inhalte entfernen und Konten teilweise, vorübergehend oder
          dauerhaft sperren. Wir berücksichtigen dabei, wie schwer der Verstoß ist und ob Minderjährige betroffen sind.
        </p>
        <p>
          Drei Sperren laufen automatisch. Wird jemand von einer geprüften Person schwer beschuldigt, sind Chats und neue
          Aufträge mit Minderjährigen angehalten, bis wir entschieden haben. Wer in Chats mit Minderjährigen innerhalb von
          24 Stunden dreimal private Kontaktdaten schickt, kann vorerst keine Nachrichten mehr senden. Und
          wer einer erwachsenen Person zehnmal private Kontaktdaten schickt, kann in diesem Chat und in Chats mit Minderjährigen
          nicht mehr schreiben. Alle drei Fälle prüft danach ein Mensch.
        </p>
        <p id="widerspruch">
          <strong>Widerspruch:</strong> Wir begründen jede Sperre. Du kannst innerhalb von 6 Monaten kostenlos per E-Mail
          widersprechen. Dann entscheidet ein Mensch neu. Der Weg zu den Gerichten steht dir immer offen.
        </p>
      </Section>

      <Section n={11} id="haftung" title="Haftung von GreenMatch">
        <ul className={LIST}>
          <li>
            Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit, bei der Verletzung von Leben, Körper oder
            Gesundheit, nach dem Produkthaftungsgesetz und wenn wir etwas ausdrücklich garantiert haben.
          </li>
          <li>
            Bei leichter Fahrlässigkeit haften wir im Übrigen nur, wenn wir eine wesentliche Vertragspflicht verletzen. Das
            sind Pflichten, ohne die die Nutzung von GreenMatch nicht möglich wäre und auf die du vertrauen darfst. Die
            Haftung ist dann auf den vorhersehbaren, typischen Schaden begrenzt.
          </li>
          <li>Darüber hinaus haften wir bei leichter Fahrlässigkeit nicht.</li>
          <li>
            Für das, was Auftraggeber und Helfer tun oder unterlassen, haften diese selbst. Sie handeln nicht in unserem
            Auftrag und sind nicht unsere Erfüllungsgehilfen.
          </li>
        </ul>
        <p>Dasselbe gilt für Personen, die für uns arbeiten.</p>
      </Section>

      <Section n={12} title="Wenn dein Verstoß uns Ansprüche einbringt">
        <p>
          Verletzt du schuldhaft diese Bedingungen oder fremde Rechte und nimmt uns deshalb jemand in Anspruch, stellst du uns
          von diesen Ansprüchen frei und übernimmst die notwendigen Kosten unserer Verteidigung. Wir informieren dich vorher
          und geben dir Gelegenheit zur Stellungnahme. Das gilt nicht für Minderjährige und nicht, soweit wir selbst
          mitverantwortlich sind.
        </p>
      </Section>

      <Section n={13} title="Kündigung und Änderungen">
        <p>
          Du kannst dein Konto jederzeit im Profil löschen. Wir können mit einer Frist von 14 Tagen kündigen, bei schweren
          Verstößen sofort. Ändern wir diese Bedingungen, legen wir dir die neue Fassung vor. Sie gilt für dich erst, wenn du
          zustimmst. Ohne Zustimmung kannst du die App nicht weiter nutzen. Dann hilft dir eine E-Mail an uns, laufende Aufträge
          abzuschließen oder dein Konto zu löschen.
        </p>
      </Section>

      <Section n={14} title="Recht">
        <p>
          Es gilt deutsches Recht. Zwingende Verbraucherschutzvorschriften des Landes, in dem du lebst, bleiben bestehen. Ist
          eine Regel unwirksam, gilt an ihrer Stelle das Gesetz, die übrigen Regeln bleiben gültig.
        </p>
      </Section>
    </PublicPage>
  );
}
