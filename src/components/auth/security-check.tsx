import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { addressMessage } from "@/lib/address";
import { useI18n } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { CHECK_TEXT, CheckGate, loadTurnstile, TURNSTILE_SITE_KEY, type CheckAction, type CheckState } from "@/lib/turnstile";
import { cn } from "@/lib/utils";

/** Ein Ergebnis je Formular: gate.take() vor dem Absenden, gate.renew() danach. */
export function useSecurityCheck(): CheckGate {
  const [gate] = useState(() => new CheckGate());
  return gate;
}

const HINT: Partial<Record<CheckState, string>> = {
  interactive: CHECK_TEXT.tick,
  expired: CHECK_TEXT.expired,
  failed: CHECK_TEXT.blocked,
};

/**
 * Sicherheitsprüfung von Cloudflare. Meist läuft sie von selbst durch, nur im Zweifel ist ein Häkchen nötig.
 * quiet: nur sichtbar, wenn jemand etwas tun muss. formal: Seite, die immer auf Deutsch ist und siezt (Eltern).
 */
export function SecurityCheck({
  gate,
  action,
  quiet = false,
  formal = false,
}: {
  gate: CheckGate;
  action: CheckAction;
  quiet?: boolean;
  formal?: boolean;
}) {
  const { tm, locale } = useI18n();
  const { theme } = useTheme();
  const state = useSyncExternalStore(gate.subscribe, gate.getState, gate.getState);
  const box = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const language = formal ? "de" : locale;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let gone = false;
    let remove = () => {};
    loadTurnstile().then(
      (api) => {
        if (gone) return;
        const id = api.render(el, {
          sitekey: TURNSTILE_SITE_KEY,
          action,
          language,
          theme,
          // Die breite Fassung braucht 300 px, auf sehr schmalen Handys passt nur die kleine.
          size: el.clientWidth < 300 ? "compact" : "flexible",
          appearance: quiet ? "interaction-only" : "always",
          "response-field": false,
          callback: (token: string) => gate.solved(token),
          "expired-callback": () => gate.expired(),
          "timeout-callback": () => gate.expired(),
          "before-interactive-callback": () => gate.interactive(),
          "unsupported-callback": () => gate.failed(),
          "error-callback": (code: string) => {
            console.warn("[turnstile]", code);
            gate.failed();
            return true;
          },
        });
        if (!id) return gate.failed();
        gate.attach(() => api.reset(id));
        remove = () => api.remove(id);
      },
      () => !gone && gate.failed(),
    );
    return () => {
      gone = true;
      remove();
      gate.detach();
    };
  }, [gate, action, language, theme, quiet, attempt]);

  const say = (text: string) => (formal ? addressMessage(text, "sie") : tm(text));
  const hint = HINT[state];
  return (
    <div className={hint ? "space-y-2" : undefined}>
      {/* Bei 320 px Breite fehlen der breiten Fassung auf der Anmeldeseite 12 px: Sie darf dort etwas in den Rand ragen. */}
      <div
        ref={box}
        className={cn(!quiet && state !== "failed" && "min-h-[65px]", !formal && "max-[331px]:-mx-1.5")}
      />
      <div role="status" className="text-sm">
        {hint && <p>{say(hint)}</p>}
      </div>
      {state === "failed" && (
        <Button type="button" variant="outline" className="min-h-11" onClick={() => setAttempt(attempt + 1)}>
          {say(CHECK_TEXT.retry)}
        </Button>
      )}
    </div>
  );
}
