import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { JobAddress } from "@/components/booking/job-address-fields";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  checkFreiburgAddress,
  describeAddressIssues,
  splitAddress,
} from "@/lib/address-rules";
import { GIG_DISTRICTS, isGigDistrict } from "@/lib/gig-location";
import { parseInput } from "@/lib/validation";

const savedAddressSchema = z.object({
  address: z.string().trim().min(1, "Bitte gib eine Adresse an.").max(250),
  /** Fehlt sie, gilt wie bei der Terminbuchung die PLZ aus der Adresse oder dem Profil. */
  postalCode: z.string().trim().max(10).optional(),
  district: z.enum(GIG_DISTRICTS, {
    message: "Bitte wähle den Stadtteil aus der Liste.",
  }),
});

/** Die Tabelle fehlt (Migration 20261230200000 nicht eingespielt): Postgres- und PostgREST-Meldung */
const isMissingTable = (error: { code?: string }) =>
  error.code === "42P01" || error.code === "PGRST205";

async function isCustomer(userId: string): Promise<boolean> {
  const { supabaseAdmin } =
    await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (error) throw error;
  return (data ?? []).some((r) => r.role === "customer");
}

/** Die eigene gespeicherte Adresse. available: Darf und kann diese Person überhaupt eine speichern? */
export const getSavedAddress = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{ available: boolean; address: JobAddress | null }> => {
      if (!(await isCustomer(context.userId)))
        return { available: false, address: null };
      const { supabaseAdmin } =
        await import("@/integrations/supabase/client.server");
      const { data, error } = await supabaseAdmin
        .from("saved_addresses")
        .select("address, postal_code, district")
        .eq("user_id", context.userId)
        .maybeSingle();
      if (error) {
        if (isMissingTable(error)) return { available: false, address: null };
        throw error;
      }
      return {
        available: true,
        address: data
          ? {
              address: data.address,
              postalCode: data.postal_code,
              district: isGigDistrict(data.district) ? data.district : "",
            }
          : null,
      };
    },
  );

/** Speichert die Adresse oder ersetzt die bisherige. Bestehende Aufträge behalten ihre eigene. */
export const saveAddress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: unknown) => parseInput(savedAddressSchema, data))
  .handler(async ({ context, data }) => {
    const { userId } = context;
    const { enforceUserRateLimit } =
      await import("@/lib/server/rate-limit.server");
    await enforceUserRateLimit(userId, "saved_address", 30, 3600);
    if (!(await isCustomer(userId)))
      throw new Error("Nur Auftraggeber können eine Adresse speichern.");
    const { supabaseAdmin } =
      await import("@/integrations/supabase/client.server");
    let postalCode = data.postalCode || splitAddress(data.address).postalCode;
    if (!postalCode) {
      const { data: me, error } = await supabaseAdmin
        .from("profiles")
        .select("postal_code")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      postalCode = me?.postal_code ?? null;
    }
    const check = checkFreiburgAddress(data.address, postalCode);
    if (!check.ok) throw new Error(describeAddressIssues(check));
    const { error } = await supabaseAdmin.from("saved_addresses").upsert(
      {
        user_id: userId,
        address: check.normalizedAddress as string,
        postal_code: check.postalCode as string,
        district: data.district,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) throw error;
    return { ok: true as const };
  });

export const deleteSavedAddress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } =
      await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("saved_addresses")
      .delete()
      .eq("user_id", context.userId);
    if (error) throw error;
    return { ok: true as const };
  });
