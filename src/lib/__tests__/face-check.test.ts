/* eslint-disable @typescript-eslint/no-explicit-any */
// Freiwilliges Gesichtsbild bei der Ausweisprüfung: Einreichen, Vergleichen, Löschen. Echte Serverfunktionen, echte Test-Datenbank.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { P, S, files, login, seed } from "./helpers/server-world";
import { createTestDb, type TestDb } from "./helpers/test-db";
import { FACE_CONSENT_VERSION, ID_CONSENT_VERSION } from "../consent-texts";
vi.mock("@tanstack/react-start", async () => (await import("./helpers/server-world")).startMock());
vi.mock("@/integrations/supabase/client.server", async () => ({ supabaseAdmin: (await import("./helpers/server-world")).supabaseAdmin }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/server/rate-limit.server", () => ({ enforceUserRateLimit: async () => {}, releaseUserRateLimit: async () => {}, enforceIpRateLimit: async () => {} }));
vi.mock("@/lib/server/service-role.server", () => ({ assertServiceRole: async () => {} }));
vi.mock("@/lib/server/notifications.server", async () => {
  const m = await import("./helpers/server-world");
  return { notifyUserByEmail: async (x: any) => void m.S.mails.push(x) };
});

const { C, V, H, A } = P;
const SUB = "11111111-1111-4111-8111-111111111111";
const ID = `${C}/${SUB}/identity_id.jpg`;
const FACE = `${C}/${SUB}/identity_face.jpg`;
const bucket = () => files["verification-docs"];
const facts = { name: "Carla Kunde", birthdate: "1980-05-01", expires: "2099-01-01" };
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  await seed(t);
}, 120_000);

beforeEach(async () => {
  S.mails.length = 0;
  S.fail = null;
  bucket().clear();
  await t.sys("delete from verification_requests where user_id=$1", [C]);
  await t.sys("delete from verification_results where user_id=$1", [C]);
  await t.sys("update profiles set verified_at=null, display_name='Carla Kunde' where id=$1", [C]);
  await t.sys("insert into id_check_codes(user_id,code,expires_at) values($1,'GM-AAA-AAA',now()+interval '1 day') on conflict (user_id) do update set expires_at=excluded.expires_at", [C]);
});

const submit = async (faceConsentVersion?: string) => {
  login(C);
  return (await import("../verification.functions")).requestIdentityVerification({
    data: { submissionId: SUB, consentVersion: ID_CONSENT_VERSION, faceConsentVersion },
  } as any);
};
const request = async () => (await t.sys("select id,status,documents from verification_requests where user_id=$1", [C]))[0];
const decide = async (extra: any) => {
  const { id } = await request();
  login(A);
  return (await import("../identity-verification.functions")).decideIdentityVerification({ data: { requestId: id, ...extra } } as any);
};
const open = async (key: string) => {
  const { id } = await request();
  login(A);
  return (await import("../identity-verification.functions")).openVerificationDocument({ data: { requestId: id, key } } as any);
};
const approve = (faceResult?: string) =>
  decide({ decision: "approve", redactionChecked: true, identityChecked: true, facts, faceResult });
const result = async () => (await t.sys("select status,live_checked_at from verification_results where user_id=$1", [C]))[0];
const put = (...paths: string[]) => paths.forEach((p) => bucket().set(p, new Date().toISOString()));

describe("Gesichtsbild einreichen", () => {
  it("wird mit eigener Einwilligung übernommen", async () => {
    put(ID, FACE);
    await submit(FACE_CONSENT_VERSION);
    const { documents } = await request();
    expect(documents.files).toEqual({ identity_id: ID, identity_face: FACE });
    expect(documents.consent).toMatchObject({ version: ID_CONSENT_VERSION, faceVersion: FACE_CONSENT_VERSION });
  });
  it("ohne Einwilligung wird es nicht übernommen, auch wenn die Datei da ist", async () => {
    put(ID, FACE);
    await submit();
    expect((await request()).documents.files).toEqual({ identity_id: ID });
  });
  it("zugesagt, aber nicht hochgeladen: keine Anfrage, und der Prüfcode bleibt gültig", async () => {
    put(ID);
    await expect(submit(FACE_CONSENT_VERSION)).rejects.toThrow("missing_documents:identity_face");
    expect(await request()).toBeUndefined();
    expect(await t.sys("select 1 from id_check_codes where user_id=$1", [C])).toHaveLength(1);
  });
});

describe("Gesichtsbild vergleichen", () => {
  const withFace = async () => {
    put(ID, FACE);
    await submit(FACE_CONSENT_VERSION);
  };
  it("passt es, entfällt das Videogespräch, und beide Bilder sind gelöscht", async () => {
    await withFace();
    await open("identity_face");
    await approve("match");
    expect((await result()).status).toBe("verified");
    expect((await result()).live_checked_at).not.toBeNull();
    expect(bucket().size).toBe(0);
    const { documents } = await request();
    expect(documents.files).toBeUndefined();
    expect(documents.consent.faceVersion).toBe(FACE_CONSENT_VERSION);
    expect(S.mails[0].html).toContain("Gesichtsbild hat gepasst");
    expect(S.mails[0].html).not.toContain("Schreib uns dafür");
  });
  it("ist es unklar, gilt nur der Ausweis, das Videogespräch bleibt nötig", async () => {
    await withFace();
    await approve("unclear");
    expect(await result()).toEqual({ status: "verified", live_checked_at: null });
    expect(bucket().size).toBe(0);
    expect(S.mails[0].html).toContain("Videogespräch");
  });
  it("ohne Ergebnis des Vergleichs keine Freigabe", async () => {
    await withFace();
    await expect(approve()).rejects.toThrow("face_not_checked");
    expect((await request()).status).toBe("pending");
    expect(bucket().size).toBe(2);
  });
  it("ohne Gesichtsbild lässt sich kein Abgleich eintragen", async () => {
    put(ID);
    await submit();
    await expect(approve("match")).rejects.toThrow("face_missing");
    await approve();
    expect((await result()).live_checked_at).toBeNull();
  });
  it("bei Ablehnung werden beide Bilder gelöscht, und es gibt keinen Abgleich", async () => {
    await withFace();
    await decide({ decision: "reject", unredacted: true, faceResult: "match" });
    expect(bucket().size).toBe(0);
    expect(await result()).toEqual({ status: "rejected", live_checked_at: null });
    expect(S.mails[0].inApp.body).not.toContain("Lichtbild");
  });
  it("prüft niemand, löscht der Aufräumlauf auch das Gesichtsbild", async () => {
    await withFace();
    await t.sys("update verification_requests set created_at=now()-interval '15 days' where user_id=$1", [C]);
    await (await import("../server/retention.server")).runRetentionIfDue();
    expect(bucket().size).toBe(0);
    expect((await request()).status).toBe("expired");
  });
});

describe("Angriffe auf den Gesichtsabgleich", () => {
  const withFace = async () => {
    put(ID, FACE);
    await submit(FACE_CONSENT_VERSION);
  };
  const oldLiveCheck = () =>
    t.sys("insert into verification_results(user_id,status,age_status,method,checked_at,live_checked_at) values($1,'verified','adult','id_document_review',now(),now()-interval '1 year')", [C]);

  it("wer das Gesichtsbild nicht geöffnet hat, kann „passt“ nicht bestätigen", async () => {
    await t.sys("delete from admin_audit_log where target_id=$1", [C]);
    await withFace();
    await open("identity_id");
    await expect(approve("match")).rejects.toThrow("face_not_viewed");
    expect((await request()).status).toBe("pending");
  });
  it.each([["unclear", true], [undefined, false]])(
    "ein alter Abgleich gilt nach einer neuen Prüfung nicht weiter (Ergebnis %s)",
    async (faceResult, face) => {
      await oldLiveCheck();
      if (face) await withFace();
      else {
        put(ID);
        await submit();
      }
      await approve(faceResult as string | undefined);
      expect(await result()).toEqual({ status: "verified", live_checked_at: null });
    },
  );
  it("nach einer Ablehnung lebt der alte Abgleich nicht wieder auf", async () => {
    await oldLiveCheck();
    await withFace();
    await decide({ decision: "reject", reason: "Andere Person" });
    expect((await result()).live_checked_at).toBeNull();
  });
  it("wer das Bild nicht braucht, kann es auch an der Oberfläche vorbei nicht abgeben", async () => {
    login(H);
    files["verification-docs"].set(`${H}/${SUB}/identity_id.jpg`, new Date().toISOString());
    files["verification-docs"].set(`${H}/${SUB}/identity_face.jpg`, new Date().toISOString());
    await t.sys("update profiles set verified_at=null where id=$1", [H]);
    await t.sys("insert into id_check_codes(user_id,code,expires_at) values($1,'GM-BBB-BBB',now()+interval '1 day') on conflict (user_id) do nothing", [H]);
    await expect(
      (await import("../verification.functions")).requestIdentityVerification({
        data: { submissionId: SUB, consentVersion: ID_CONSENT_VERSION, faceConsentVersion: FACE_CONSENT_VERSION },
      } as any),
    ).rejects.toThrow("face_not_needed");
  });
  it("lässt sich die Rolle nicht lesen, wird nichts angenommen", async () => {
    put(ID, FACE);
    S.fail = (q) => q.table === "user_roles" && q.op === "select";
    await expect(submit(FACE_CONSENT_VERSION)).rejects.toThrow();
    S.fail = null;
    expect(await request()).toBeUndefined();
  });
  it("niemand schreibt sich selbst einen Abgleich oder eine Anfrage in die Datenbank", async () => {
    await t.sys("insert into verification_results(user_id,status,age_status,method,checked_at) values($1,'verified','adult','id_document_review',now())", [C]);
    await t.as(C, "update verification_results set live_checked_at=now() where user_id=$1", [C]).catch(() => {});
    await t.as(C, "insert into verification_requests(user_id,kind,status) values($1,'identity','approved')", [C]).catch(() => {});
    expect((await result()).live_checked_at).toBeNull();
    expect(await request()).toBeUndefined();
  });
  it("andere Nutzer sehen weder Anfrage noch Ergebnis", async () => {
    await withFace();
    await t.sys("insert into verification_results(user_id,status,age_status,method,checked_at) values($1,'verified','adult','id_document_review',now())", [C]);
    expect(await t.as(V, "select 1 from verification_requests where user_id=$1", [C])).toHaveLength(0);
    expect(await t.as(V, "select 1 from verification_results where user_id=$1", [C])).toHaveLength(0);
  });
  it("nach der Entscheidung lässt sich kein Bild mehr öffnen", async () => {
    await withFace();
    await approve("unclear");
    await expect(open("identity_face")).rejects.toThrow("not_found");
  });
});
