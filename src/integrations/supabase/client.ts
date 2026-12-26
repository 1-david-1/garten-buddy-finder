// Ursprünglich automatisch erzeugt. Beim Neuerzeugen die Funktion acceptSessionFromUrl wieder übernehmen.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

function isNewSupabaseApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );

    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }

    // New Supabase API keys are opaque strings, not bearer JWTs.
    if (
      isNewSupabaseApiKey(supabaseKey) &&
      headers.get("Authorization") === `Bearer ${supabaseKey}`
    ) {
      headers.delete("Authorization");
    }

    headers.set("apikey", supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

/**
 * Links aus Anmelde-Mails bringen die Anmeldung hinter dem # mit. Ist hier schon jemand angemeldet, wird das ignoriert:
 * Sonst könnte ein zugeschickter Link die Person unbemerkt in ein fremdes Konto umschalten, und alles, was sie dann
 * eingibt (Adresse, Nachrichten, Ausweisfoto), landet dort.
 */
function acceptSessionFromUrl(_url: URL, params: { [parameter: string]: string }): boolean {
  if (params.error || params.error_description || params.error_code) return true;
  if (!params.access_token) return false;
  return !Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key) && !!localStorage.getItem(key));
}

function createSupabaseClient() {
  // Use import.meta.env for client-side (Vite build-time replacement)
  // Fall back to process.env for SSR (server-side rendering)
  const SUPABASE_URL =
    import.meta.env.VITE_SUPABASE_URL ||
    (typeof process !== "undefined"
      ? process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
      : undefined) ||
    "https://placeholder-project.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    (typeof process !== "undefined"
      ? process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY
      : undefined) ||
    "placeholder-key";

  if (SUPABASE_URL === "https://placeholder-project.supabase.co") {
    console.warn(
      "[Supabase] Missing SUPABASE_URL / VITE_SUPABASE_URL environment variable. Operating with fallback client.",
    );
  }

  return createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: {
      fetch: createSupabaseFetch(SUPABASE_PUBLISHABLE_KEY),
    },
    auth: {
      storage: typeof window !== "undefined" ? localStorage : undefined,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: acceptSessionFromUrl,
    },
  });
}

let _supabase: ReturnType<typeof createSupabaseClient> | undefined;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";
export const supabase = new Proxy({} as ReturnType<typeof createSupabaseClient>, {
  get(_, prop, receiver) {
    if (!_supabase) _supabase = createSupabaseClient();
    return Reflect.get(_supabase, prop, receiver);
  },
});
