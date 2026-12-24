// Passen die TypeScript-Typen zur Datenbank? Sonst fallen falsche Spaltennamen erst beim Nutzer auf (das Postfach
// blieb deshalb immer leer). Nach einer neuen Migration neu erzeugen mit: npm run db:types
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { generateDbTypes } from "./helpers/db-types";
import { createTestDb } from "./helpers/test-db";

it("src/integrations/supabase/types.ts entspricht den Migrationen", { timeout: 60_000 }, async () => {
  const path = resolve(process.cwd(), "src/integrations/supabase/types.ts");
  const file = readFileSync(path, "utf-8");
  const start = file.indexOf("  public: {");
  const end = file.indexOf("\n};", start);
  const generated = await generateDbTypes(await createTestDb());
  if (process.env.UPDATE_DB_TYPES) writeFileSync(path, file.slice(0, start) + generated + file.slice(end));
  else expect(file.slice(start, end)).toBe(generated);
});
