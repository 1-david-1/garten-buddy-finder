import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const lastUserId = useRef<string | null>(null);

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
        if (lastUserId.current && lastUserId.current !== nextId) queryClient.clear();
        lastUserId.current = nextId;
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
  }, [navigate, queryClient]);

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn("[Auth] Sign out failed:", err);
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
