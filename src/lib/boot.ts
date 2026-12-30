import {
  learn,
  readPace,
  snapshot,
  type Snapshot,
} from "@/lib/loading-progress";

/** Die Schritte beim Öffnen der App, in dieser Reihenfolge. Texte: app.loading.step.* */
export const BOOT_STEPS = ["app", "access", "account", "content"] as const;
export type BootStep = (typeof BOOT_STEPS)[number];

const STORAGE_KEY = "greenmatch.ladezeiten";
/** Kommt die Prüfung der Anmeldung so kurz nach dem Start der App, gehört das Laden der App noch zum selben Warten. */
const SAME_START_MS = 3000;

const onClient = typeof window !== "undefined";
const loadedAt = onClient ? performance.now() : 0;

/** first: erster Schritt dieses Starts · since: Beginn des laufenden Schritts. performance.now() zählt ab dem Aufruf der Seite. */
let run = { first: 0, step: 0, since: 0 };
let started = false;

const storedPace = () => {
  try {
    return readPace(localStorage.getItem(STORAGE_KEY));
  } catch {
    return readPace(null);
  }
};
let pace: readonly number[] | null = null;
const usual = () => (pace ??= storedPace());

function measured(step: number, ms: number) {
  pace = usual().map((old, i) => (i === step ? learn(old, ms) : old));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pace));
  } catch {
    /* ohne Speicher gilt die Vorgabe */
  }
}

/** Ein Schritt beginnt, damit ist der davor fertig. */
export function bootStep(name: BootStep) {
  if (!onClient) return;
  const step = BOOT_STEPS.indexOf(name);
  const now = performance.now();
  if (name === "access") {
    // Die Prüfung läuft bei jedem Seitenwechsel. Nur beim ersten Mal gehört das Laden der App davor.
    const cold = !started && now - loadedAt < SAME_START_MS;
    if (cold) measured(0, now);
    run = { first: cold ? 0 : 1, step, since: now };
  } else if (step === run.step + 1) {
    measured(run.step, now - run.since);
    run = { ...run, step, since: now };
  }
  started = true;
}

/** Alles da: letzten Schritt messen. */
export function bootDone() {
  if (run.step === BOOT_STEPS.length - 1)
    measured(run.step, performance.now() - run.since);
}

export function bootNow(): Snapshot & { step: number; first: number } {
  return {
    ...snapshot(usual(), run.first, run.step, performance.now() - run.since),
    step: run.step,
    first: run.first,
  };
}

/** Auf dem Server und beim ersten Bild im Browser: Hier lädt die App selbst noch. */
export const BOOT_START: ReturnType<typeof bootNow> = {
  ...snapshot(readPace(null), 0, 0, 0),
  step: 0,
  first: 0,
};
