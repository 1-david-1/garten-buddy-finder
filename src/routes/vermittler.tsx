import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage } from "@/components/public-page";

/**
 * Haftungs- und Vermittlerhinweis (öffentlich, ohne Login).
 * HINWEIS: Alle rechtlichen Texte müssen vor dem öffentlichen Start durch eine deutsche
 * Rechtsanwaltskanzlei geprüft werden. Betreibername und Angaben zur technischen Umsetzung
 * (Verifizierung, Melde- und Sperrfunktionen) bei Änderungen hier anpassen.
 */
export const Route = createFileRoute("/vermittler")({
  head: () => ({
    meta: [
      { title: "Unsere Rolle als Vermittlungsplattform · GreenMatch" },
      {
        name: "description",
        content:
          "GreenMatch ist eine kostenlose technische Vermittlungsplattform. Was wir tun, was nicht – und wie Jugendschutz, Verifizierung, Melden und Sperren funktionieren.",
      },
    ],
  }),
  component: IntermediaryPage,
});

function IntermediaryPage() {
  return (
    <PublicPage title="Unsere Rolle als Vermittlungsplattform">

        <p>GreenMatch ist eine kostenlose technische Vermittlungsplattform.</p>
        <p>
          <strong>Zweck und Betrieb:</strong> Dieses Projekt verfolgt derzeit ausschließlich ideelle Zwecke. Die
          Nutzung ist kostenlos. Eine wirtschaftliche Tätigkeit oder entgeltliche Vermittlung findet derzeit nicht
          statt.
        </p>
        <p>
          Wir nehmen derzeit keine Zahlungen entgegen, wickeln keine Vergütungen ab und verlangen keine
          Provision oder Vermittlungsgebühr. Wir sind nicht Arbeitgeber der minderjährigen oder erwachsenen
          Personen und führen die Gartenarbeiten nicht selbst durch.
        </p>
        <p>
          Der konkrete Auftrag kommt ausschließlich zwischen dem Auftraggeber und der helfenden Person
          beziehungsweise deren gesetzlicher Vertretung zustande. Die beteiligten Personen sind selbst dafür
          verantwortlich, dass der Auftrag rechtlich zulässig, altersgerecht, sicher und ordnungsgemäß
          durchgeführt wird.
        </p>
        <p>
          Auftraggeber dürfen Minderjährigen nur geeignete und ungefährliche Tätigkeiten anbieten. Verboten sind
          insbesondere Arbeiten mit gefährlichen Maschinen, Chemikalien, Pflanzenschutzmitteln, schweren Lasten,
          großer Höhe, Baustellen, Gewässern und sonstigen erheblichen Risiken. Rasenmäher sowie Akku- und
          Elektrogeräte vermitteln wir erst ab 16 Jahren. Heckenschnitt ist für Jüngere nur mit der Handschere und
          mit Zustimmung der Eltern möglich, bei niedriger Hecke (ohne Leiter erreichbar, ca. bis 1,5 m).
        </p>
        <p>
          Wir prüfen Nutzer und Inhalte im Rahmen unserer technischen und organisatorischen Möglichkeiten.
          Außerdem stellen wir Melde-, Sperr- und Sicherheitsfunktionen bereit. Eine Verifizierung bedeutet
          jedoch nicht, dass eine Person vollständig zuverlässig, geeignet oder ungefährlich ist. Sie bestätigt
          ausschließlich die geprüften Identitäts- und Altersdaten.
        </p>
        <p>
          <strong>Wer haftet wofür?</strong> Den Auftrag führen Auftraggeber und helfende Person untereinander aus. Wer dabei
          schuldhaft einen Schaden verursacht, haftet dafür selbst. Wir haften für unser eigenes Verhalten, also für den
          Betrieb der Plattform. Den genauen Umfang regelt{" "}
          <Link to="/nutzungsbedingungen" hash="haftung" className="text-primary underline">
            Abschnitt 11 der Nutzungsbedingungen
          </Link>
          . Eine eigene Versicherung bieten wir nicht an. Welche Versicherung im Schadensfall hilft und was dann zu tun ist,
          steht unter{" "}
          <Link to="/arbeit-und-versicherung" className="text-primary underline">
            Arbeit, Versicherung, Schaden
          </Link>
          .
        </p>
        <p>
          Trotz aller Prüfungen können wir nicht ausschließen, dass jemand falsche Angaben macht oder sich gefährlich
          verhält. Bitte bleibt aufmerksam und meldet uns, was euch auffällt.
        </p>
        <p>
          Bei einer akuten Gefahr ist unverzüglich der Notruf <strong>112</strong> zu wählen.
          Sicherheitsvorfälle, unangemessene Nachrichten und gefährliche Aufträge müssen zusätzlich sofort über
          die Plattform gemeldet werden.
        </p>
        <p>
          Die Plattform ist kein Ersatz für eine rechtliche Prüfung der konkreten Tätigkeit. Auftraggeber und
          gesetzliche Vertreter müssen eigenständig prüfen, ob eine Tätigkeit nach Alter, Dauer, Ort und Art
          zulässig ist.
        </p>
        <p>
          Rechtswidrige Inhalte und Verstöße kann jede Person melden, auch ohne Konto. Wie wir prüfen, sperren und wie man
          widerspricht, steht in{" "}
          <Link to="/nutzungsbedingungen" hash="melden" className="text-primary underline">
            Abschnitt 10 der Nutzungsbedingungen
          </Link>
          .
        </p>
    </PublicPage>
  );
}
