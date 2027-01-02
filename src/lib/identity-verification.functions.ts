import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdminAuth } from "@/lib/admin-middleware";
import { berlinDateKey } from "@/lib/berlin-time";
import { FACE_DOC_KEY, FACE_RESULTS, idFactsProblem } from "@/lib/id-check";

/**
 * Admin: Ausweisprüfung (Erwachsene, Profis, Auftraggeber).
 * Das Team sieht die geschwärzte Ausweiskopie über einen kurzlebigen Link, prüft Name, Geburtsdatum
 * und Wohnort und entscheidet. Danach wird die Kopie gelöscht; gespeichert bleiben nur
 * Prüfergebnis (profiles.verified_at), Prüfdatum und Prüfverfahren (verification_method).
 */

const BUCKET = "verification-docs";

type StoredDocuments = {
  files?: Record<string, string>;
  deletedAt?: string;
  consent?: { version: string; faceVersion?: string; acceptedAt: string };
  code?: string;
};

export interface IdentityVerificationItem {
  requestId: string;
  userId: string;
  displayName: string;
  city: string | null;
  /** Geburtsdatum aus dem Profil, zum Abgleich (Auftraggeber geben keins an) */
  birthdate: string | null;
  /** Prüfcode, der auf dem Foto zu sehen sein muss (null bei älteren Anfragen) */
  expectedCode: string | null;
  roles: string[];
  note: string | null;
  submittedAt: string;
  /** Das Bild wird erst beim Öffnen geladen und jeder Zugriff protokolliert (openVerificationDocument) */
  hasDocument: boolean;
  /** Freiwilliges Gesichtsbild liegt bei: Ein passender Vergleich ersetzt das Videogespräch */
  hasFace: boolean;
}

export const listIdentityVerifications = createServerFn({ method: "GET" })
  .middleware([requireAdminAuth])
  .handler(async (): Promise<{ items: IdentityVerificationItem[] }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: requests, error } = await supabaseAdmin
      .from("verification_requests")
      .select("id, user_id, created_at, note, documents")
      .eq("kind", "identity")
      .eq("status", "pending")
      .order("created_at", { ascending: true });
    if (error) throw error;

    const items: IdentityVerificationItem[] = [];
    for (const r of requests ?? []) {
      const docs = (r.documents ?? {}) as StoredDocuments;
      const path = docs.files?.identity_id;
      const [{ data: profile }, { data: priv }, { data: roles }] = await Promise.all([
        supabaseAdmin.from("profiles").select("display_name, city").eq("id", r.user_id).maybeSingle(),
        supabaseAdmin.from("profile_private").select("birthdate").eq("id", r.user_id).maybeSingle(),
        supabaseAdmin.from("user_roles").select("role").eq("user_id", r.user_id),
      ]);
      items.push({
        requestId: r.id,
        userId: r.user_id,
        displayName: profile?.display_name?.trim() || "—",
        city: profile?.city ?? null,
        birthdate: priv?.birthdate ?? null,
        expectedCode: docs.code ?? null,
        roles: (roles ?? []).map((x) => x.role),
        note: r.note,
        submittedAt: r.created_at,
        hasDocument: !!path,
        hasFace: !!docs.files?.[FACE_DOC_KEY],
      });
    }
    return { items };
  });

/**
 * Admin: eine Ausweiskopie oder Unterlage ansehen. Der Link gilt 60 Sekunden, und jeder Zugriff steht mit Person und
 * Zeitpunkt im Protokoll. Ohne Protokolleintrag kein Bild.
 */
export const openVerificationDocument = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) =>
    z.object({ requestId: z.string().uuid(), key: z.string().regex(/^[a-z_]{3,30}$/) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ url: string; isPdf: boolean }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { logAdminAction } = await import("@/lib/admin-audit");
    const { data: request } = await supabaseAdmin
      .from("verification_requests")
      .select("id, user_id, status, documents")
      .eq("id", data.requestId)
      .maybeSingle();
    const path = ((request?.documents ?? {}) as StoredDocuments).files?.[data.key];
    if (!request || request.status !== "pending" || !path) throw new Error("not_found");
    await logAdminAction(context.supabase, "id_document.viewed", "user", request.user_id, { document: data.key, request_id: request.id });
    const { data: signed, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, 60);
    if (error || !signed) throw error ?? new Error("not_found");
    return { url: signed.signedUrl, isPdf: path.toLowerCase().endsWith(".pdf") };
  });

export interface LiveCheckCandidate {
  userId: string;
  displayName: string;
  email: string | null;
  /** "guardian" = Elternteil, "customer" = Auftraggeber */
  role: "guardian" | "customer";
}

/** Admin: geprüfte Eltern und Auftraggeber, die sich noch nicht persönlich ausgewiesen haben. */
export const listMissingLiveChecks = createServerFn({ method: "GET" })
  .middleware([requireAdminAuth])
  .handler(async (): Promise<{ items: LiveCheckCandidate[] }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Die Rolle kann sich nach der Prüfung ändern (ein Helfer wird Elternteil oder Auftraggeber), deshalb zählt die aktuelle.
    const [{ data: links }, { data: customers }] = await Promise.all([
      supabaseAdmin.from("guardian_links").select("guardian_user_id").eq("status", "active"),
      supabaseAdmin.from("user_roles").select("user_id").eq("role", "customer"),
    ]);
    const guardianIds = new Set((links ?? []).map((l) => l.guardian_user_id));
    const customerIds = new Set((customers ?? []).map((c) => c.user_id));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: rows, error } = await (supabaseAdmin as any)
      .from("verification_results")
      .select("user_id")
      .eq("status", "verified")
      .is("live_checked_at", null)
      .order("checked_at", { ascending: false });
    if (error) throw error;
    const open = ((rows ?? []) as { user_id: string }[])
      .filter((r) => guardianIds.has(r.user_id) || customerIds.has(r.user_id))
      // Eltern zuerst: Ohne sie kann kein Jugendlicher freigegeben werden.
      .sort((a, b) => Number(guardianIds.has(b.user_id)) - Number(guardianIds.has(a.user_id)))
      .slice(0, 50);
    const items = await Promise.all(
      open.map(async (r) => {
        const [{ data: p }, { data: a }] = await Promise.all([
          supabaseAdmin.from("profiles").select("display_name").eq("id", r.user_id).maybeSingle(),
          supabaseAdmin.auth.admin.getUserById(r.user_id),
        ]);
        return { userId: r.user_id, displayName: p?.display_name ?? "—", email: a?.user?.email ?? null, role: guardianIds.has(r.user_id) ? ("guardian" as const) : ("customer" as const) };
      }),
    );
    return { items };
  });

/** Admin: persönlichen Abgleich bestätigen (Videogespräch oder vor Ort). */
export const confirmLiveCheck = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) => z.object({ userId: z.string().uuid(), how: z.enum(["video", "in_person"]) }).parse(input))
  .handler(async ({ data, context }) => {
    const { logAdminAction } = await import("@/lib/admin-audit");
    const { saveLiveCheck } = await import("@/lib/server/id-check.server");
    await saveLiveCheck(data.userId);
    await logAdminAction(context.supabase, "user.live_check", "user", data.userId, { how: data.how });
    return { ok: true as const };
  });

export const decideIdentityVerification = createServerFn({ method: "POST" })
  .middleware([requireAdminAuth])
  .validator((input: unknown) =>
    z
      .object({
        requestId: z.string().uuid(),
        decision: z.enum(["approve", "reject"]),
        reason: z.string().trim().max(300).optional(),
        /** Prüfer bestätigt: keine Ausweisnummer/MRZ/Anschrift sichtbar (Pflicht bei Freigabe) */
        redactionChecked: z.boolean().optional(),
        /** Prüfer bestätigt: Name stimmt, volljährig, Ausweis gültig, Prüfcode sichtbar (Pflicht bei Freigabe) */
        identityChecked: z.boolean().optional(),
        /** Vom Ausweis abgetippt; der Server rechnet damit Alter, Gültigkeit und Übereinstimmung nach */
        facts: z
          .object({
            name: z.string().trim().min(3).max(120),
            birthdate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            expires: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          })
          .optional(),
        allowDuplicate: z.boolean().optional(),
        /** Vergleich von Gesichtsbild und Lichtbild; Pflicht bei Freigabe, wenn ein Gesichtsbild beiliegt */
        faceResult: z.enum(FACE_RESULTS).optional(),
        /** Ausweisnummer, MRZ o. ä. sichtbar -> Ablehnung mit Standardgrund, Kopie wird gelöscht */
        unredacted: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { emailTemplate, escapeHtml } = await import("@/lib/server/email.server");
    const { notifyUserByEmail } = await import("@/lib/server/notifications.server");

    const { data: request } = await supabaseAdmin
      .from("verification_requests")
      .select("id, user_id, status, documents")
      .eq("id", data.requestId)
      .eq("kind", "identity")
      .maybeSingle();
    if (!request || request.status !== "pending") throw new Error("not_pending");
    if (data.decision === "approve" && !data.redactionChecked) throw new Error("redaction_not_checked");
    if (data.decision === "approve" && !data.identityChecked) throw new Error("identity_not_checked");
    const docs = (request.documents ?? {}) as StoredDocuments;
    const hasFace = Boolean(docs.files?.[FACE_DOC_KEY]);
    if (data.decision === "approve" && hasFace !== Boolean(data.faceResult)) throw new Error(hasFace ? "face_not_checked" : "face_missing");
    const faceMatched = data.decision === "approve" && data.faceResult === "match";
    if (faceMatched) {
      // „Passt“ gibt den Weg zu Jugendlichen frei: Nur wer das Gesichtsbild dieser Anfrage selbst geöffnet hat, darf es bestätigen.
      const { data: views, error: viewsError } = await supabaseAdmin
        .from("admin_audit_log")
        .select("metadata")
        .eq("action", "id_document.viewed")
        .eq("admin_id", context.userId)
        .eq("target_id", request.user_id);
      if (viewsError) throw viewsError;
      const viewed = (views ?? []).some((v) => {
        const m = v.metadata as { document?: string; request_id?: string } | null;
        return m?.document === FACE_DOC_KEY && m.request_id === request.id;
      });
      if (!viewed) throw new Error("face_not_viewed");
    }
    if (data.decision === "reject" && data.unredacted) {
      // Mit Gesichtsbild muss das Lichtbild sichtbar bleiben, sonst gäbe es nichts zu vergleichen.
      data.reason = hasFace
        ? "Auf der Kopie sind nicht benötigte Angaben sichtbar (z. B. Ausweisnummer, Seriennummer, CAN oder Unterschrift). Bitte schwärze sie dauerhaft und lade die Bilder erneut hoch."
        : "Auf der Kopie sind nicht benötigte Angaben sichtbar (z. B. Ausweisnummer, Seriennummer, CAN, Lichtbild oder Unterschrift). Bitte schwärze sie dauerhaft und lade die Kopie erneut hoch.";
    }
    if (data.decision === "reject" && !data.reason) throw new Error("reason_required");

    const nowIso = new Date().toISOString();
    const { assertUniqueIdentity, claimRequest, saveFingerprint } = await import("@/lib/server/id-check.server");
    if (data.decision === "approve") {
      if (!data.facts) throw new Error("facts_missing");
      const [{ data: profile }, { data: priv }] = await Promise.all([
        supabaseAdmin.from("profiles").select("display_name").eq("id", request.user_id).maybeSingle(),
        supabaseAdmin.from("profile_private").select("birthdate").eq("id", request.user_id).maybeSingle(),
      ]);
      const problem = idFactsProblem(
        data.facts,
        { name: profile?.display_name ?? "", birthdate: priv?.birthdate ?? null },
        "adult",
        berlinDateKey(new Date()),
      );
      if (problem) throw new Error(`id_mismatch: ${problem}`);
      const fingerprint = await assertUniqueIdentity(request.user_id, data.facts, data.allowDuplicate === true);
      const undo = await claimRequest(request.id, "approved", nowIso);
      // Prüfergebnis, Prüfdatum und Prüfverfahren - mehr bleibt nicht gespeichert.
      const { error } = await supabaseAdmin
        .from("profiles")
        .update({ verified_at: nowIso, verification_method: "admin_review", reverification_required_at: null })
        .eq("id", request.user_id);
      if (error) {
        await undo();
        throw error;
      }
      await saveFingerprint(request.user_id, fingerprint);
    } else {
      await claimRequest(request.id, "declined", nowIso);
    }

    const { error: updateError } = await supabaseAdmin
      .from("verification_requests")
      .update({ note: data.decision === "reject" ? data.reason : null })
      .eq("id", request.id);
    if (updateError) throw updateError;

    // Ausweiskopie löschen (Datensparsamkeit) - bei Freigabe UND Ablehnung. Klappt es nicht, holt es der Aufräumlauf nach.
    const paths = Object.values(docs.files ?? {});
    const { error: removeError } = paths.length > 0 ? await supabaseAdmin.storage.from(BUCKET).remove(paths) : { error: null };
    if (removeError) console.error("[Ausweisprüfung] Kopie nicht gelöscht:", { request_id: request.id }, removeError);
    else if (paths.length > 0) {
      await supabaseAdmin
        .from("verification_requests")
        .update({ documents: { deletedAt: nowIso, ...(docs.consent ? { consent: docs.consent } : {}) } })
        .eq("id", request.id);
    }

    // Datensparsames Prüfergebnis: nur Status, geprüfte Rolle, Altersstatus, Datum, Verfahren.
    const [{ data: roleRows }, { data: guardianRow }] = await Promise.all([
      supabaseAdmin.from("user_roles").select("role").eq("user_id", request.user_id),
      supabaseAdmin
        .from("guardian_links")
        .select("id")
        .eq("guardian_user_id", request.user_id)
        .eq("status", "active")
        .limit(1)
        .maybeSingle(),
    ]);
    const roles = (roleRows ?? []).map((r) => r.role);
    const checkedRole = guardianRow ? "guardian" : roles.includes("customer") ? "customer" : (roles[0] ?? null);
    const { error: resultError } = await supabaseAdmin.from("verification_results").upsert(
      {
        user_id: request.user_id,
        status: data.decision === "approve" ? "verified" : "rejected",
        checked_role: checkedRole,
        age_status: "adult",
        checked_at: nowIso,
        method: "id_document_review",
        // Passender Gesichtsvergleich = persönlicher Abgleich erledigt. Sonst beginnt er neu: Eine neue Prüfung gibt es nur, wenn
        // es Zweifel an der Person gab oder sie sich geändert hat. Ein alter Abgleich darf dann nicht weitergelten.
        live_checked_at: faceMatched ? nowIso : null,
        document_deleted_at: removeError ? null : nowIso,
      },
      { onConflict: "user_id" },
    );
    if (resultError) console.error("[Ausweisprüfung] Ergebnis nicht gespeichert:", { request_id: request.id }, resultError);
    const liveCheckDone = faceMatched && !resultError;

    const { logAdminAction } = await import("@/lib/admin-audit");
    if (liveCheckDone) await logAdminAction(context.supabase, "user.live_check", "user", request.user_id, { how: "photo" });
    await logAdminAction(context.supabase, data.decision === "approve" ? "user.verify" : "user.verify_rejected", "user", request.user_id, null);

    const approved = data.decision === "approve";
    await notifyUserByEmail({
      userId: request.user_id,
      category: "gig_updates",
      subject: approved ? "Deine Ausweisprüfung ist abgeschlossen" : "Ausweisprüfung: bitte erneut einreichen",
      html: emailTemplate({
        heading: approved ? "Du bist verifiziert" : "Wir konnten dich noch nicht verifizieren",
        bodyLines: approved
          ? [
              "Wir haben deine Identitäts- und Altersdaten anhand deines Ausweises geprüft. Die hochgeladene Kopie wurde gelöscht; gespeichert bleiben nur Ergebnis, Prüfdatum und Prüfverfahren.",
              ...(liveCheckDone
                ? ["Auch dein Gesichtsbild hat gepasst und wurde gelöscht. Ein Videogespräch ist nicht mehr nötig."]
                : checkedRole === "guardian" || checkedRole === "customer"
                ? [
                    checkedRole === "guardian"
                      ? "Ein Schritt fehlt noch, bevor dein Kind Aufträge annehmen kann: Zeig uns deinen Ausweis einmal kurz per Videogespräch oder vor Ort. Wir melden uns bei dir mit einem Termin."
                      : "Möchtest du Jugendliche beauftragen? Dann zeig uns deinen Ausweis einmal kurz per Videogespräch oder vor Ort. Schreib uns dafür eine E-Mail.",
                  ]
                : []),
              "Wichtig: Die Ausweisprüfung bedeutet nicht, dass eine Person vollständig auf ihre Zuverlässigkeit oder persönliche Eignung geprüft wurde.",
            ]
          : [
              `Leider hat die Prüfung nicht geklappt: ${escapeHtml(data.reason ?? "")}`,
              "Du kannst eine neue Kopie hochladen. Die alte Kopie wurde gelöscht.",
            ],
        ctaLabel: "Zum Profil",
        ctaPath: "/profile",
      }),
      inApp: {
        title: approved ? "Du bist verifiziert" : "Ausweisprüfung nicht bestanden",
        body: approved ? undefined : data.reason,
        link: "/profile",
      },
    });
    return { ok: true as const };
  });
