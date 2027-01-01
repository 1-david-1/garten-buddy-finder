import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useBlocker } from "@tanstack/react-router";
import { AskFirst } from "@/components/simple/simple-parts";
import { useI18n } from "@/lib/i18n";

interface Unsaved {
  mark: (key: string, dirty: boolean) => void;
  /** Führt etwas erst nach einer Rückfrage aus, wenn sonst Eingaben verloren gingen. form: nur dieses Formular schließt sich. */
  guard: (action: () => void, form?: string) => void;
}

const UnsavedContext = createContext<Unsaved>({
  mark: () => {},
  guard: (action) => action(),
});

export const useUnsavedGuard = () => useContext(UnsavedContext).guard;

/**
 * Meldet ein angefangenes Formular an. Solange es abgeschickt wird und danach muss dirty false sein: „noch nicht abgeschickt“
 * wäre dann falsch.
 */
export function useUnsaved(key: string, dirty: boolean): void {
  const { mark } = useContext(UnsavedContext);
  useEffect(() => {
    mark(key, dirty);
    return () => mark(key, false);
  }, [mark, key, dirty]);
}

/** Fragt nach, bevor ein versehentlicher Tipp ein halb ausgefülltes Formular löscht. */
export function UnsavedGuard({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const open = useRef(new Set<string>());
  const [waiting, setWaiting] = useState<{
    action: () => void;
    form?: string;
  } | null>(null);

  const mark = useCallback((key: string, dirty: boolean) => {
    if (dirty) open.current.add(key);
    else open.current.delete(key);
  }, []);
  const guard = useCallback((action: () => void, form?: string) => {
    const asks = form ? open.current.has(form) : open.current.size > 0;
    if (asks) setWaiting({ action, form });
    else action();
  }, []);
  const value = useMemo(() => ({ mark, guard }), [mark, guard]);

  const blocker = useBlocker({
    // Zur Anmeldung geht es nur, wenn die Sitzung zu Ende ist. Dann muss die Seite samt Eingaben verschwinden.
    shouldBlockFn: ({ next }) =>
      open.current.size > 0 && !(next.pathname as string).startsWith("/auth"),
    enableBeforeUnload: () => open.current.size > 0,
    withResolver: true,
  });

  return (
    <UnsavedContext.Provider value={value}>
      {children}
      <AskFirst
        open={!!waiting || blocker.status === "blocked"}
        title={t("app.simpleView.leaveTitle")}
        text={t("app.simpleView.leaveText")}
        yes={t("app.simpleView.leaveYes")}
        no={t("app.simpleView.leaveNo")}
        danger
        pending={false}
        onYes={() => {
          // Bleibt die Seite offen, sind die anderen Formulare darauf weiter geschützt.
          if (waiting?.form) open.current.delete(waiting.form);
          else open.current.clear();
          setWaiting(null);
          waiting?.action();
          blocker.proceed?.();
        }}
        onClose={() => {
          setWaiting(null);
          blocker.reset?.();
        }}
      />
    </UnsavedContext.Provider>
  );
}
