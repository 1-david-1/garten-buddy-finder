// Führt die SQL-Tests aus supabase/tests/0*.sql in der Test-Datenbank aus, damit sie bei jedem "npm test" mitlaufen
// (bash supabase/tests/run.sh braucht einen lokalen PostgreSQL-Server und bleibt als zweiter Weg bestehen).
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createTestDb } from "./helpers/test-db";

const dir = resolve(process.cwd(), "supabase/tests");

/** Zerlegt eine psql-Datei in Anweisungen: beachtet Texte, $$-Blöcke, Kommentare und \gset am Ende. */
function splitStatements(source: string): { sql: string; gset: boolean }[] {
  const out: { sql: string; gset: boolean }[] = [];
  let cur = "";
  let i = 0;
  while (i < source.length) {
    const rest = source.slice(i);
    const token =
      rest.match(/^--[^\n]*/)?.[0] ??
      rest.match(/^'(?:[^']|'')*'/)?.[0] ??
      (() => {
        const tag = rest.match(/^\$[a-z_]*\$/i)?.[0];
        return tag ? rest.slice(0, rest.indexOf(tag, tag.length) + tag.length) : undefined;
      })();
    if (token) {
      if (!token.startsWith("--")) cur += token;
      i += token.length;
    } else if (rest.startsWith(";") || rest.startsWith("\\gset")) {
      const gset = rest.startsWith("\\gset");
      if (cur.trim()) out.push({ sql: cur.trim(), gset });
      cur = "";
      i += gset ? 5 : 1;
    } else {
      cur += source[i++];
    }
  }
  return out;
}

async function runPsqlFile(file: string): Promise<{ passes: string[]; problems: string[] }> {
  const { db } = await createTestDb();
  const vars: Record<string, string> = {};
  const passes: string[] = [];
  const problems: string[] = [];
  const source = readFileSync(resolve(dir, file), "utf-8").replaceAll("\\g /dev/null", ";").replace(/^\\set (\w+) (.*)$/gm, (_, name: string, value: string) => {
    vars[name] = value.trim().replace(/^'|'$/g, "");
    return "";
  });
  for (const { sql, gset } of splitStatements(source)) {
    const text = sql.replace(/(?<!:):'(\w+)'/g, (_, n: string) => `'${vars[n]}'`).replace(/(?<![:\w]):(\w+)\b/g, (m, n: string) => vars[n] ?? m);
    try {
      const res = await db.exec(text, {
        onNotice: (n) => {
          const message = n.message ?? "";
          if (message.startsWith("PASS")) passes.push(message);
          if (message.startsWith("FAIL")) problems.push(message);
        },
      });
      if (gset) {
        for (const [k, v] of Object.entries(res.at(-1)?.rows[0] ?? {})) {
          vars[k] = v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
        }
      }
    } catch (e) {
      problems.push(`${(e as Error).message} <- ${text.slice(0, 160)}`);
    }
  }
  await db.close();
  return { passes, problems };
}

describe("SQL-Tests aus supabase/tests", () => {
  for (const file of readdirSync(dir).filter((f) => /^0.*\.sql$/.test(f)).sort()) {
    it(file, async () => {
      const { passes, problems } = await runPsqlFile(file);
      expect(problems).toEqual([]);
      expect(passes.length).toBeGreaterThan(5);
    }, 120_000);
  }

  it("contact_detection_parity.sql: Die Datenbank erkennt Kontaktdaten wie die App", async () => {
    const { db } = await createTestDb();
    await db.exec(readFileSync(resolve(dir, "contact_detection_parity.sql"), "utf-8"));
    await db.close();
  }, 120_000);
});
