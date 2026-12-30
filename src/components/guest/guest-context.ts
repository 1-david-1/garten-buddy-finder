import { createContext, useContext } from "react";
import type { GuestRole, GuestWish } from "@/lib/guest";

export interface GuestMode {
  role: GuestRole;
  /** Öffnet das Fenster zum Registrieren */
  ask: (wish: GuestWish) => void;
  switchRole: (role: GuestRole) => void;
}

export const GuestContext = createContext<GuestMode | null>(null);

/** null: Die Person ist angemeldet, alles läuft wie immer. */
export const useGuest = () => useContext(GuestContext);
