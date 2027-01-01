// Server-only: Eltern-Freigabe für Angebote und Gebote Jugendlicher im Marktplatz.
// Nur aus Server-Function-Handlern importieren (per dynamischem `await import(...)`).
//
// Ablauf:
//   - Angebot veröffentlichen (kind "listing"): Das Angebot bleibt Entwurf, die Eltern bekommen eine
//     Anfrage (Mail + Eltern-Konto). Mit ihrer Freigabe wird es veröffentlicht.
//   - Gebot abgeben (kind "bid"): Das Gebot wird erst nach der Freigabe der Eltern wirklich abgegeben.
// Die Datenbank erzwingt dasselbe (Trigger/Policy in 20261024000100_youth_offer_approvals.sql).
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { emailTemplate, escapeHtml, getSiteUrl, sendEmail } from "@/lib/server/email.server";
import { activityConditionsText } from "@/lib/consent-texts";
import { ageOn, requiresParentAcknowledgement, youthActivityProblem } from "@/lib/hedge-rules";
import { berlinDateKey } from "@/lib/berlin-time";
import { bidCoverageReason, COVERAGE_TEXT, type BidCoverageReason, type FirstApproval } from "@/lib/approval-coverage";
import { findStandingApproval, rememberDecision, type RememberChoice } from "@/lib/server/standing-approvals.server";
import { schoolQuestion } from "@/lib/server/school-time.server";
import { schoolMorningProblem } from "@/lib/school-hours";
import { notifyUserByEmail } from "@/lib/server/notifications.server";
import {
  formatEuro,
  GUARDIAN_MAIL_FAILED,
  guardianRecipients,
  loadJobDetails,
  maskEmail,
  serviceLabel,
  VerificationError,
} from "@/lib/server/verification.server";

export const OFFER_APPROVAL_VALID_DAYS = 7;

/** Wird geworfen, wenn die Eltern erst gefragt werden müssen (Meldung geht an das Kind). */
export class OfferApprovalRequired extends Error {}

export interface GuardianOfferItem {
  approvalId: string;
  kind: "listing" | "bid";
  status: "pending" | "approved" | "declined" | "expired";
  createdAt: string;
  expiresAt: string | null;
  title: string;
  activity: string;
  description: string | null;
  location: string | null;
  /** Angebot: Preis-Beschreibung, Gebot: das gebotene Geld */
  priceLabel: string;
  /** Nur Gebot: Nachricht des Kindes an den Auftraggeber */
  message: string | null;
  /** Nur Gebot: Auftraggeber */
  customerName: string | null;
  customerVerified: boolean | null;
  /** Nur Gebot: Termin */
  when: string | null;
  /** Nur Angebot: Anzahl der Fotos */
  photoCount: number;
  /** technischer Wert der Tätigkeit (z. B. "heckenschnitt") */
  serviceType: string;
  /** Nur Gebot: Wurde automatisch freigegeben (Dauerfreigabe oder bereits freigegebener Auftrag)? Begründung als Text. */
  autoReason: string | null;
  /** Nur Gebot: Frage nach dem Schulschluss, wenn der Termin in die mögliche Schulzeit fällt */
  schoolQuestion: string | null;
}

// ---------------------------------------------------------------------------
// Gemeinsame Voraussetzungen
// ---------------------------------------------------------------------------

async function isYouth(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
  // Bei einem Datenbankfehler nicht raten: „kein Jugendlicher“ würde die Freigabe der Eltern überspringen.
  if (error) throw error;
  return (data ?? []).some((r) => r.role === "helper_youth");
}
export { isYouth as isYouthUser };

async function loadChildContext(userId: string) {
  const [{ data: profile }, { data: priv }, { data: link }] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("display_name, verified_at, verification_method, suspended_at")
      .eq("id", userId)
      .maybeSingle(),
    supabaseAdmin.from("profile_private").select("guardian_email").eq("id", userId).maybeSingle(),
    supabaseAdmin
      .from("guardian_links")
      .select("guardian_user_id, paused_at")
      .eq("child_id", userId)
      .eq("status", "active")
      .maybeSingle(),
  ]);
  if (profile?.suspended_at) {
    throw new OfferApprovalRequired("Dein Konto ist derzeit gesperrt. Bitte wende dich an das GreenMatch-Team.");
  }
  if (!profile?.verified_at || profile.verification_method !== "guardian_consent") {
    throw new OfferApprovalRequired("Zuerst musst du dich verifizieren (Profil → Verifizierung).");
  }
  if (!link?.guardian_user_id) {
    throw new OfferApprovalRequired(
      "Dir fehlt noch ein Eltern-Konto. Deine Eltern müssen es anlegen (Profil → Verifizierung).",
    );
  }
  if (link.paused_at) {
    throw new OfferApprovalRequired("Deine Eltern haben dein Konto pausiert. Bitte sprich mit ihnen.");
  }
  const recipients = await guardianRecipients(link.guardian_user_id, priv?.guardian_email);
  if (recipients.length === 0) {
    throw new OfferApprovalRequired("Es ist keine E-Mail-Adresse deiner Eltern hinterlegt.");
  }
  return {
    childName: profile.display_name?.trim() || "Ihr Kind",
    guardianUserId: link.guardian_user_id,
    recipients,
  };
}

function expiresAt(): string {
  return new Date(Date.now() + OFFER_APPROVAL_VALID_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

async function sendApprovalMail(input: {
  approvalId: string;
  recipients: string[];
  childName: string;
  badge: string;
  heading: string;
  intro: string;
  rows: { label: string; value: string }[];
  cta: string;
}): Promise<boolean> {
  const url = `${getSiteUrl()}/eltern?angebot=${input.approvalId}`;
  const html = emailTemplate({
    badge: input.badge,
    heading: input.heading,
    greeting: "Liebe Erziehungsberechtigte,",
    previewText: input.heading,
    bodyLines: [input.intro],
    infoTable: input.rows,
    ctaLabel: input.cta,
    ctaUrl: url,
    footer: `Es passiert nichts, solange Sie nicht ausdrücklich zustimmen (Anfrage gültig für ${OFFER_APPROVAL_VALID_DAYS} Tage).`,
  });
  const sent = await Promise.all(input.recipients.map((to) => sendEmail({ to, subject: input.heading, html })));
  return sent.some((r) => r.ok);
}

// ---------------------------------------------------------------------------
// Angebot (service_listings) veröffentlichen
// ---------------------------------------------------------------------------

type ListingRowLite = {
  id: string;
  helper_id: string;
  title: string;
  description: string | null;
  service_type: string;
  listing_type: string;
  price_cents: number | null;
  start_price_cents: number | null;
  reserve_price_cents: number | null;
  buy_now_price_cents: number | null;
  auction_end_time: string | null;
  location: string | null;
  postal_code: string | null;
  photos: string[] | null;
};

const LISTING_COLUMNS =
  "id, helper_id, title, description, service_type, listing_type, price_cents, start_price_cents, reserve_price_cents, buy_now_price_cents, auction_end_time, location, postal_code, photos";

function listingSnapshot(l: ListingRowLite) {
  return {
    title: l.title,
    description: l.description ?? "",
    serviceType: l.service_type,
    listingType: l.listing_type,
    price: l.price_cents,
    startPrice: l.start_price_cents,
    reservePrice: l.reserve_price_cents,
    buyNowPrice: l.buy_now_price_cents,
    auctionEnd: l.auction_end_time,
    location: l.location ?? "",
    postalCode: l.postal_code ?? "",
    photos: l.photos ?? [],
  };
}

/** Gleicher Stand? Die Datenbank (jsonb) speichert die Felder in anderer Reihenfolge, deshalb Feld für Feld vergleichen. */
export function sameSnapshot(now: ReturnType<typeof listingSnapshot>, saved: unknown): boolean {
  if (!saved || typeof saved !== "object") return false;
  const before = saved as Record<string, unknown>;
  return Object.entries(now).every(([key, value]) => JSON.stringify(value ?? null) === JSON.stringify(before[key] ?? null));
}

function listingPriceLabel(l: ListingRowLite): string {
  if (l.listing_type === "auction") {
    const parts = [`Auktion ab ${formatEuro(l.start_price_cents ?? 0)}`];
    if (l.buy_now_price_cents) parts.push(`Sofortkauf ${formatEuro(l.buy_now_price_cents)}`);
    return parts.join(", ");
  }
  const base = l.price_cents != null ? formatEuro(l.price_cents) : "Preis nach Absprache";
  return l.listing_type === "negotiable" ? `${base} (Verhandlungsbasis)` : base;
}

/**
 * Jugendliche/r möchte ein Angebot veröffentlichen: legt die Anfrage an die Eltern an (oder meldet,
 * dass sie schon gestellt ist) und wirft OfferApprovalRequired mit einer Meldung für das Kind.
 * Liegt bereits eine gültige Freigabe vor, passiert nichts (die Veröffentlichung darf weiterlaufen).
 */
export async function ensureListingApproval(userId: string, listingId: string): Promise<void> {
  if (!(await isYouth(userId))) return;
  const ctx = await loadChildContext(userId);

  const { data: listing } = await supabaseAdmin
    .from("service_listings")
    .select(LISTING_COLUMNS)
    .eq("id", listingId)
    .eq("helper_id", userId)
    .maybeSingle();
  if (!listing) throw new OfferApprovalRequired("Angebot nicht gefunden.");
  const l = listing as unknown as ListingRowLite;

  // Jugendschutz: nicht vermittelbare Tätigkeiten und gefährlicher Heckenschnitt gehen gar nicht erst an die Eltern.
  const problem = youthActivityProblem(l.service_type, await childAge(userId), l.title, l.description);
  if (problem) throw new OfferApprovalRequired(problem);

  const { data: existing } = await supabaseAdmin
    .from("youth_offer_approvals")
    .select("id, status, expires_at, snapshot")
    .eq("kind", "listing")
    .eq("listing_id", listingId)
    .in("status", ["approved", "pending"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing?.status === "approved") return;
  if (existing?.status === "pending" && existing.expires_at && new Date(existing.expires_at) > new Date()) {
    throw new OfferApprovalRequired(
      "Deine Eltern wurden schon gefragt. Sobald sie dein Angebot in ihrem Eltern-Konto freigeben, wird es veröffentlicht.",
    );
  }

  await supabaseAdmin
    .from("youth_offer_approvals")
    .update({ status: "cancelled", decided_at: new Date().toISOString() })
    .eq("kind", "listing")
    .eq("listing_id", listingId)
    .eq("status", "pending");

  const { data: created, error } = await supabaseAdmin
    .from("youth_offer_approvals")
    .insert({
      child_id: userId,
      kind: "listing",
      listing_id: listingId,
      status: "pending",
      expires_at: expiresAt(),
      snapshot: listingSnapshot(l),
    })
    .select("id")
    .single();
  if (error || !created) throw error ?? new Error("insert_failed");

  const e = escapeHtml;
  const mailed = await sendApprovalMail({
    approvalId: created.id,
    recipients: ctx.recipients,
    childName: ctx.childName,
    badge: "Jugendschutz & Angebotsfreigabe",
    heading: `${ctx.childName} möchte ein Angebot veröffentlichen`,
    intro: `<strong>${e(ctx.childName)}</strong> möchte bei GreenMatch das folgende Angebot einstellen. Es wird erst veröffentlicht, wenn Sie es im Eltern-Konto freigeben. Bitte prüfen Sie die Angaben gemeinsam mit Ihrem Kind:`,
    rows: [
      { label: "Titel", value: e(l.title) },
      { label: "Tätigkeit", value: e(serviceLabel(l.service_type)) },
      ...(l.description ? [{ label: "Beschreibung", value: e(l.description) }] : []),
      { label: "Preis", value: e(listingPriceLabel(l)) },
      { label: "Ort", value: e([l.postal_code, l.location].filter(Boolean).join(" ") || "—") },
      ...(requiresParentAcknowledgement(l.service_type)
        ? [{ label: "Bedingungen für diese Tätigkeit", value: e(activityConditionsText(l.service_type)) }]
        : []),
    ],
    cta: "Angebot im Eltern-Konto prüfen",
  });

  if (!mailed) throw new OfferApprovalRequired(GUARDIAN_MAIL_FAILED);
  throw new OfferApprovalRequired(
    `Wir haben deine Eltern per E-Mail um Freigabe gebeten (${ctx.recipients.map(maskEmail).join(", ")}). Dein Angebot wird veröffentlicht, sobald sie im Eltern-Konto zustimmen.`,
  );
}

// ---------------------------------------------------------------------------
// Gebot auf einen Auftrag
// ---------------------------------------------------------------------------

/**
 * Darf dieses Kind auf den Auftrag bieten? Gebote Jugendlicher legt der Server selbst an, die Regeln der Datenbank für
 * angemeldete Nutzer greifen dabei nicht. Deshalb hier dieselben Prüfungen: Tätigkeit, Zielgruppe, Höchstbetrag und ob beide
 * miteinander zu tun haben dürfen (blockiert, gesperrt, offene schwere Meldung, persönlicher Abgleich, Zustimmung der Eltern).
 */
async function assertBidAllowed(
  userId: string,
  job: { gigId: string; customerId: string; serviceType: string; title: string; description: string | null; scheduledAt: string | null },
  bidCents: number,
) {
  const problem =
    youthActivityProblem(job.serviceType, await childAge(userId), job.title, job.description) ??
    (job.scheduledAt ? schoolMorningProblem(new Date(job.scheduledAt)) : null);
  if (problem) throw new OfferApprovalRequired(problem);

  const [block, max, gig] = await Promise.all([
    supabaseAdmin.rpc("booking_block_reason", { p_buyer: job.customerId, p_helper: userId }),
    supabaseAdmin.rpc("max_gig_budget"),
    supabaseAdmin.from("gigs").select("allowed_age_groups").eq("id", job.gigId).maybeSingle(),
  ]);
  const error = block.error ?? max.error ?? gig.error;
  if (error) throw error;
  // Kein genauer Grund: Er würde verraten, dass jemand blockiert oder gemeldet ist.
  if (block.data) throw new OfferApprovalRequired("Auf diesen Auftrag kannst du zurzeit nicht bieten.");
  const groups = (gig.data?.allowed_age_groups ?? []) as string[];
  if (groups.length > 0 && !groups.includes("helper_youth")) {
    throw new OfferApprovalRequired("Dieser Auftrag ist nicht für Jugendliche ausgeschrieben.");
  }
  if (typeof max.data === "number" && bidCents > max.data) {
    throw new OfferApprovalRequired(`Das Gebot darf höchstens ${formatEuro(max.data)} sein.`);
  }
}

/** Alter heute (deutsche Ortszeit). Am Einsatztag prüft die Datenbank noch einmal mit dem echten Termin. */
async function childAge(userId: string): Promise<number | null> {
  const { data, error } = await supabaseAdmin.from("profile_private").select("birthdate").eq("id", userId).maybeSingle();
  if (error) throw error;
  return ageOn(data?.birthdate, berlinDateKey(new Date()));
}

/**
 * Wann haben die Eltern diesen Auftrag zuletzt abgelehnt oder eine Freigabe zurückgezogen? null = nie.
 * Danach zählt keine ältere Freigabe mehr: Die Eltern müssen wieder gefragt werden.
 */
export async function lastParentRefusal(childId: string, gigId: string): Promise<string | null> {
  const [job, bid] = await Promise.all([
    supabaseAdmin
      .from("verification_requests")
      .select("decided_at")
      .eq("kind", "job_approval")
      .eq("user_id", childId)
      .eq("gig_id", gigId)
      .eq("status", "declined")
      .order("decided_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from("youth_offer_approvals")
      .select("decided_at")
      .eq("kind", "bid")
      .eq("child_id", childId)
      .eq("gig_id", gigId)
      .eq("status", "declined")
      .order("decided_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (job.error) throw job.error;
  if (bid.error) throw bid.error;
  const times = [job.data?.decided_at, bid.data?.decided_at].filter((v): v is string => !!v);
  return times.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] ?? null;
}

/** Das zuerst von den Eltern freigegebene Gebot des Kindes für diesen Auftrag = der Stand, den sie gesehen haben. */
export async function loadFirstApprovedBid(childId: string, gigId: string): Promise<(FirstApproval & { approvalId: string }) | null> {
  const [refusedAt, link] = await Promise.all([
    lastParentRefusal(childId, gigId),
    supabaseAdmin.from("guardian_links").select("guardian_user_id").eq("child_id", childId).eq("status", "active").maybeSingle(),
  ]);
  if (link.error) throw link.error;
  if (!link.data?.guardian_user_id) return null;
  const { data, error } = await supabaseAdmin
    .from("youth_offer_approvals")
    .select("id, bid_cents, snapshot, decided_by")
    .eq("kind", "bid")
    .eq("child_id", childId)
    .eq("gig_id", gigId)
    .eq("status", "approved")
    // nur Freigaben, die die jetzt verknüpften Eltern selbst erteilt haben: keine automatischen, keine früherer Eltern
    .eq("decided_by", link.data.guardian_user_id)
    .gt("decided_at", refusedAt ?? "1970-01-01T00:00:00Z") // Freigaben von vor einer Ablehnung zählen nicht mehr
    .order("decided_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const s = (data.snapshot ?? {}) as { serviceType?: string; location?: string; description?: string | null; when?: string };
  return {
    approvalId: data.id,
    bidCents: data.bid_cents,
    serviceType: s.serviceType ?? null,
    location: s.location ?? null,
    description: s.description ?? null,
    when: s.when ?? null,
  };
}

/** Info an die Eltern, wenn etwas automatisch freigegeben wurde. Keine Aktion nötig. */
async function sendAutoApprovalInfo(input: {
  recipients: string[];
  childName: string;
  heading: string;
  intro: string;
  rows: { label: string; value: string }[];
}) {
  const html = emailTemplate({
    badge: "Jugendschutz & Information",
    heading: input.heading,
    greeting: "Liebe Erziehungsberechtigte,",
    previewText: input.heading,
    bodyLines: [input.intro, "Sie müssen nichts tun. Wenn Sie das nicht möchten, können Sie die Dauerfreigabe im Eltern-Konto jederzeit widerrufen."],
    infoTable: input.rows,
    ctaLabel: "Eltern-Konto öffnen",
    ctaUrl: `${getSiteUrl()}/eltern`,
    footer: "Diese Nachricht dient nur Ihrer Information.",
  });
  await Promise.all(input.recipients.map((to) => sendEmail({ to, subject: input.heading, html }).catch(() => undefined)));
}

/**
 * Prüft, ob das Gebot ohne neue Nachfrage bei den Eltern abgegeben werden darf:
 *  - Dauerfreigabe für den Auftrag oder den Auftraggeber, oder
 *  - die Eltern haben diesen Auftrag schon freigegeben und es ist nur ein weiteres Gebot derselben Verhandlung.
 * Wenn ja, wird das Gebot sofort abgegeben und die Eltern werden nur informiert. Sonst null (dann requestBidApproval).
 */
export async function tryAutoApproveBid(
  userId: string,
  input: { gigId: string; bidCents: number; message: string | null },
): Promise<BidCoverageReason | null> {
  const ctx = await loadChildContext(userId);
  const job = await loadJobDetails(input.gigId);
  if (!job || !["open", "negotiating"].includes(job.gigStatus)) return null;
  try {
    await assertBidAllowed(userId, job, input.bidCents);
  } catch (e) {
    if (e instanceof OfferApprovalRequired) return null; // requestBidApproval meldet den passenden Grund
    throw e;
  }

  const [standing, first, question] = await Promise.all([
    findStandingApproval(userId, job.customerId, input.gigId),
    loadFirstApprovedBid(userId, input.gigId),
    schoolQuestion(userId, job.scheduledAt),
  ]);
  const reason = bidCoverageReason({
    standing,
    first,
    inSchoolTime: question !== null,
    job: {
      gigId: input.gigId,
      customerId: job.customerId,
      serviceType: job.serviceType,
      location: job.publicLocation,
      description: job.description,
      when: job.when,
    },
  });
  if (!reason) return null;

  const nowIso = new Date().toISOString();
  const { data: created, error } = await supabaseAdmin
    .from("youth_offer_approvals")
    .insert({
      child_id: userId,
      kind: "bid",
      gig_id: input.gigId,
      bid_cents: input.bidCents,
      message: input.message,
      status: "approved",
      decided_at: nowIso,
      expires_at: expiresAt(),
      snapshot: {
        title: job.title,
        activity: job.activity,
        serviceType: job.serviceType,
        description: job.description,
        location: job.publicLocation,
        when: job.when,
        auto: reason,
      },
    })
    .select("*")
    .single();
  if (error || !created) throw error ?? new Error("insert_failed");

  try {
    await placeApprovedBid(created as unknown as ApprovalRow);
  } catch (err) {
    // Gebot konnte nicht abgegeben werden: Freigabe zurücknehmen, damit nichts Unfertiges stehen bleibt
    await supabaseAdmin.from("youth_offer_approvals").update({ status: "cancelled", decided_at: nowIso }).eq("id", created.id);
    throw err;
  }

  const e = escapeHtml;
  await sendAutoApprovalInfo({
    recipients: ctx.recipients,
    childName: ctx.childName,
    heading: `${ctx.childName} hat ein Gebot abgegeben (automatisch freigegeben)`,
    intro: `<strong>${e(ctx.childName)}</strong> hat ein Gebot auf einen Auftrag abgegeben. ${e(COVERAGE_TEXT[reason])}`,
    rows: [
      { label: "Auftrag", value: `${e(job.activity)} – ${e(job.title)}` },
      { label: "Auftraggeber", value: `${e(job.customerName)} (${job.customerVerified ? "Identität geprüft" : "nicht verifiziert"})` },
      { label: "Ort", value: e(job.publicLocation) },
      { label: "Termin", value: e(job.when) },
      { label: "Gebot", value: formatEuro(input.bidCents) },
    ],
  });
  return reason;
}

/**
 * Jugendliche/r möchte ein Gebot abgeben: Das Gebot wird NICHT abgegeben, sondern den Eltern vorgelegt.
 * Wirft immer OfferApprovalRequired (Meldung für das Kind) oder VerificationError bei Problemen.
 */
export async function requestBidApproval(
  userId: string,
  input: { gigId: string; bidCents: number; message: string | null },
): Promise<never> {
  const ctx = await loadChildContext(userId);
  const job = await loadJobDetails(input.gigId);
  if (!job) throw new OfferApprovalRequired("Auftrag nicht gefunden.");
  if (!["open", "negotiating"].includes(job.gigStatus)) {
    throw new OfferApprovalRequired("Auf diesen Auftrag kann nicht mehr geboten werden.");
  }

  await assertBidAllowed(userId, job, input.bidCents);

  const { data: dup } = await supabaseAdmin
    .from("youth_offer_approvals")
    .select("id")
    .eq("kind", "bid")
    .eq("child_id", userId)
    .eq("gig_id", input.gigId)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (dup) {
    throw new OfferApprovalRequired(
      "Deine Eltern wurden für dieses Gebot schon gefragt. Sobald sie im Eltern-Konto zustimmen, wird es abgegeben.",
    );
  }
  await supabaseAdmin
    .from("youth_offer_approvals")
    .update({ status: "cancelled", decided_at: new Date().toISOString() })
    .eq("kind", "bid")
    .eq("child_id", userId)
    .eq("gig_id", input.gigId)
    .eq("status", "pending");

  const { data: created, error } = await supabaseAdmin
    .from("youth_offer_approvals")
    .insert({
      child_id: userId,
      kind: "bid",
      gig_id: input.gigId,
      bid_cents: input.bidCents,
      message: input.message,
      status: "pending",
      expires_at: expiresAt(),
      snapshot: {
        title: job.title,
        activity: job.activity,
        serviceType: job.serviceType,
        description: job.description,
        location: job.publicLocation,
        when: job.when,
      },
    })
    .select("id")
    .single();
  if (error || !created) throw error ?? new Error("insert_failed");

  const e = escapeHtml;
  const question = await schoolQuestion(userId, job.scheduledAt);
  const mailed = await sendApprovalMail({
    approvalId: created.id,
    recipients: ctx.recipients,
    childName: ctx.childName,
    badge: "Jugendschutz & Gebotsfreigabe",
    heading: `${ctx.childName} möchte ein Gebot abgeben`,
    intro: `<strong>${e(ctx.childName)}</strong> möchte auf den folgenden Auftrag ein Gebot abgeben. Das Gebot wird erst abgegeben, wenn Sie es im Eltern-Konto freigeben. Danach fragen wir Sie nur noch einmal am Ende, falls noch verhandelt wird – im Eltern-Konto können Sie auch festlegen, nicht mehr gefragt zu werden. Bitte besprechen Sie es gemeinsam:`,
    rows: [
      { label: "Auftrag", value: `${e(job.activity)} – ${e(job.title)}` },
      ...(job.description ? [{ label: "Beschreibung", value: e(job.description) }] : []),
      { label: "Auftraggeber", value: `${e(job.customerName)} (${job.customerVerified ? "Identität geprüft" : "nicht verifiziert"})` },
      { label: "Ort", value: e(job.publicLocation) },
      { label: "Termin", value: e(job.when) },
      ...(question ? [{ label: "Mögliche Schulzeit", value: e(question) }] : []),
      { label: "Gebot", value: formatEuro(input.bidCents) },
      ...(input.message ? [{ label: "Nachricht", value: e(input.message) }] : []),
      ...(requiresParentAcknowledgement(job.serviceType)
        ? [{ label: "Bedingungen für diese Tätigkeit", value: e(activityConditionsText(job.serviceType)) }]
        : []),
    ],
    cta: "Gebot im Eltern-Konto prüfen",
  });

  if (!mailed) throw new OfferApprovalRequired(GUARDIAN_MAIL_FAILED);
  throw new OfferApprovalRequired(
    `Dein Gebot ist noch nicht abgegeben: Wir haben deine Eltern per E-Mail um Freigabe gebeten (${ctx.recipients.map(maskEmail).join(", ")}). Sobald sie im Eltern-Konto zustimmen, wird es abgegeben.`,
  );
}

// ---------------------------------------------------------------------------
// Entscheidung der Eltern
// ---------------------------------------------------------------------------

export async function decideOfferAsGuardian(
  guardianUserId: string,
  approvalId: string,
  decision: "approve" | "decline" | "revoke",
  activityChecked = false,
  remember: RememberChoice = "none",
  askSchoolTime?: boolean,
): Promise<{ state: "approved" | "declined" }> {
  const { data: a, error: loadError } = await supabaseAdmin
    .from("youth_offer_approvals")
    .select("*")
    .eq("id", approvalId)
    .maybeSingle();
  if (loadError) throw loadError;
  if (!a) throw new VerificationError("invalid_request");

  const { data: link } = await supabaseAdmin
    .from("guardian_links")
    .select("id, paused_at")
    .eq("child_id", a.child_id)
    .eq("guardian_user_id", guardianUserId)
    .eq("status", "active")
    .maybeSingle();
  if (!link) throw new VerificationError("forbidden");

  const nowIso = new Date().toISOString();

  if (decision === "revoke") {
    // Zurückziehen: nur freigegebene Angebote (Gebote sind nach Abgabe beim Auftraggeber)
    if (a.kind !== "listing" || a.status !== "approved") throw new VerificationError("not_approved");
    // Erst das Angebot offline nehmen: Scheitert der zweite Schritt, können die Eltern es noch einmal versuchen.
    const { error: offlineError } = await supabaseAdmin
      .from("service_listings")
      .update({ status: "draft" })
      .eq("id", a.listing_id!)
      .eq("status", "active");
    if (offlineError) throw offlineError;
    const { error: revokeError } = await supabaseAdmin
      .from("youth_offer_approvals")
      .update({ status: "declined", decided_at: nowIso, decided_by: guardianUserId })
      .eq("id", a.id);
    if (revokeError) throw revokeError;
    await notifyChild(a.child_id, a.kind, titleOf(a), false, true);
    return { state: "declined" };
  }

  if (a.status !== "pending") throw new VerificationError("already_decided");
  if (a.expires_at && new Date(a.expires_at) < new Date()) {
    await supabaseAdmin.from("youth_offer_approvals").update({ status: "expired", decided_at: nowIso }).eq("id", a.id);
    throw new VerificationError("expired");
  }

  // Nur solange die Anfrage noch offen ist: Zwei gleichzeitige Entscheidungen dürfen sich nicht überschreiben.
  const decide = async (status: "approved" | "declined") => {
    const { data: updated, error } = await supabaseAdmin
      .from("youth_offer_approvals")
      .update({ status, decided_at: nowIso, decided_by: guardianUserId })
      .eq("id", a.id)
      .eq("status", "pending")
      .select("id");
    if (error) throw error;
    if (!updated?.length) throw new VerificationError("already_decided");
  };

  if (decision === "decline") {
    await decide("declined");
    await notifyChild(a.child_id, a.kind, titleOf(a), false, false);
    return { state: "declined" };
  }

  // approve
  if (a.gig_id) {
    // Wer den Auftrag selbst vergibt, kann das Gebot nicht als Elternteil freigeben.
    const { data: own } = await supabaseAdmin.from("gigs").select("customer_id").eq("id", a.gig_id).maybeSingle();
    if (own?.customer_id === guardianUserId) throw new VerificationError("forbidden");
  }
  if (link.paused_at) throw new VerificationError("account_paused");
  if (requiresParentAcknowledgement((a.snapshot as { serviceType?: string } | null)?.serviceType) && !activityChecked) {
    throw new VerificationError("activity_check_required");
  }
  if (a.kind === "listing") {
    const { data: listing } = await supabaseAdmin
      .from("service_listings")
      .select(LISTING_COLUMNS)
      .eq("id", a.listing_id!)
      .maybeSingle();
    if (!listing) throw new VerificationError("offer_gone");
    // Hat das Kind das Angebot seit der Anfrage geändert, haben die Eltern die neuen Angaben nicht gesehen.
    if (!sameSnapshot(listingSnapshot(listing as unknown as ListingRowLite), a.snapshot)) {
      await supabaseAdmin.from("youth_offer_approvals").update({ status: "cancelled", decided_at: nowIso }).eq("id", a.id);
      throw new VerificationError("offer_changed");
    }
    await decide("approved");
    // Service-Role: der Datenbank-Trigger lässt die Veröffentlichung jetzt zu (Freigabe liegt vor).
    const { error } = await supabaseAdmin
      .from("service_listings")
      .update({ status: "active" })
      .eq("id", a.listing_id!)
      .eq("status", "draft");
    if (error) throw error;
  } else {
    // Erst die Entscheidung festhalten, dann das Gebot abgeben: Sagt der andere Elternteil im selben Moment Nein, gewinnt nur eine
    // Entscheidung. Lässt sich das Gebot nicht abgeben, ist die Anfrage wieder offen.
    await decide("approved");
    try {
      await placeApprovedBid(a);
    } catch (e) {
      await supabaseAdmin
        .from("youth_offer_approvals")
        .update({ status: "pending", decided_at: null, decided_by: null })
        .eq("id", a.id)
        .eq("status", "approved");
      throw e;
    }
    // Dauerfreigabe, falls die Eltern "nicht mehr fragen" gewählt haben
    if (remember !== "none" && a.gig_id) {
      const job = await loadJobDetails(a.gig_id);
      if (job) {
        await rememberDecision({
          guardianUserId,
          childId: a.child_id,
          gigId: a.gig_id,
          customerId: job.customerId,
          serviceType: job.serviceType,
          remember,
          askSchoolTime,
        });
      }
    }
  }
  await notifyChild(a.child_id, a.kind, titleOf(a), true, false);
  return { state: "approved" };
}

type ApprovalRow = {
  id: string;
  child_id: string;
  kind: string;
  gig_id: string | null;
  listing_id: string | null;
  bid_cents: number | null;
  message: string | null;
  snapshot: unknown;
};

function titleOf(a: ApprovalRow): string {
  const s = (a.snapshot ?? {}) as { title?: string };
  return s.title || (a.kind === "bid" ? "Gebot" : "Angebot");
}

/** Gibt das freigegebene Gebot ab (Service-Role) und informiert den Auftraggeber. */
async function placeApprovedBid(a: ApprovalRow): Promise<void> {
  const job = a.gig_id ? await loadJobDetails(a.gig_id) : null;
  if (!job || !["open", "negotiating"].includes(job.gigStatus)) throw new VerificationError("offer_gone");
  if (a.bid_cents == null) throw new VerificationError("invalid_request");
  // Zwischen Anfrage und Freigabe können Tage liegen: Inzwischen kann der Auftraggeber blockiert, gemeldet oder gesperrt sein.
  try {
    await assertBidAllowed(a.child_id, job, a.bid_cents);
  } catch (e) {
    if (e instanceof OfferApprovalRequired) throw new VerificationError("bid_not_allowed");
    throw e;
  }

  // Läuft schon eine Verhandlung (z. B. Gegenangebot des Kunden), wird sie fortgesetzt statt ein zweites
  // Gebot anzulegen.
  const { data: running, error: runningError } = await supabaseAdmin
    .from("negotiations")
    .select("id")
    .eq("gig_id", a.gig_id!)
    .eq("helper_id", a.child_id)
    .in("status", ["pending", "countered"])
    .maybeSingle();
  if (runningError) throw runningError;
  if (running) {
    const { data: updated, error } = await supabaseAdmin
      .from("negotiations")
      .update({ bid_cents: a.bid_cents, counter_bid_cents: null, message: a.message, status: "pending" })
      .eq("id", running.id)
      .in("status", ["pending", "countered"])
      .select("id");
    if (error) throw error;
    // Im selben Moment angenommen oder beendet: nicht wieder aufmachen.
    if (!updated?.length) throw new VerificationError("offer_gone");
  } else {
    const { error } = await supabaseAdmin.from("negotiations").insert({
      gig_id: a.gig_id!,
      helper_id: a.child_id,
      bid_cents: a.bid_cents,
      message: a.message,
      status: "pending",
    });
    if (error) throw error;
  }
  await supabaseAdmin.from("gigs").update({ status: "negotiating" }).eq("id", a.gig_id!).eq("status", "open");

  const { data: child } = await supabaseAdmin.from("profiles").select("display_name").eq("id", a.child_id).maybeSingle();
  const name = child?.display_name?.trim() || "Ein Helfer";
  const amount = formatEuro(a.bid_cents);
  await notifyUserByEmail({
    userId: job.customerId,
    category: "new_bid",
    subject: `Neues Gebot für "${job.title}"`,
    html: emailTemplate({
      heading: "Du hast ein neues Gebot erhalten",
      bodyLines: [`${escapeHtml(name)} hat ${amount} für deinen Auftrag „${escapeHtml(job.title)}“ geboten.`],
      ctaLabel: "Gebot ansehen",
      ctaPath: "/my-gigs",
    }),
    inApp: { title: "Neues Gebot erhalten", body: `${name} hat ${amount} für „${job.title}“ geboten.`, link: "/my-gigs" },
  });
}

async function notifyChild(childId: string, kind: string, title: string, approved: boolean, revoked: boolean) {
  const what = kind === "bid" ? "dein Gebot" : "dein Angebot";
  const heading = approved
    ? `Deine Eltern haben ${what} freigegeben`
    : revoked
      ? `Deine Eltern haben die Freigabe für ${what} zurückgezogen`
      : `Deine Eltern haben ${what} nicht freigegeben`;
  const body = approved
    ? kind === "bid"
      ? `Das Gebot für „${escapeHtml(title)}“ wurde abgegeben.`
      : `„${escapeHtml(title)}“ ist jetzt veröffentlicht.`
    : `„${escapeHtml(title)}“ wurde nicht ${revoked ? "mehr " : ""}freigegeben. Sprich am besten mit deinen Eltern darüber.`;
  await notifyUserByEmail({
    userId: childId,
    category: "gig_updates",
    subject: heading,
    html: emailTemplate({
      heading,
      bodyLines: [body],
      ctaLabel: kind === "bid" ? "Zum Marktplatz" : "Zu meinen Angeboten",
      ctaPath: kind === "bid" ? "/marketplace" : "/sell",
    }),
    inApp: { title: heading, body: title, link: kind === "bid" ? "/marketplace" : "/sell" },
  });
}

// ---------------------------------------------------------------------------
// Eltern-Konto: Übersicht
// ---------------------------------------------------------------------------

function autoReasonText(reason: string | undefined | null): string | null {
  if (!reason) return null;
  return (COVERAGE_TEXT as Record<string, string>)[reason] ?? "Automatisch freigegeben.";
}

export async function listOffersForChild(childId: string): Promise<GuardianOfferItem[]> {
  const { data: rows, error } = await supabaseAdmin
    .from("youth_offer_approvals")
    .select("*")
    .eq("child_id", childId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) throw error;

  const items: GuardianOfferItem[] = [];
  for (const a of rows ?? []) {
    const status: GuardianOfferItem["status"] =
      a.status === "pending" && a.expires_at && new Date(a.expires_at) < new Date()
        ? "expired"
        : (a.status as GuardianOfferItem["status"]);

    if (a.kind === "listing") {
      const s = (a.snapshot ?? {}) as {
        title?: string; description?: string; serviceType?: string; listingType?: string;
        price?: number | null; startPrice?: number | null; buyNowPrice?: number | null;
        location?: string; postalCode?: string; photos?: string[];
      };
      const asRow = {
        listing_type: s.listingType ?? "fixed_price",
        price_cents: s.price ?? null,
        start_price_cents: s.startPrice ?? null,
        buy_now_price_cents: s.buyNowPrice ?? null,
      } as ListingRowLite;
      items.push({
        approvalId: a.id,
        kind: "listing",
        status,
        createdAt: a.created_at,
        expiresAt: a.expires_at,
        title: s.title ?? "Angebot",
        activity: serviceLabel(s.serviceType ?? ""),
        description: s.description?.trim() || null,
        location: [s.postalCode, s.location].filter(Boolean).join(" ") || null,
        priceLabel: listingPriceLabel(asRow),
        message: null,
        customerName: null,
        customerVerified: null,
        when: null,
        photoCount: (s.photos ?? []).length,
        serviceType: s.serviceType ?? "",
        autoReason: null,
        schoolQuestion: null,
      });
    } else {
      const job = a.gig_id ? await loadJobDetails(a.gig_id) : null;
      const s = (a.snapshot ?? {}) as { title?: string; activity?: string; description?: string | null; location?: string; when?: string };
      items.push({
        approvalId: a.id,
        kind: "bid",
        status,
        createdAt: a.created_at,
        expiresAt: a.expires_at,
        title: job?.title ?? s.title ?? "Auftrag",
        activity: job?.activity ?? s.activity ?? "",
        description: (job?.description ?? s.description) || null,
        location: job?.publicLocation ?? s.location ?? null,
        priceLabel: a.bid_cents != null ? formatEuro(a.bid_cents) : "—",
        message: a.message,
        customerName: job?.customerName ?? null,
        customerVerified: job ? job.customerVerified : null,
        when: job?.when ?? s.when ?? null,
        photoCount: 0,
        serviceType: (s as { serviceType?: string }).serviceType ?? job?.serviceType ?? "",
        autoReason: autoReasonText((a.snapshot as { auto?: string } | null)?.auto),
        schoolQuestion: status === "pending" ? await schoolQuestion(childId, job?.scheduledAt ?? null) : null,
      });
    }
  }
  return items;
}
