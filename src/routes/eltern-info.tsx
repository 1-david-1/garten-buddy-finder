import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage } from "@/components/public-page";
import { Button } from "@/components/ui/button";

/**
 * Informationsseite für Eltern (öffentlich, ohne Login). Ansprache bewusst per "Sie".
 * HINWEIS: Alle rechtlichen Texte müssen vor dem öffentlichen Start anwaltlich geprüft werden.
 */
export const Route = createFileRoute("/eltern-info")({
  head: () => ({
    meta: [
      { title: "Für Eltern: So läuft es bei GreenMatch · GreenMatch" },
      {
        name: "description",
        content:
          "Was Jugendliche bei GreenMatch tun dürfen, was Sie als Eltern entscheiden und wie wir Auftraggeber prüfen. Leichte Gartenarbeit, jeder Auftrag nur mit Ihrer Freigabe.",
      },
    ],
  }),
  component: ParentsInfoPage,
});

function ParentsInfoPage() {
  return (
    <PublicPage title="Für Eltern: So läuft es bei GreenMatch">
      <p>
        Jugendliche ab 13 Jahren können sich über GreenMatch mit leichter Gartenarbeit Taschengeld verdienen. Nichts läuft
        ohne Sie: Sie erteilen die Einverständniserklärung und geben jeden einzelnen Auftrag frei.
      </p>

      <ul className="list-disc space-y-3 pl-5">
        <li>
          <strong>Was Ihr Kind tun darf:</strong> leichte, ungefährliche Gartenarbeit wie Beete jäten, Laub harken oder
          Pflanzen gießen, höchstens 2 Stunden pro Tag, nur zwischen 08:00 und 18:00 Uhr, an
          Schultagen erst ab 13:00 Uhr und nicht an Sonn- und Feiertagen. Fällt ein Termin am Nachmittag in die mögliche
          Schulzeit, fragen wir Sie, ob Ihr Kind dann schon Schulschluss hat. Die Plattform lehnt alles andere selbst ab.
        </li>
        <li>
          <strong>Rasenmäher und Heckenscheren:</strong> Rasenmäher sowie Akku- und Elektrogeräte vermitteln wir erst ab 16
          Jahren. Das Gesetz stuft Arbeit an Maschinen für Kinder und vollzeitschulpflichtige Jugendliche als ungeeignet ein,
          daran kann auch Ihre Zustimmung nichts ändern. Unter 16 darf Ihr Kind niedrige Hecken mit der Handschere schneiden,
          wenn Sie das ausdrücklich bestätigen. Gefährliche Geräte, Chemikalien, schwere Lasten, große Höhe und Gewässer sind
          immer ausgeschlossen.
        </li>
        <li>
          <strong>Was Sie entscheiden:</strong> Ihr Kind wird erst nach Ihrer Einverständniserklärung und der Prüfung der
          Ausweise freigeschaltet. Jeden einzelnen Auftrag geben Sie in Ihrem Eltern-Konto frei oder lehnen ihn ab.
          Solange der Auftrag nicht läuft, können Sie die Freigabe zurückziehen. Reagieren Sie nicht, verfällt die Anfrage
          nach 72 Stunden und der Auftrag kann nicht angenommen werden.
        </li>
        <li>
          <strong>Wen wir prüfen:</strong> Auch Auftraggeber weisen sich per Ausweis aus, bevor sie Kontakt zu Ihrem Kind
          aufnehmen können, und einmal persönlich, bevor Ihr Kind für sie arbeiten kann. Dasselbe gilt für Sie als Elternteil.
          Das bestätigt Name und Alter, nicht den Charakter. Sprechen Sie deshalb vor dem ersten Einsatz selbst mit dem
          Auftraggeber und begleiten Sie Ihr Kind am besten zum ersten Termin. Vor Ort sind wir nicht dabei.
        </li>
        <li>
          <strong>Was wir nicht tun:</strong> Wir führen die Arbeiten nicht selbst aus und sind nicht Arbeitgeber Ihres
          Kindes. Wir bieten keine Versicherung an. Bitte klären Sie vorab, ob Ihre Privathaftpflicht bezahlte Gartenhilfe
          Ihres Kindes abdeckt. Was bei einem Unfall oder Schaden zu tun ist, steht unter{" "}
          <Link to="/arbeit-und-versicherung" className="text-primary underline">
            Arbeit, Versicherung, Schaden
          </Link>
          , wofür wir selbst haften in den{" "}
          <Link to="/nutzungsbedingungen" hash="haftung" className="text-primary underline">
            Nutzungsbedingungen
          </Link>
          .
        </li>
        <li>
          <strong>Ihre Daten:</strong> Sie weisen sich in Ihrem eigenen Eltern-Konto aus, Ihr Kind reicht nur den eigenen Ausweis
          ein. Ausweiskopien werden nur zur Prüfung verwendet und danach gelöscht, spätestens nach 14 Tagen. Mehr steht in
          der{" "}
          <Link to="/datenschutz" className="text-primary underline">
            Datenschutzerklärung
          </Link>
          .
        </li>
        <li>
          <strong>Kontakt:</strong>{" "}
          <a href="mailto:david@inbox-elevate.de" className="text-primary underline">
            david@inbox-elevate.de
          </a>
        </li>
      </ul>

      <p>
        So starten Sie: Ihr Kind beginnt die Anmeldung selbst und lädt Sie als Elternteil ein. Danach legen Sie Ihr
        Eltern-Konto an und erteilen die Einverständniserklärung.
      </p>

      <Button asChild>
        <Link to="/auth" search={{ mode: "signup", role: "guardian" }}>
          Eltern-Konto anlegen
        </Link>
      </Button>
    </PublicPage>
  );
}
