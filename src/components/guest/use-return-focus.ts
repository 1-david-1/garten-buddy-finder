import { useRef } from "react";

/**
 * Fenster ohne eigenen DialogTrigger lassen die Tastatur nach dem Schließen am Seitenanfang stehen. Damit geht es dort weiter,
 * wo das Fenster aufging. Die beiden Funktionen gehören an DialogContent.
 */
export function useReturnFocus() {
  const from = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => {
      from.current = document.activeElement as HTMLElement | null;
    },
    onCloseAutoFocus: (e: Event) => {
      e.preventDefault();
      if (from.current?.isConnected) from.current.focus();
    },
  };
}
