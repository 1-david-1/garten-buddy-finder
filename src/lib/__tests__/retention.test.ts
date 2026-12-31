import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: string; user_id: string; kind: string; status: string; created_at: string; documents: Record<string, unknown> };
const DAY = 86_400_000;
const ago = (d: number) => new Date(Date.now() - d * DAY).toISOString();
const state = vi.hoisted(() => ({ rows: [] as unknown[], files: new Map<string, string>(), due: true, removed: [] as string[], mails: [] as string[], deletedFrom: [] as string[] }));

vi.mock("@/lib/server/email.server", () => ({ emailTemplate: () => "" }));
vi.mock("@/lib/server/notifications.server", () => ({
  notifyUserByEmail: async (m: { userId: string }) => void state.mails.push(m.userId),
}));
vi.mock("@/integrations/supabase/client.server", () => {
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let patch: Partial<Row> | null = null;
    const q = {
      select: () => q,
      limit: () => q,
      delete: () => (state.deletedFrom.push(table), filters.push(() => false), q),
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
    remove: async (paths: string[]) => {
      paths.forEach((p) => (state.files.delete(p), state.removed.push(p)));
      return { error: null };
    },
  };
  return {
    supabaseAdmin: {
      from,
      storage: { from: () => bucket },
      rpc: async (n: string) => {
        if (n === "check_rate_limit") return { data: state.due, error: null };
        if (n !== "orphaned_files") return { data: {}, error: null };
        // Welche Dateien verwaist sind, prüft security-round3.test.ts an der echten Datenbankfunktion.
        const orphans = [...state.files.keys()].filter((name) => name.startsWith("abbruch/"));
        return { data: orphans.map((name) => ({ bucket_id: "verification-docs", name })), error: null };
      },
    },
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
    state.deletedFrom.length = 0;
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
    expect(state.deletedFrom).toEqual(["app_feedback"]);
  });

  it("macht nichts, solange der letzte Lauf keine 6 Stunden her ist", async () => {
    state.due = false;
    await runRetentionIfDue();
    expect(state.removed).toEqual([]);
  });
});

describe("Auslösen des Löschlaufs", () => {
  it("startet auch, wenn der Hoster die Hintergrundfunktion an der Anfrage übergibt (Cloudflare über Nitro)", async () => {
    vi.doMock("@tanstack/react-start/server-entry", () => ({ default: { fetch: async () => new Response("ok") } }));
    state.files.clear();
    state.removed.length = 0;
    state.rows = [];
    state.due = true;
    state.files.set("abbruch/sub/identity_id.jpg", ago(3));
    const { default: server } = await import("../../server");
    const background: Promise<unknown>[] = [];
    const request = Object.assign(new Request("https://app.test/"), { waitUntil: (p: Promise<unknown>) => void background.push(p) });
    await server.fetch(request, undefined, undefined);
    expect(background).toHaveLength(2); // Löschfristen und fällige Auktionen
    await Promise.all(background);
    expect(state.removed).toEqual(["abbruch/sub/identity_id.jpg"]);
  });
});
