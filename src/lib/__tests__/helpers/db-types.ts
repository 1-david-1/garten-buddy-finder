// Erzeugt die Tabellen- und Funktionstypen für src/integrations/supabase/types.ts aus den echten Migrationen.
import type { TestDb } from "./test-db";

const SCALAR: Record<string, string> = {
  uuid: "string", text: "string", varchar: "string", bpchar: "string", date: "string", time: "string", timestamptz: "string",
  timestamp: "string", interval: "string", int2: "number", int4: "number", int8: "number", numeric: "number", float4: "number",
  float8: "number", bool: "boolean", jsonb: "Json", json: "Json", void: "undefined",
};

export async function generateDbTypes({ sys }: TestDb): Promise<string> {
  const enums = await sys(`SELECT t.typname AS name, array_agg(e.enumlabel::text ORDER BY e.enumsortorder) AS labels
    FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid WHERE t.typnamespace = 'public'::regnamespace GROUP BY 1 ORDER BY 1`);
  const tables = await sys(`SELECT c.relname AS name FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' ORDER BY 1`);
  const tableNames = new Set(tables.map((t) => t.name as string));
  const enumNames = new Set(enums.map((e) => e.name as string));

  const ts = (udt: string): string => {
    if (udt.startsWith("_")) return `${ts(udt.slice(1)).replace(/^(.* \| .*)$/, "($1)")}[]`;
    if (enumNames.has(udt)) return `Database["public"]["Enums"]["${udt}"]`;
    if (tableNames.has(udt)) return `Database["public"]["Tables"]["${udt}"]["Row"]`;
    return SCALAR[udt] ?? "unknown";
  };

  const cols = await sys(`SELECT table_name, column_name AS name, udt_name AS udt, is_nullable = 'YES' AS nullable,
      (column_default IS NOT NULL OR is_identity = 'YES' OR is_generated = 'ALWAYS') AS has_default
    FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`);
  const fks = await sys(`SELECT con.conname AS name, c.relname AS tab, f.relname AS ref,
      (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(con.conkey) WITH ORDINALITY k(att, ord)
        JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.att) AS cols,
      (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(con.confkey) WITH ORDINALITY k(att, ord)
        JOIN pg_attribute a ON a.attrelid = con.confrelid AND a.attnum = k.att) AS refcols,
      EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = con.conrelid AND i.indisunique AND i.indpred IS NULL
        AND i.indnkeyatts = cardinality(con.conkey)
        AND (SELECT array_agg(x ORDER BY x) FROM unnest(i.indkey::int2[]) x) = (SELECT array_agg(y ORDER BY y) FROM unnest(con.conkey) y)) AS one
    FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid JOIN pg_class f ON f.oid = con.confrelid
    WHERE con.contype = 'f' AND c.relnamespace = 'public'::regnamespace AND f.relnamespace = 'public'::regnamespace
    ORDER BY 2, 1`);
  const fns = await sys(`SELECT p.proname AS name, p.proretset AS setof, rt.typname AS ret, p.pronargdefaults AS ndef,
      coalesce(p.proargnames, '{}')::text[] AS argnames, coalesce(p.proargmodes::text[], '{}') AS modes,
      (SELECT coalesce(array_agg(t.typname::text ORDER BY k.ord), '{}') FROM unnest(coalesce(p.proallargtypes, p.proargtypes::oid[])) WITH ORDINALITY k(o, ord)
        JOIN pg_type t ON t.oid = k.o) AS types
    FROM pg_proc p JOIN pg_type rt ON rt.oid = p.prorettype
    WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' AND rt.typname NOT IN ('trigger', 'event_trigger')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
    ORDER BY 1, p.oid`);

  const out: string[] = ["  public: {", "    Tables: {"];
  for (const { name } of tables) {
    const own = cols.filter((c) => c.table_name === name);
    const block = (label: string, line: (c: (typeof own)[number]) => string) =>
      [`        ${label}: {`, ...own.map((c) => `          ${line(c)};`), "        };"].join("\n");
    const type = (c: (typeof own)[number]) => ts(c.udt) + (c.nullable ? " | null" : "");
    out.push(
      `      ${name}: {`,
      block("Row", (c) => `${c.name}: ${type(c)}`),
      block("Insert", (c) => `${c.name}${c.nullable || c.has_default ? "?" : ""}: ${type(c)}`),
      block("Update", (c) => `${c.name}?: ${type(c)}`),
      "        Relationships: [",
      ...fks.filter((f) => f.tab === name).map((f) =>
        `          { foreignKeyName: "${f.name}"; columns: ${JSON.stringify(f.cols)}; isOneToOne: ${f.one}; referencedRelation: "${f.ref}"; referencedColumns: ${JSON.stringify(f.refcols)} },`),
      "        ];",
      "      };",
    );
  }
  out.push("    };", "    Views: {", "      [_ in never]: never;", "    };", "    Functions: {");
  const seen = new Set<string>();
  for (const f of fns) {
    if (seen.has(f.name)) continue;
    seen.add(f.name);
    const args = (f.types as string[]).map((t, i) => ({ t, n: f.argnames[i] as string, m: (f.modes[i] as string) ?? "i" }));
    const ins = args.filter((a) => a.m === "i" || a.m === "b");
    const outs = args.filter((a) => a.m === "t" || a.m === "o");
    // Postgres erlaubt bei jedem Argument NULL, daher "| null" (die Funktionen prüfen das selbst).
    const argType = ins.length
      ? `{ ${ins.map((a, i) => `${a.n}${i >= ins.length - f.ndef ? "?" : ""}: ${ts(a.t)} | null`).join("; ")} }`
      : "Record<PropertyKey, never>";
    const row = outs.length ? `{ ${outs.map((a) => `${a.n}: ${ts(a.t)}`).join("; ")} }` : ts(f.ret);
    out.push(`      ${f.name}: { Args: ${argType}; Returns: ${f.setof ? `${row}[]` : row} };`);
  }
  out.push("    };", "    Enums: {");
  for (const e of enums) out.push(`      ${e.name}: ${(e.labels as string[]).map((l) => `"${l}"`).join(" | ")};`);
  out.push("    };", "    CompositeTypes: {", "      [_ in never]: never;", "    };", "  };");
  return out.join("\n");
}
