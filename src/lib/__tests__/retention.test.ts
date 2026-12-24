import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: string; user_id: string; kind: string; status: string; created_at: string; documents: Record<string, unknown> };
const DAY = 86_400_000;
const ago = (d: number) => new Date(Date.now() - d * DAY).toISOString();
const state = vi.hoisted(() => ({ rows: [] as unknown[], files: new Map<string, string>(), due: true, removed: [] as string[], mails: [] as string[] }));

vi.mock("@/lib/server/email.server", () => ({ emailTemplate: () => "" }));
vi.mock("@/lib/server/notifications.server", () => ({
  notifyUserByEmail: async (m: { userId: string }) => void state.mails.push(m.userId),
}));
vi.mock("@/integrations/supabase/client.server", () => {
  const from = () => {
    const filters: ((r: Row) => boolean)[] = [];
    let patch: Partial<Row> | null = null;
    const q = {
      select: () => q,
      limit: () => q,
      update: (p: Partial<Row>) => ((patch = p), q),
      eq: (c: keyof Row, v: unknown) => (filters.push((r) => r[c] === v), q),
      neq: (c: keyof Row, v: unknown) => (filters.push((r) => r[c] !== v), q),
      in: (c: keyof Row, v: unknown[]) => (filters.push((r) => v.includes(r[c])), q),
      lt: (c: keyof Row, v: string) => (filters.push((r) => String(r[c]) < v), q),
      not: () => (filters.push((r) => !!r.documents.files), q),
      then: (ok: (v: unknown) => void) => {
        const hit = (state.rows as Row[]).filter((r) => filters.every((f) => f(r)));
        if (patch) hit.forEach((r) => Object.assign(r, patch));
        ok({ data: hit.map((r) => ({ ...r })), error: null });
      },
    };
    return q;
  };
  const bucket = {
    list: async (prefix: string) => {
      const depth = prefix ? prefix.split("/").length : 0;
      const names = new Map<string, string | null>();
      for (const [path, created] of state.files) {
        if (prefix && !path.startsWith(`${prefix}/`)) continue;
        const parts = path.split("/");
        names.set(parts[depth], parts.length === depth + 1 ? created : null);
      }
      return { data: [...names].map(([name, created_at]) => ({ name, created_at })), error: null };
    },
    remove: async (paths: string[]) => {
      paths.forEach((p) => (state.files.delete(p), state.removed.push(p)));
      return { error: null };
    },
  };
  return {
    supabaseAdmin: { from, storage: { from: () => bucket }, rpc: async (n: string) => ({ data: n === "check_rate_limit" ? state.due : {}, error: null }) },
  };
});

import { runRetentionIfDue } from "../server/retention.server";

const request = (id: string, status: string, days: number): Row => {
  const path = `${id}/sub/identity_id.jpg`;
  state.files.set(path, ago(days));
  return { id, user_id: id, kind: "identity", status, created_at: ago(days), documents: { files: { identity_id: path }, consent: { version: "v" } } };
};

describe("Löschfristen für Ausweiskopien", () => {
  beforeEach(() => {
    state.files.clear();
    state.removed.length = 0;
    state.mails.length = 0;
    state.due = true;
    state.rows = [request("neu", "pending", 5), request("alt", "pending", 15), request("fertig", "approved", 1)];
    state.files.set("abbruch/sub/identity_id.jpg", ago(3));
    state.files.set("gerade/sub/identity_id.jpg", ago(0));
  });

  it("löscht abgelaufene, liegengebliebene und verwaiste Kopien, aber keine laufende Prüfung", async () => {
    await runRetentionIfDue();
    expect(state.removed.sort()).toEqual(["abbruch/sub/identity_id.jpg", "alt/sub/identity_id.jpg", "fertig/sub/identity_id.jpg"]);
    expect([...state.files.keys()].sort()).toEqual(["gerade/sub/identity_id.jpg", "neu/sub/identity_id.jpg"]);
    const alt = (state.rows as Row[]).find((r) => r.id === "alt")!;
    expect(alt.status).toBe("expired");
    expect(alt.documents).toMatchObject({ consent: { version: "v" } });
    expect(alt.documents.files).toBeUndefined();
    expect(state.mails).toEqual(["alt"]);
  });

  it("macht nichts, solange der letzte Lauf keine 6 Stunden her ist", async () => {
    state.due = false;
    await runRetentionIfDue();
    expect(state.removed).toEqual([]);
  });
});
