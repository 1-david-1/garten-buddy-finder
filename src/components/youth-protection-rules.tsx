import { ShieldCheck } from "lucide-react";
import { ID_CODE_VALID_HOURS, ID_COPY_MAX_DAYS } from "@/lib/id-check";
import { OPERATOR } from "@/lib/operator";
import { useI18n } from "@/lib/i18n";

/**
 * Textbausteine der Verifizierung: Ausweisprüfung (für alle Gruppen, in jeweils
 * anderer Form) und Regelungen für den Jugendschutz.
 */

/** Was mit dem Bild geschieht, wer es sieht und wie es ohne Foto geht. Steht vor jedem Ausweis-Upload. */
export function IdCheckFacts() {
  const { t } = useI18n();
  return (
    <>
      <p>
        Das Bild bekommt automatisch die Kennzeichnung „KOPIE – nur für GreenMatch“. Nur unser Prüfteam sieht es. Nach der
        Prüfung löschen wir es, spätestens nach {ID_COPY_MAX_DAYS} Tagen. Gespeichert bleiben Ergebnis, Prüfdatum und
        Prüfverfahren.
      </p>
      <p>
        <strong>{t("app.youthProtectionRules.parentsAndCustomersWhoHire")}</strong>{" "}{t("app.youthProtectionRules.alsoShowUsTheirId")}
      </p>
      <p>
        {t("app.youthProtectionRules.youDontWantToUpload")}{" "}
        <a href={`mailto:${OPERATOR.email}`} className="text-primary underline">
          {OPERATOR.email}
        </a>
        {t("app.youthProtectionRules.thenTheAppointmentInPerson")}
      </p>
      <p className="text-muted-foreground">
        {t("app.youthProtectionRules.theCheckOnlyConfirmsName")}
      </p>
    </>
  );
}

/** Hinweise zur Ausweisprüfung - vor jedem Ausweis-Upload anzeigen. */
export function IdCheckNotice({ code, keepPortrait = false }: { code?: string; keepPortrait?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4 text-xs leading-relaxed">
      <p className="text-sm font-semibold">{t("app.youthProtectionRules.idCheck")}</p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          {t("app.youthProtectionRules.putDownYour")}{" "}<strong>{t("app.youthProtectionRules.own")}</strong>{t("app.youthProtectionRules.validIdAndNextTo")}
          {code ? (
            <>
              {" "}
              <strong className="whitespace-nowrap font-mono text-sm">{code}</strong>
            </>
          ) : null}
          {t("app.youthProtectionRules.itIsValidForDays", { x: ID_CODE_VALID_HOURS / 24 })}
        </li>
        <li>
          {t("app.youthProtectionRules.onlyPhotographThe")}{" "}<strong>{t("app.youthProtectionRules.frontSide")}</strong>{" "}{t("app.youthProtectionRules.andUploadTheImage")}
        </li>
        <li>
          {t("app.youthProtectionRules.inTheNextStepBlack")}{" "}
          <strong>{t("app.youthProtectionRules.firstAndLastNameDate")}</strong>{" "}{t(keepPortrait ? "app.faceCheck.blackOutExceptPortrait" : "app.youthProtectionRules.andTheCheckCodeThese")}
        </li>
      </ol>
      <IdCheckFacts />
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
