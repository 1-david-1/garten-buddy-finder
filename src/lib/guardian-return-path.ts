/**
 * Prüft das Ziel, zu dem es nach der Anmeldung zurückgeht. Erlaubt ist nur das Eltern-Dashboard (mit den Angaben aus den
 * Eltern-Mails), damit ein präparierter Link niemanden nach der Anmeldung auf eine fremde Seite schickt.
 */
export function guardianReturnPath(value: unknown): string | undefined {
  return typeof value === "string" && /^\/eltern(\?[a-zA-Z0-9=&%-]*)?$/.test(value) ? value : undefined;
}
