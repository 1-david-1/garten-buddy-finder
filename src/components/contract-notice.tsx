import { Link } from "@tanstack/react-router";
import { Handshake } from "lucide-react";
import { useI18n } from "@/lib/i18n";

/**
 * Vermittlerhinweis direkt am Knopf, mit dem ein Auftrag zustande kommt. Bewusst gut sichtbar: Ein Vermittler wird nur
 * dann nicht wie der Anbieter selbst behandelt, wenn dieser Hinweis klar und unübersehbar ist (BGH, X ZR 61/06).
 * Nicht verkleinern, einklappen oder in die Fußzeile verschieben.
 */
export function ContractNotice({
  partner,
}: {
  partner: "helper" | "customer";
}) {
  const { t, tm } = useI18n();
  return (
    <p
      className="flex items-start gap-2 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm leading-snug"
      data-testid="contract-notice"
    >
      <Handshake
        className="mt-0.5 size-4 shrink-0 text-primary"
        aria-hidden="true"
      />
      <span>
        <strong>
          {tm(
            partner === "helper"
              ? "Dein Vertragspartner ist der Helfer, nicht GreenMatch."
              : "Dein Vertragspartner ist der Auftraggeber, nicht GreenMatch.",
          )}
        </strong>{" "}
        {tm(
          "Wir vermitteln nur den Kontakt. Für Arbeit, Sicherheit vor Ort und Bezahlung seid ihr beide verantwortlich.",
        )}{" "}
        <Link
          to="/arbeit-und-versicherung"
          target="_blank"
          className="underline"
        >
          {t("app.contractNotice.whatDoesThisMean")}
        </Link>
      </span>
    </p>
  );
}
