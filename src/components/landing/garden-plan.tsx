import { useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";

/**
 * Der Garten von oben: fünf antippbare Stellen zeigen, wer welche Arbeit übernehmen darf.
 * Die Regeln für Jugendliche stehen in src/lib/hedge-rules.ts - ändert sich dort etwas, hier mit anpassen.
 */

type AreaId = "lawn" | "hedge" | "bed" | "leaves" | "tree";
type Text = { de: string; en: string };
type Rule = { ok: boolean; text: Text };

const AREAS: { id: AreaId; label: Text; job: Text; at: [number, number]; youth: Rule }[] = [
  {
    id: "lawn",
    label: { de: "Rasen", en: "Lawn" },
    job: { de: "Rasen mähen", en: "Mowing the lawn" },
    at: [68, 57],
    youth: {
      ok: true,
      text: {
        de: "Mit dem Rasenmäher erst ab 16 Jahren und mit Freigabe der Eltern.",
        en: "With a mower only from age 16, and with the parents' approval.",
      },
    },
  },
  {
    id: "leaves",
    label: { de: "Laub", en: "Leaves" },
    job: { de: "Laub harken", en: "Raking leaves" },
    at: [24, 37],
    youth: {
      ok: true,
      text: {
        de: "Ab 13 Jahren mit dem Rechen, wenn die Eltern den Auftrag freigeben.",
        en: "From age 13 with a rake, once the parents approve the job.",
      },
    },
  },
  {
    id: "hedge",
    label: { de: "Hecke", en: "Hedge" },
    job: { de: "Hecke schneiden", en: "Trimming the hedge" },
    at: [74, 93],
    youth: {
      ok: true,
      text: {
        de: "Nur niedrige Hecken und nur, wenn die Eltern das ausdrücklich erlauben. Unter 16 ausschließlich mit der Handschere.",
        en: "Low hedges only, and only if the parents explicitly allow it. Under 16 strictly with hand shears.",
      },
    },
  },
  {
    id: "bed",
    label: { de: "Beet", en: "Beds" },
    job: { de: "Beete jäten", en: "Weeding the beds" },
    at: [25, 65],
    youth: {
      ok: true,
      text: {
        de: "Ab 13 Jahren, wenn die Eltern den Auftrag freigeben.",
        en: "From age 13, once the parents approve the job.",
      },
    },
  },
  {
    id: "tree",
    label: { de: "Baum", en: "Tree" },
    job: { de: "Baum schneiden", en: "Pruning the tree" },
    at: [74, 20],
    youth: {
      ok: false,
      text: {
        de: "Nie, auch nicht mit Zustimmung der Eltern.",
        en: "Never, not even with the parents' consent.",
      },
    },
  },
];

const INK = "#16241b";

/** Mehrere Kreise mit gemeinsamer Außenkontur: erst alle dunkel und etwas größer, dann alle in Farbe. */
function Blob({ circles, fill, line = 3 }: { circles: [number, number, number][]; fill: string; line?: number }) {
  return (
    <>
      {circles.map(([x, y, r], i) => (
        <circle key={`o${i}`} cx={x} cy={y} r={r + line} fill={INK} />
      ))}
      {circles.map(([x, y, r], i) => (
        <circle key={`f${i}`} cx={x} cy={y} r={r} fill={fill} />
      ))}
    </>
  );
}

const HEDGE: [number, number, number][] = [
  ...Array.from({ length: 11 }, (_, i): [number, number, number] => [522 + (i % 2) * 6, 196 + i * 32, 20 + (i % 3)]),
  ...Array.from({ length: 8 }, (_, i): [number, number, number] => [286 + i * 32, 520 + (i % 2) * 5, 20 + (i % 3)]),
];

const CROWN: [number, number, number][] = [
  [412, 108, 58],
  [356, 92, 34],
  [380, 56, 34],
  [432, 48, 34],
  [470, 84, 34],
  [472, 132, 32],
  [434, 168, 32],
  [384, 160, 34],
];

const LEAVES: [number, number, number, string][] = [
  [70, 238, 20, "#e2a33c"], [104, 262, -35, "#d9694f"], [142, 232, 70, "#e2a33c"], [178, 258, 10, "#c98a2b"],
  [92, 296, 95, "#d9694f"], [130, 304, -10, "#e2a33c"], [168, 300, 45, "#d9694f"], [206, 236, -60, "#e2a33c"],
  [212, 288, 25, "#c98a2b"], [58, 280, -20, "#c98a2b"],
];

const FLOWERS: [number, number, string][] = [
  [70, 402, "#e8694c"], [104, 402, "#ffd84d"], [138, 402, "#e8694c"], [172, 402, "#ffffff"], [206, 402, "#ffd84d"],
  [70, 494, "#ffd84d"], [104, 494, "#ffffff"], [138, 494, "#ffd84d"], [172, 494, "#e8694c"], [206, 494, "#ffffff"],
];

function Area({ active, onPick, children }: { active: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <g
      onClick={onPick}
      className="cursor-pointer transition-opacity duration-200 motion-reduce:transition-none"
      opacity={active ? 1 : 0.55}
    >
      {children}
    </g>
  );
}

function Plan({ area, onPick }: { area: AreaId | null; onPick: (id: AreaId) => void }) {
  const on = (id: AreaId) => ({ active: area === null || area === id, onPick: () => onPick(id) });
  return (
    // Die Zeichnung ist nur Bild und Klickfläche; für Tastatur und Screenreader gibt es die Knöpfe darüber.
    <svg viewBox="0 0 560 560" className="block h-auto w-full" aria-hidden="true">
      <rect x="4" y="4" width="552" height="552" rx="22" fill="#eaf2df" stroke={INK} strokeWidth="3" />

      {/* Haus: Dach von oben */}
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M30 30h232v158H30Z" fill="#d9694f" />
        <path d="M30 109h232" />
        <path d="M30 109h232v79H30Z" fill="#c2573f" />
        <path d="M62 30v158M94 30v158M126 30v158M158 30v158M190 30v158M222 30v158" strokeWidth="1.5" opacity="0.45" />
        <rect x="196" y="54" width="30" height="30" fill="#f3e9da" />
        <rect x="204" y="62" width="14" height="14" fill={INK} />
      </g>

      {/* Rasen mit Mähstreifen */}
      <Area {...on("lawn")}>
        <path
          d="M296 214c60-14 150-18 184-4 14 8 10 60 10 120s4 128-8 138c-20 14-150 14-190 4-18-6-18-40-16-120 2-76 0-128 20-138Z"
          fill="#8ecb76"
          stroke={INK}
          strokeWidth="3"
        />
        <g stroke="#b7e09f" strokeWidth="17" strokeLinecap="round">
          <path d="M304 240v212M350 230v232M396 228v158M442 228v234" />
        </g>
        {/* Rasenmäher am Ende der frisch gemähten Bahn */}
        <g stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
          <path d="M386 448v22M406 448v22M386 470h20" fill="none" />
          <rect x="376" y="404" width="40" height="46" rx="9" fill="#e8694c" />
          <rect x="386" y="414" width="20" height="16" rx="4" fill="#dfe7e4" />
          <path d="M370 410v10M422 410v10M370 434v10M422 434v10" strokeWidth="6" />
        </g>
      </Area>

      {/* Terrasse mit Laub */}
      <Area {...on("leaves")}>
        <rect x="30" y="208" width="214" height="118" rx="6" fill="#efe6d6" stroke={INK} strokeWidth="3" />
        <path d="M30 247h214M30 286h214M84 208v118M137 208v118M190 208v118" stroke={INK} strokeWidth="1.5" opacity="0.25" />
        {LEAVES.map(([x, y, r, fill], i) => (
          <g key={i} transform={`translate(${x} ${y}) rotate(${r})`} stroke={INK} strokeWidth="2">
            <path d="M-13 0C-6-10 6-10 13 0 6 10-6 10-13 0Z" fill={fill} />
            <path d="M-18 0H6" />
          </g>
        ))}
      </Area>

      {/* Beet */}
      <Area {...on("bed")}>
        <rect x="38" y="362" width="204" height="172" rx="14" fill="#a9744f" stroke={INK} strokeWidth="3" />
        <path d="M58 425h164M58 471h164" stroke={INK} strokeWidth="2" strokeDasharray="2 9" strokeLinecap="round" opacity="0.6" />
        {FLOWERS.map(([x, y, fill], i) => (
          <g key={i} stroke={INK} strokeWidth="2">
            {[0, 72, 144, 216, 288].map((a) => (
              <circle key={a} cx={x} cy={y - 8} r="6.5" fill={fill} transform={`rotate(${a} ${x} ${y})`} />
            ))}
            <circle cx={x} cy={y} r="4.5" fill={INK} />
          </g>
        ))}
        {[78, 116, 154, 192].map((x) => (
          <path
            key={x}
            d={`M${x} 456c-12-2-15-10-13-17 8 0 13 6 13 13 0-9 6-15 14-14 1 9-4 17-14 18Z`}
            fill="#5fae62"
            stroke={INK}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ))}
      </Area>

      {/* Hecke */}
      <Area {...on("hedge")}>
        <Blob circles={HEDGE} fill="#4b9455" />
        {HEDGE.filter((_, i) => i % 2 === 0).map(([x, y], i) => (
          <path key={i} d={`M${x - 8} ${y + 2}q4-8 8 0t8 0`} fill="none" stroke="#2f6b3b" strokeWidth="2.5" strokeLinecap="round" />
        ))}
      </Area>

      {/* Baum: Krone von oben */}
      <Area {...on("tree")}>
        <Blob circles={CROWN} fill="#5fae62" />
        <path
          d="M414 108 380 70M414 108l40-42M414 108l-46 34M414 108l44 38M414 108v52"
          stroke="#6d4a31"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <circle cx="414" cy="108" r="12" fill="#a9744f" stroke={INK} strokeWidth="3" />
        {[[352, 84], [430, 40], [476, 100], [436, 176], [378, 164]].map(([x, y]) => (
          <circle key={`${x}`} cx={x} cy={y} r="7" fill="#e8694c" stroke={INK} strokeWidth="2" />
        ))}
      </Area>
    </svg>
  );
}

export function GardenPlan() {
  const { locale } = useI18n();
  const [area, setArea] = useState<AreaId>("leaves");
  // Erst nach dem ersten Antippen treten die anderen Bereiche zurück; vorher ist der ganze Garten zu sehen.
  const [picked, setPicked] = useState(false);
  const pick = (id: AreaId) => {
    setArea(id);
    setPicked(true);
  };
  const current = AREAS.find((a) => a.id === area)!;
  const l = (x: Text) => x[locale];
  const rows: { who: Text; rule: Rule }[] = [
    { who: { de: "Jugendliche", en: "Teens" }, rule: current.youth },
    { who: { de: "Nachbarn ab 18", en: "Neighbours 18+" }, rule: { ok: true, text: { de: "Ja, nach Absprache.", en: "Yes, as agreed." } } },
    { who: { de: "Profi-Gärtner", en: "Professional gardeners" }, rule: { ok: true, text: { de: "Ja, auch regelmäßig.", en: "Yes, also on a regular basis." } } },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <p className="px-4 pb-3 pt-4 font-medium sm:px-5">
        {l({ de: "Tippe an, was bei dir ansteht.", en: "Tap what needs doing in your garden." })}
      </p>
      <div className="relative mx-3 sm:mx-4">
        <Plan area={picked ? area : null} onPick={pick} />
        {AREAS.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-pressed={area === a.id}
            onClick={() => pick(a.id)}
            style={{ left: `${a.at[0]}%`, top: `${a.at[1]}%` }}
            className={`absolute min-h-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground px-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring ${
              area === a.id ? "bg-foreground text-background" : "bg-card text-foreground"
            }`}
          >
            {l(a.label)}
          </button>
        ))}
      </div>
      {/* Feste Mindesthöhe, damit beim Umschalten nichts springt */}
      <div className="min-h-[17.5rem] px-4 pb-5 pt-4 sm:min-h-[14rem] sm:px-5" aria-live="polite">
        <h2 className="font-brand text-xl">{l(current.job)}</h2>
        <dl className="mt-2 divide-y divide-border">
          {rows.map(({ who, rule }) => (
            <div key={who.de} className="flex gap-3 py-2.5">
              {rule.ok ? (
                <Check className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
              ) : (
                <X className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
              )}
              <div className="sm:flex sm:gap-3">
                <dt className="font-medium sm:w-36 sm:shrink-0">{l(who)}</dt>
                <dd className="text-muted-foreground">{l(rule.text)}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
