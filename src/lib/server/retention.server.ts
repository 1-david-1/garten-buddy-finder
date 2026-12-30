// Server-only: Löschfristen einhalten. Läuft beim normalen Seitenbetrieb höchstens alle 6 Stunden im Hintergrund
// (siehe src/server.ts), damit kein eigener Zeitplan beim Hoster eingerichtet werden muss.
//
//  1. Ausweiskopien, die nach ID_COPY_MAX_DAYS noch niemand geprüft hat: löschen, Anfrage läuft ab, Person wird informiert.
//  2. Kopien zu bereits entschiedenen Anfragen, bei denen das Löschen beim ersten Mal fehlschlug: nachholen.
//  3. Verwaiste Dateien: Ausweiskopien ohne offene Anfrage (Formular abgebrochen, Konto gelöscht) nach 2 Tagen,
//     Angebotsfotos, die in keinem Angebot mehr stehen.
//  4. Rückmeldungen zur App nach 12 Monaten.
//  5. Abgelaufene Nachweise und Löschprotokolle (Datenbankfunktion purge_expired_legal_data).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ID_COPY_MAX_DAYS } from "@/lib/id-check";

const BUCKET = "verification-docs";
const DAY = 86_400_000;
const FEEDBACK_MAX_DAYS = 365;
const RUN_EVERY_SECONDS = 6 * 3600;

type StoredDocs = { files?: Record<string, string>; consent?: unknown; guardianName?: string };

async function removeCopies(requestId: string, docs: StoredDocs): Promise<boolean> {
  const paths = Object.values(docs.files ?? {}).filter(Boolean);
  if (paths.length > 0) {
    const { error } = await supabaseAdmin.storage.from(BUCKET).remove(paths);
    if (error) {
      console.error("[retention] Ausweiskopie konnte nicht gelöscht werden", requestId, error.message);
      return false;
    }
  }
  const { error } = await supabaseAdmin
    .from("verification_requests")
    .update({ documents: { deletedAt: new Date().toISOString(), consent: docs.consent ?? null } as never })
    .eq("id", requestId);
  return !error;
}

async function expireOldRequests(now: number) {
  const { data } = await supabaseAdmin
    .from("verification_requests")
    .select("id, user_id, documents")
    .in("kind", ["identity", "youth_documents"])
    .eq("status", "pending")
    .lt("created_at", new Date(now - ID_COPY_MAX_DAYS * DAY).toISOString())
    .limit(50);
  for (const r of data ?? []) {
    const { data: expired } = await supabaseAdmin
      .from("verification_requests")
      .update({ status: "expired", decided_at: new Date(now).toISOString() })
      .eq("id", r.id)
      .eq("status", "pending")
      .select("id");
    if (!expired?.length) continue; // in der Zwischenzeit entschieden
    await removeCopies(r.id, (r.documents ?? {}) as StoredDocs);
    const { emailTemplate } = await import("@/lib/server/email.server");
    const { notifyUserByEmail } = await import("@/lib/server/notifications.server");
    await notifyUserByEmail({
      userId: r.user_id,
      category: "gig_updates",
      subject: "Ausweisprüfung: bitte noch einmal einreichen",
      html: emailTemplate({
        heading: "Wir haben deine Ausweiskopie gelöscht",
        bodyLines: [
          `Wir konnten deine Unterlagen nicht innerhalb von ${ID_COPY_MAX_DAYS} Tagen prüfen. Länger speichern wir Ausweiskopien nicht, deshalb haben wir sie gelöscht.`,
          "Bitte reiche sie noch einmal ein. Entschuldige den doppelten Aufwand.",
        ],
        ctaLabel: "Zum Profil",
        ctaPath: "/profile",
      }),
      inApp: { title: "Ausweisprüfung: bitte noch einmal einreichen", link: "/profile" },
    });
  }
}

async function removeLeftovers() {
  const { data } = await supabaseAdmin
    .from("verification_requests")
    .select("id, documents")
    .in("kind", ["identity", "youth_documents"])
    .neq("status", "pending")
    .not("documents->files", "is", null)
    .limit(50);
  for (const r of data ?? []) await removeCopies(r.id, (r.documents ?? {}) as StoredDocs);
}

/** Welche Dateien verwaist sind, entscheidet die Datenbank in einer Abfrage: siehe public.orphaned_files(). */
async function removeOrphans() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabaseAdmin as any).rpc("orphaned_files");
  if (error) throw error;
  const files = (data ?? []) as { bucket_id: string; name: string }[];
  for (const bucketId of new Set(files.map((f) => f.bucket_id))) {
    const paths = files.filter((f) => f.bucket_id === bucketId).map((f) => f.name);
    const { error: removeError } = await supabaseAdmin.storage.from(bucketId).remove(paths);
    if (removeError) console.error(`[retention] ${paths.length} verwaiste Dateien in ${bucketId} nicht gelöscht`, removeError.message);
  }
}

/** Fehlt die Tabelle noch (Migration nicht eingespielt), gibt es auch nichts zu löschen. */
async function removeOldFeedback(now: number) {
  const limit = new Date(now - FEEDBACK_MAX_DAYS * DAY).toISOString().slice(0, 10);
  const { error } = await supabaseAdmin.from("app_feedback").delete().lt("created_on", limit);
  if (error && !["42P01", "PGRST205"].includes(error.code)) throw error;
}

/** Führt die Löschläufe aus, höchstens alle 6 Stunden über alle Serverinstanzen hinweg. Wirft nie. */
export async function runRetentionIfDue(): Promise<void> {
  try {
    const { data: due, error } = await supabaseAdmin.rpc("check_rate_limit", {
      _bucket: "retention:run",
      _max: 1,
      _window_seconds: RUN_EVERY_SECONDS,
    });
    if (error || due !== true) return;
    const now = Date.now();
    for (const step of [() => expireOldRequests(now), removeLeftovers, removeOrphans, () => removeOldFeedback(now)]) {
      try {
        await step();
      } catch (e) {
        console.error("[retention]", e);
      }
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: purgeError } = await (supabaseAdmin as any).rpc("purge_expired_legal_data");
    if (purgeError) console.error("[retention] purge_expired_legal_data", purgeError.message);
  } catch (e) {
    console.error("[retention]", e);
  }
}
