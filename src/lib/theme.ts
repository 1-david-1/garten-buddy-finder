import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const STORAGE_KEY = "greenmatch.theme";
const CHANGED = "greenmatch-theme";

/**
 * Läuft im <head>, bevor etwas zu sehen ist. Sonst würde die Seite im dunklen Design beim Laden kurz hell aufblitzen.
 */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${STORAGE_KEY}")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

const current = (): Theme => (document.documentElement.classList.contains("dark") ? "dark" : "light");

export function setTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* ohne Speicher gilt die Wahl bis zum Neuladen */
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  // In einem anderen Tab umgestellt: hier mitziehen
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    document.documentElement.classList.toggle("dark", e.newValue === "dark");
    onChange();
  };
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Helles oder dunkles Design. Hell ist die Vorgabe, gemerkt wird die Wahl auf dem Gerät. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, current, (): Theme => "light");
  return { theme, setTheme };
}
