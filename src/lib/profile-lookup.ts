import type { SupabaseClient } from "@supabase/supabase-js";
import { inChunks, rowsOf } from "@/lib/chunks";

/**
 * Loads public profile data for user IDs without relying on a PostgREST
 * relationship between a domain table and `profiles`.
 */
export async function fetchProfilesByIds(
  supabase: SupabaseClient,
  ids: (string | null | undefined)[],
): Promise<
  Map<
    string,
    {
      id: string;
      displayName: string;
      city: string | null;
      verifiedAt: string | null;
    }
  >
> {
  const uniqueIds = [...new Set(ids.filter((id): id is string => !!id))];
  const profiles = new Map<
    string,
    {
      id: string;
      displayName: string;
      city: string | null;
      verifiedAt: string | null;
    }
  >();

  if (uniqueIds.length === 0) return profiles;

  const rows = await inChunks(uniqueIds, (part) =>
    rowsOf(supabase.from("profiles").select("id, display_name, city, verified_at").in("id", part)),
  );

  for (const profile of rows) {
    profiles.set(profile.id, {
      id: profile.id,
      displayName: profile.display_name ?? "",
      city: profile.city,
      verifiedAt: profile.verified_at,
    });
  }

  return profiles;
}

/** Wer von diesen Personen ist gewerblicher Helfer (eigene Angabe bei der Registrierung)? */
export async function fetchBusinessIds(supabase: SupabaseClient, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await inChunks(ids, (part) =>
    rowsOf(supabase.from("user_roles").select("user_id").eq("role", "helper_pro").in("user_id", part)),
  );
  return new Set(rows.map((r) => r.user_id as string));
}
