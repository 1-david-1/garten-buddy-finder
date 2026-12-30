import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { GardenScene } from "@/components/auth/garden-scene";
import { Button } from "@/components/ui/button";
import {
  BOOT_START,
  BOOT_STEPS,
  bootDone,
  bootNow,
  bootStep,
} from "@/lib/boot";
import { useI18n } from "@/lib/i18n";
import { timeLeft } from "@/lib/loading-progress";
import { cn } from "@/lib/utils";

/** Danach zeigt die Seite, was schon da ist, statt auf den langsamsten Teil zu warten. Ohne Konto wäre sie noch leer. */
const MAX_WAIT_MS = 10_000;

/**
 * Ladebildschirm der App: derselbe Garten wie beim Anmelden. Mit dem Fortschritt blüht er auf, am Ende geht die Haustür auf.
 * Darüber stehen der laufende Schritt und die geschätzte Restzeit (Rechnung: lib/loading-progress.ts).
 */
export function LoadingScreen({ done = false }: { done?: boolean }) {
  const { t } = useI18n();
  const [now, setNow] = useState(BOOT_START);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const tick = () => {
      setNow(bootNow());
      setOnline(navigator.onLine);
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, []);

  const steps = BOOT_STEPS.slice(now.first);
  const current = now.step - now.first;
  const fraction = done ? 1 : now.fraction;
  const left = timeLeft(now);
  const status = t("app.loading.progress", {
    step: current + 1,
    total: steps.length,
    name: t(`app.loading.step.${steps[current]}`),
  });

  return (
    <div
      className={cn(
        "garden-scene fixed inset-0 z-[100] overflow-y-auto bg-(--s-sky) text-foreground transition-opacity duration-300 motion-reduce:transition-none",
        done && "pointer-events-none opacity-0",
      )}
    >
      <GardenScene
        view="wide"
        progress={fraction}
        blinds={false}
        className="fixed inset-0 hidden size-full broad:block"
      />
      <div className="fixed inset-x-0 bottom-0 broad:hidden">
        <GardenScene
          view="phone"
          progress={fraction}
          blinds={false}
          className="block aspect-[800/674] w-full sm:hidden"
        />
        <GardenScene
          view="tablet"
          progress={fraction}
          blinds={false}
          className="hidden aspect-[1250/674] w-full sm:block"
        />
      </div>
      <div className="relative flex min-h-full flex-col px-6 pt-[max(1rem,5dvh)] broad:max-w-[calc(100vw-84dvh)] broad:justify-center broad:py-6 broad:pl-[max(1.5rem,4vw)] broad:pr-3">
        <p className="font-brand text-xl text-primary">GreenMatch</p>
        <h1 className="mt-2 font-brand text-4xl broad:max-lg:text-3xl">
          {t("app.loading.title")}
        </h1>

        <div
          role="progressbar"
          aria-label={t("app.loading.title")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(fraction * 100)}
          aria-valuetext={status}
          className="mt-6 h-3 w-full max-w-sm overflow-hidden rounded-full border-2 border-(--s-ink) bg-card broad:max-lg:mt-3"
        >
          <div
            className="h-full origin-left bg-primary transition-transform duration-200 ease-linear motion-reduce:transition-none"
            style={{ transform: `scaleX(${fraction})` }}
          />
        </div>
        <p className="mt-3 font-semibold tabular-nums">
          {!online
            ? t("app.loading.offline")
            : left.kind === "seconds"
              ? t("app.loading.seconds", { count: left.seconds })
              : t(`app.loading.${left.kind}`)}
        </p>
        {/* Vorgelesen wird nur der Wechsel des Schritts, nicht jede Sekunde. */}
        <p role="status" className="sr-only">
          {status}
        </p>

        <ol className="mt-5 space-y-2 broad:max-lg:mt-3 broad:max-lg:space-y-0.5">
          {steps.map((step, i) => {
            const ready = done || i < current;
            return (
              <li
                key={step}
                aria-current={!ready && i === current ? "step" : undefined}
                className={cn(
                  "flex items-center gap-3",
                  !ready && i === current && "font-semibold",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-(--s-ink)",
                    ready ? "bg-primary text-primary-foreground" : "bg-card",
                  )}
                >
                  {ready ? (
                    <Check className="size-3" strokeWidth={4} />
                  ) : (
                    i === current && (
                      <span className="size-2 rounded-full bg-primary motion-safe:animate-pulse" />
                    )
                  )}
                </span>
                {t(`app.loading.step.${step}`)}
                {ready && (
                  <span className="sr-only">{t("app.loading.done")}</span>
                )}
              </li>
            );
          })}
        </ol>
        {/* Der Platz ist von Anfang an da, sonst rutscht der Text, wenn der Knopf dazukommt. */}
        <Button
          variant="outline"
          className={cn(
            "mt-5 self-start bg-card",
            (!now.slow || done) && "invisible",
          )}
          onClick={() => window.location.reload()}
        >
          {t("app.loading.reload")}
        </Button>
      </div>
    </div>
  );
}

/**
 * Lässt den Ladebildschirm stehen, bis die erste Seite wirklich da ist. Darunter lädt sie schon, es dauert dadurch nichts
 * länger. Spätere Seitenwechsel zeigen ihn nicht mehr.
 */
export function LoadingGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [phase, setPhase] = useState<"loading" | "leaving" | "gone">(() =>
    // Schon einmal offen gewesen (etwa von der Startseite zurück): Die Daten sind da, also gleich zeigen.
    queryClient.getQueryData(["my-roles"]) ? "gone" : "loading",
  );
  const skip = useRef(phase === "gone").current;

  useEffect(() => {
    if (skip) return;
    bootStep("account");
    const mounted = performance.now();
    let quiet = 0;
    const waiting = (keys?: string[]) =>
      queryClient.isFetching({
        predicate: (q) =>
          q.state.status === "pending" &&
          (!keys || keys.includes(String(q.queryKey[0]))),
      }) > 0;
    const id = setInterval(() => {
      const waited = performance.now() - mounted;
      const account =
        waited > 60 && !waiting(["my-consents", "my-roles", "app-status"]);
      if (account) bootStep("content");
      // Eine Antwort stößt oft die nächste Abfrage oder eine Weiterleitung an. Erst wenn es kurz ruhig bleibt, ist die Seite da.
      quiet = waiting() || router.state.status === "pending" ? 0 : quiet + 1;
      if (quiet < 3 && !(account && waited > MAX_WAIT_MS)) return;
      clearInterval(id);
      if (quiet >= 3) bootDone();
      setPhase("leaving");
    }, 50);
    return () => clearInterval(id);
  }, [queryClient, router, skip]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const id = setTimeout(() => setPhase("gone"), 350);
    return () => clearTimeout(id);
  }, [phase]);

  return (
    <>
      <div className="contents" inert={phase === "loading"}>
        {children}
      </div>
      {phase !== "gone" && <LoadingScreen done={phase === "leaving"} />}
    </>
  );
}
