/**
 * Angaben zum Betreiber: die EINZIGE Stelle für Datenschutzerklärung und Nutzungsbedingungen.
 *
 * VOR DEM ÖFFENTLICHEN START AUSFÜLLEN. Die Datenschutzerklärung muss den Verantwortlichen mit Namen und Kontaktdaten
 * nennen (Art. 13 DSGVO), auch bei Projekten ohne Gewinnabsicht. Solange Felder leer sind, zeigen die Seiten einen deutlichen
 * Platzhalter und der Systemstatus im Admin-Dashboard einen Fehler.
 */
export const OPERATOR = {
  /** Vor- und Nachname oder Firma mit Rechtsform, z. B. "GreenMatch UG (haftungsbeschränkt)" */
  name: "",
  street: "",
  city: "",
  email: "david@inbox-elevate.de",
  /** Server-Region von Supabase, z. B. "Frankfurt (eu-central-1)" - steht im Supabase-Dashboard unter Project Settings */
  databaseRegion: "",
} as const;

/** Wert oder gut sichtbarer Platzhalter. */
export function operatorField(value: string, label: string): string {
  return value.trim() || `[${label} fehlt]`;
}

/** Pflichtangaben, die noch fehlen. */
export function missingOperatorFields(o: Record<"name" | "street" | "city" | "email" | "databaseRegion", string> = OPERATOR): string[] {
  const required: [string, string][] = [
    [o.name, "Name"],
    [o.street, "Straße und Hausnummer"],
    [o.city, "PLZ und Ort"],
    [o.email, "E-Mail"],
    [o.databaseRegion, "Server-Region der Datenbank"],
  ];
  return required.filter(([v]) => !v.trim()).map(([, label]) => label);
}
