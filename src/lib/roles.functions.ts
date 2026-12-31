import { createServerFn } from "@tanstack/react-start";
import { businessNameSchema, displayNameSchema, optionalCitySchema } from "@/lib/sanitize";
import { assertCustomerInFreiburgArea } from "@/lib/freiburg-area";
import { parseInput, vatIdSchema } from "@/lib/validation";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const roleEnum = z.enum(["customer", "helper_youth", "helper_adult", "helper_pro"]);

const OnboardingSchema = z.object({
  role: roleEnum,
  displayName: displayNameSchema,
  city: optionalCitySchema.optional().nullable(),
  postalCode: z.string().max(20).optional().nullable(),
  birthdate: z.string().optional().nullable(), // ISO date
  businessName: businessNameSchema.optional().nullable(),
  vatId: vatIdSchema.optional().nullable(),
  guardianEmail: z.string().email().optional().nullable(),
  language: z.enum(["de", "en"]).default("de"),
});

const ALREADY_SET_UP =
  "Dein Konto ist schon eingerichtet. Wenn du auf der anderen Seite mitmachen möchtest, lege bitte ein zweites Konto mit einer anderen E-Mail-Adresse an.";

export const completeOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => parseInput(OnboardingSchema, input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { assertServiceRole } = await import("@/lib/server/service-role.server");
    await assertServiceRole();

    // Ein Konto, eine Rolle: Mit einer zweiten Rolle ließen sich Alters- und Eltern-Regeln umgehen.
    const { data: existingRoles, error: existingError } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    if (existingError) throw existingError;
    if ((existingRoles ?? []).some((r) => r.role !== "admin")) {
      throw new Error(ALREADY_SET_UP);
    }

    // Altersprüfung für alle Helfer-Rollen. Das Geburtsdatum ist serverseitig Pflicht
    // (vorher konnte man es per direktem Aufruf weglassen und als Minderjährige/r
    // die Rolle "Nachbar 18+" wählen). Es bleibt eine Selbstauskunft - die
    // eigentliche Absicherung für Jugendliche ist die Zustimmung der Eltern.
    if (
      data.role === "helper_youth" ||
      data.role === "helper_adult" ||
      data.role === "helper_pro"
    ) {
      if (!data.birthdate) throw new Error("Bitte gib dein Geburtsdatum an.");
      const age = ageFromISO(data.birthdate);
      if (Number.isNaN(age) || age < 13) throw new Error("Für ein Helfer-Konto musst du mindestens 13 Jahre alt sein. Bitte prüfe dein Geburtsdatum.");
      if (data.role === "helper_youth") {
        if (age > 17) throw new Error("Du bist schon 18 oder älter. Bitte wähle „Nachbar 18+“.");
        // Die E-Mail der Eltern ist hier optional: Beim Verifizieren kann sie eingegeben
        // werden - oder man wählt "ohne E-Mail" und gibt den Einladungslink selbst weiter.
      } else if (age < 18) {
        throw new Error("Für dieses Konto musst du mindestens 18 Jahre alt sein. Zwischen 13 und 17 wähle bitte das Jugend-Konto.");
      }
    }
    if (data.role === "helper_pro") {
      if (!data.businessName || !data.vatId) throw new Error("Bitte gib deinen Firmennamen und deine USt-ID an.");
    }

    // Auftraggeber: nur Freiburg ± 10 km (Pilot). Stadt + PLZ Pflicht.
    let postalCode = data.postalCode ?? null;
    const city = data.city ?? null;
    if (data.role === "customer") {
      if (!city?.trim()) {
        throw new Error("Bitte gib deine Stadt an (Freiburg oder Umgebung, max. 10 km).");
      }
      postalCode = assertCustomerInFreiburgArea(postalCode);
    }

    // Das Profil entsteht bei der Registrierung (Datenbank-Trigger). Fehlt es ausnahmsweise, legt der Server es an.
    const { error: missingErr } = await supabaseAdmin
      .from("profiles")
      .upsert({ id: userId, display_name: data.displayName }, { onConflict: "id", ignoreDuplicates: true });
    if (missingErr) throw missingErr;
    const { error: pErr } = await supabase
      .from("profiles")
      .update({
        display_name: data.displayName,
        city,
        postal_code: postalCode,
        business_name: data.businessName ?? null,
        ust_id: data.vatId || null,
        language: data.language,
      })
      .eq("id", userId);
    if (pErr) throw pErr;

    // birthdate + guardian_email are sensitive (exact age, a minor's parent
    // contact) — kept out of the publicly-readable profiles table.
    const { error: ppErr } = await supabase.from("profile_private").upsert(
      {
        id: userId,
        birthdate: data.birthdate ?? null,
        guardian_email: data.guardianEmail ?? null,
      },
      { onConflict: "id" },
    );
    if (ppErr) throw ppErr;

    // Insert role — user_roles has a unique(user_id, role) so use upsert semantics
    // Rollen schreibt nur der Server, nach den Prüfungen oben. Clients dürfen user_roles nicht mehr
    // direkt beschreiben (Migration 20261030000100_role_and_guardian_email_lock.sql). Vorher konnte
    // sich jeder per API Rollen selbst geben und so die Altersprüfung umgehen.
    const { error: rErr } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: userId, role: data.role });
    if (rErr) {
      if (!String(rErr.message).includes("duplicate")) throw rErr;
      // Zwei Anfragen gleichzeitig: in Ordnung, wenn dieselbe Rolle schon da ist. Eine zweite Rolle lehnt die Datenbank ab.
      const { data: same } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", data.role)
        .maybeSingle();
      if (!same) throw new Error(ALREADY_SET_UP);
    }

    // Jugendliche werden über Unterlagen verifiziert (Profil → Verifizierung).
    return { ok: true, role: data.role };
  });

export const getMyRoles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (error) throw error;
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("display_name, city, language")
      .eq("id", context.userId)
      .maybeSingle();
    return { roles: (data ?? []).map((r) => r.role as string), profile };
  });

function ageFromISO(iso: string): number {
  const d = new Date(iso);
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--;
  return a;
}
