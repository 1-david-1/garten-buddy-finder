/**
 * Eurobetrag aus einem Textfeld in Cent. Versteht "30", "30,50", "30.50" und "1.200,50".
 * null heißt: kein gültiger Betrag über 0 € (vorher wurde aus "1.200,50" 1,20 € und aus "abc" NaN).
 */
export function parseEuroToCents(text: string): number | null {
  let t = text.replace(/[\s€]/g, "");
  if (t.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}
