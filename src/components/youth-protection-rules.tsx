import { ShieldCheck } from "lucide-react";
import { ID_CODE_VALID_HOURS, ID_COPY_MAX_DAYS } from "@/lib/id-check";
import { OPERATOR } from "@/lib/operator";

/**
 * Textbausteine der Verifizierung: Ausweisprüfung (für alle Gruppen, in jeweils
 * anderer Form) und Regelungen für den Jugendschutz.
 */

/** Hinweise zur Ausweisprüfung - vor jedem Ausweis-Upload anzeigen. */
export function IdCheckNotice({ code }: { code?: string }) {
  return (
    <div className="space-y-3 rounded-xl border border-glass-border bg-muted/20 p-4 text-xs leading-relaxed">
      <p className="text-sm font-semibold">Ausweisprüfung</p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Lege deinen <strong>eigenen</strong>, gültigen Ausweis hin und daneben einen Zettel mit deinem Prüfcode
          {code ? (
            <>
              {" "}
              <strong className="whitespace-nowrap font-mono text-sm">{code}</strong>
            </>
          ) : null}
          . Er gilt {ID_CODE_VALID_HOURS / 24} Tage. So sehen wir, dass das Foto wirklich für dieses Konto gemacht wurde. Den Ausweis einer anderen Person darfst
          du nicht hochladen, auch nicht den deiner Eltern oder Kinder.
        </li>
        <li>
          Fotografiere nur die <strong>Vorderseite</strong> und lade das Bild hoch.
        </li>
        <li>
          Schwärze im nächsten Schritt alles, was wir nicht brauchen. Sichtbar bleiben nur{" "}
          <strong>Vor- und Nachname, Geburtsdatum, Gültigkeitsdatum</strong> und der Prüfcode. Schwarz müssen sein:
          Ausweisnummer, Zugangsnummer (CAN), Lichtbild, Unterschrift, Geburtsort und Staatsangehörigkeit.
        </li>
      </ol>
      <p>
        Das Bild bekommt automatisch die Kennzeichnung „KOPIE – nur für GreenMatch“. Nur unser Prüfteam sieht es. Nach der
        Prüfung löschen wir es, spätestens nach {ID_COPY_MAX_DAYS} Tagen. Gespeichert bleiben Ergebnis, Prüfdatum und
        Prüfverfahren.
      </p>
      <p>
        <strong>Eltern und Auftraggeber, die Jugendliche beauftragen,</strong> zeigen uns den Ausweis zusätzlich einmal
        persönlich, per Videogespräch oder vor Ort. Wir melden uns dazu nach der Prüfung. Aufgezeichnet wird dabei nichts.
      </p>
      <p>
        Du möchtest kein Foto hochladen? Schreib uns an{" "}
        <a href={`mailto:${OPERATOR.email}`} className="text-primary underline">
          {OPERATOR.email}
        </a>
        , dann reicht der persönliche Termin.
      </p>
      <p className="text-muted-foreground">
        Die Prüfung bestätigt nur Name und Alter. Sie sagt nichts darüber, ob jemand zuverlässig oder für einen Auftrag
        geeignet ist.
      </p>
    </div>
  );
}

/** Regelungen für den Jugendschutz. */
export function YouthProtectionRules({ className = "" }: { className?: string }) {
  return (
    <div className={`space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-4 text-xs leading-relaxed ${className}`}>
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <ShieldCheck className="size-4 text-primary" />
        Regelungen für den Jugendschutz
      </p>
      <p>
        Die Nutzung für Gartenarbeiten ist ab dem vollendeten 13. Lebensjahr möglich. Voraussetzung ist die
        Zustimmung der gesetzlichen Vertretung. Es dürfen ausschließlich leichte, geeignete und ungefährliche
        Tätigkeiten vermittelt werden. Die Tätigkeit darf höchstens zwei Stunden täglich dauern, nur zwischen
        08:00 Uhr und 18:00 Uhr stattfinden, nicht vor oder während des Schulunterrichts und nicht an Sonn- und Feiertagen.
        Rasenmäher sowie Akku- und Elektrogeräte sind erst ab 16 Jahren erlaubt, auch wenn die Eltern zustimmen würden.
      </p>
    </div>
  );
}
