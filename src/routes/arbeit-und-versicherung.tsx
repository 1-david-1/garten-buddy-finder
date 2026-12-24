import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage } from "@/components/public-page";

/**
 * Aufklärung für Auftraggeber und Helfer: Welche Art von Auftrag ist es, wer ist wie versichert, was tun im Schadensfall?
 * Beträge jährlich prüfen (Stand der Zahlen im Text). HINWEIS: vor dem öffentlichen Start anwaltlich prüfen lassen.
 * Quellen: Minijob-Zentrale (Grenze 2027), DGUV "Haushaltshilfen" (Versicherungsschutz, Infoline), §§ 5, 7 JArbSchG.
 */
export const Route = createFileRoute("/arbeit-und-versicherung")({
  head: () => ({
    meta: [
      { title: "Arbeit, Versicherung, Schaden · GreenMatch" },
      {
        name: "description",
        content:
          "Minijob, Nachbarschaftshilfe oder Fachbetrieb? Wer bei Gartenhilfe Arbeitgeber ist, welche Versicherung hilft und was nach einem Unfall oder Schaden zu tun ist.",
      },
    ],
  }),
  component: WorkPage,
});

const LIST = "list-disc space-y-1.5 pl-5";

function WorkPage() {
  return (
    <PublicPage title="Arbeit, Versicherung, Schaden">
      <p>
        Den Auftrag schließen Auftraggeber und Helfer direkt miteinander. Diese Seite hilft euch, ihn richtig einzuordnen. Sie
        ist eine allgemeine Information und ersetzt keine Rechtsberatung.
      </p>

      <h2 className="pt-2 font-brand text-2xl">Welcher Fall passt?</h2>
      <p>Es zählt, wie ihr es tatsächlich macht, nicht wie ihr es nennt.</p>

      <h3 className="font-semibold">Regelmäßige Hilfe gegen Geld: meist ein Minijob</h3>
      <p>
        Kommt jemand öfter, arbeitet nach deinen Vorgaben und mit deinen Geräten, bist du als Haushalt in der Regel
        Arbeitgeber. Dann gilt:
      </p>
      <ul className={LIST}>
        <li>
          Anmeldung per Haushaltsscheck bei der{" "}
          <a href="https://www.minijob-zentrale.de" target="_blank" rel="noreferrer" className="text-primary underline">
            Minijob-Zentrale
          </a>
          . Die gesetzliche Unfallversicherung ist darin enthalten.
        </li>
        <li>Verdienstgrenze ab 1. Januar 2027: 633 Euro im Monat (2026: 603 Euro).</li>
        <li>Für Erwachsene gilt der gesetzliche Mindestlohn, ab 1. Januar 2027 sind das 14,60 Euro pro Stunde.</li>
      </ul>

      <h3 className="font-semibold">Einmalige kleine Hilfe unter Nachbarn</h3>
      <p>
        Hilft jemand gelegentlich aus Gefälligkeit und steht das Geld nicht im Vordergrund, ist das oft keine Beschäftigung. Je
        höher und regelmäßiger die Bezahlung ist, desto eher ist es doch ein Minijob. Im Zweifel meldet die Hilfe an, das ist
        für beide Seiten sicherer.
      </p>

      <h3 className="font-semibold">Gewerblicher Helfer</h3>
      <p>
        Wer die Leistung selbstständig anbietet, eigene Geräte mitbringt, für mehrere Kunden arbeitet und Rechnungen schreibt,
        ist normalerweise Auftragnehmer. Lass dir die Betriebshaftpflicht zeigen. Gewerbliche Angebote sind auf GreenMatch
        gekennzeichnet.
      </p>

      <h3 className="font-semibold">Helfer unter 18</h3>
      <p>
        Für sie gilt zusätzlich das Jugendarbeitsschutzgesetz, und zwar für dich als Auftraggeber. Die Eltern können davon
        nicht befreien. Was erlaubt ist, steht in den{" "}
        <Link to="/nutzungsbedingungen" hash="jugendschutz" className="text-primary underline">
          Nutzungsbedingungen, Abschnitt 7
        </Link>
        .
      </p>

      <h2 className="pt-2 font-brand text-2xl">Welche Versicherung hilft?</h2>
      <ul className={LIST}>
        <li>
          <strong>Helfer verletzt sich:</strong> Wer in einem Privathaushalt beschäftigt ist, ist gesetzlich unfallversichert,
          ausdrücklich auch Gartenhilfen. Zuständig ist in Freiburg die Unfallkasse Baden-Württemberg.
        </li>
        <li>
          <strong>Helfer beschädigt etwas:</strong> Dafür ist seine Privathaftpflicht da. Fragt vorher nach, ob sie bezahlte
          Gartenhilfe und geliehene Geräte einschließt. Bei Jugendlichen läuft das meist über den Vertrag der Eltern.
        </li>
        <li>
          <strong>Dein Garten oder Gerät verletzt jemanden:</strong> Dafür ist die Haftpflicht des Auftraggebers da.
        </li>
        <li>
          <strong>GreenMatch</strong> bietet keine Versicherung an.
        </li>
      </ul>

      <h2 className="pt-2 font-brand text-2xl">Vor dem Start kurz klären</h2>
      <ul className={LIST}>
        <li>Was genau ist zu tun, und was nicht?</li>
        <li>Wer stellt welches Gerät, und funktioniert es?</li>
        <li>Wo sind Gefahren im Garten (Teich, Stufen, Hund, Leitungen)?</li>
        <li>Haben beide eine Haftpflicht, die das abdeckt?</li>
        <li>Mach Fotos vom Zustand vorher.</li>
      </ul>

      <h2 id="schaden" className="scroll-mt-6 pt-2 font-brand text-2xl">
        Wenn etwas passiert ist
      </h2>
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>Arbeit stoppen. Bei Verletzung oder Gefahr sofort 112 rufen.</li>
        <li>Beim Arzt sagen, dass es bei der Arbeit in einem Privathaushalt passiert ist.</li>
        <li>Fotos machen und Uhrzeit, Ort, Beteiligte und Zeugen aufschreiben.</li>
        <li>
          Arbeitsunfall mit Arztbesuch: Der Auftraggeber meldet ihn innerhalb von drei Tagen der Unfallkasse. Auskunft gibt die
          kostenlose Infoline der gesetzlichen Unfallversicherung: 0800 6050404.
        </li>
        <li>Sachschaden: beide informieren sofort ihre Haftpflichtversicherung. Vorher nichts anerkennen oder bezahlen.</li>
        <li>Bei Helfern unter 18 sofort die Eltern anrufen.</li>
        <li>Den Vorfall über „Melden“ in der App mitteilen, damit wir handeln können, falls jemand gegen Regeln verstoßen hat.</li>
      </ol>
      <p className="text-sm text-muted-foreground">Stand der Beträge: Dezember 2026.</p>
    </PublicPage>
  );
}
