/**
 * Abfragen mit langen ID-Listen aufteilen: Mehr als etwa hundert IDs machen die Adresse der Anfrage zu lang, und mehr als 1000 Zeilen
 * liefert die Datenbank nie auf einmal. Doppelte IDs fallen weg.
 */
export async function inChunks<Row>(ids: string[], load: (part: string[]) => PromiseLike<Row[]>, size = 100): Promise<Row[]> {
  const unique = [...new Set(ids)];
  const parts: string[][] = [];
  for (let i = 0; i < unique.length; i += size) parts.push(unique.slice(i, i + size));
  return (await Promise.all(parts.map((part) => load(part)))).flat();
}

type Answer<Row> = PromiseLike<{ data: Row[] | null; error: unknown }>;

/** Zeilen einer Abfrage. Ein Datenbankfehler wird geworfen, statt wie eine leere Liste auszusehen. */
export async function rowsOf<Row>(query: Answer<Row>): Promise<Row[]> {
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

/** Alle Zeilen einer Abfrage, seitenweise. Die Abfrage braucht eine eindeutige Sortierung, sonst fehlen Zeilen an den Seitengrenzen. */
export async function allRows<Row>(page: (from: number, to: number) => Answer<Row>, size = 1000): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += size) {
    const part = await rowsOf(page(from, from + size - 1));
    rows.push(...part);
    if (part.length < size) return rows;
  }
}
