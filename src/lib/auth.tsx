import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { addressOf } from "@/lib/address";
import { useI18n } from "@/lib/i18n";

type AuthCtx = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthCtx>({
  user: null,
  session: null,
  loading: true,
  signOut: async () => {},
});

const SIGN_OUT_TIMEOUT_MS = 6000;

/** Entfernt die Anmeldung von diesem Gerät, auch wenn der Server nicht erreichbar ist. */
export function removeStoredSession(): void {
  for (const key of Object.keys(localStorage)) {
    if (/^sb-.+-auth-token/.test(key)) localStorage.removeItem(key);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { setAddress } = useI18n();
  const lastUserId = useRef<string | null>(null);
  const signingOut = useRef(false);

  // Ist ein Link aus einer E-Mail abgelaufen, landet man auf der Startseite und der Grund steht nur hinter dem #.
  // Die Anmeldeseite kann ihn erklären.
  useEffect(() => {
    const { pathname, hash } = window.location;
    if (pathname === "/" && hash.includes("error_code=")) {
      navigate({ to: "/auth", hash: hash.slice(1), replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    try {
      const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
        // Der Link aus „Passwort vergessen“ führt immer zum neuen Passwort, egal auf welcher Seite er ankommt.
        if (event === "PASSWORD_RECOVERY") navigate({ to: "/passwort-neu", replace: true });
        // Abgemeldet oder anderes Konto: Zwischengespeicherte Daten der vorigen Person (Name, Chats, Einwilligungen)
        // dürfen auf einem gemeinsam genutzten Gerät nicht stehen bleiben.
        const nextId = s?.user.id ?? null;
        const previousId = lastUserId.current;
        lastUserId.current = nextId;
        if (previousId !== nextId) {
          if (previousId) {
            queryClient.clear();
            // Die Anrede gehört zur Person, nicht zum Gerät.
            setAddress(null);
          }
          // Auch beim Anmelden: Die zuletzt offene Seite wandert erst beim Verlassen in den Speicher des Routers.
          router.clearCache();
          // In einem anderen Tab abgemeldet oder als jemand anderes angemeldet: Der Seitenschutz läuft neu und schließt
          // offene persönliche Seiten samt halb ausgefüllter Formulare.
          if (previousId && (nextId || !signingOut.current)) void router.invalidate();
        }
        const address = addressOf(s?.user.user_metadata);
        if (address) setAddress(address);
        setSession(s);
        setLoading(false);
      });
      supabase.auth
        .getSession()
        .then(({ data }) => {
          setSession(data?.session ?? null);
          setLoading(false);
        })
        .catch((err) => {
          console.warn("[Auth] Failed to fetch session:", err);
          setLoading(false);
        });
      return () => {
        sub?.subscription?.unsubscribe();
      };
    } catch (err) {
      console.warn("[Auth] Supabase auth initialization failed:", err);
      setLoading(false);
    }
  }, [navigate, queryClient, router, setAddress]);

  const signOut = async () => {
    signingOut.current = true;
    try {
      // Ohne Verbindung und mit abgelaufener Anmeldung hängt der Aufruf und lässt die Anmeldung im Gerät stehen.
      const offline = new Promise<{ error: Error }>((resolve) =>
        setTimeout(() => resolve({ error: new Error("timeout") }), SIGN_OUT_TIMEOUT_MS),
      );
      const { error } = await Promise.race([supabase.auth.signOut(), offline]).catch((e: Error) => ({ error: e }));
      if (error) {
        console.warn("[Auth] Sign out failed, removing the session from this device:", error);
        removeStoredSession();
        lastUserId.current = null;
        queryClient.clear();
        router.clearCache();
        setSession(null);
      }
    } finally {
      signingOut.current = false;
    }
  };

  return (
    <Ctx.Provider value={{ user: session?.user ?? null, session, loading, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  return useContext(Ctx);
}
