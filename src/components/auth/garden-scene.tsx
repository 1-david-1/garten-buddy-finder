/**
 * Der Garten, in dem das Anmeldeformular schwebt. Er reagiert auf das, was man eingibt:
 * Mit jedem ausgefüllten Feld blüht eine Blume auf, beim Passwort schließen sich die Rollos am Haus („wir schauen nicht
 * hin“), und wenn alles ausgefüllt ist, geht die Haustür auf. Im dunklen Design ist es Nacht und im Haus brennt Licht.
 * Gleicher Zeichenstil wie der Gartenplan auf der Startseite. Farben für Tag und Nacht: styles.css unter .garden-scene.
 */

import { useId, type ReactNode } from "react";

const INK = "var(--s-ink)";
const GROW = "transition-transform duration-700 ease-out motion-reduce:transition-none";

type Circle = [x: number, y: number, r: number];

/** Mehrere Kreise mit gemeinsamer Außenkontur */
function Blob({ circles, fill }: { circles: Circle[]; fill: string }) {
  return (
    <>
      {circles.map(([x, y, r], i) => (
        <circle key={`o${i}`} cx={x} cy={y} r={r + 3} fill={INK} />
      ))}
      {circles.map(([x, y, r], i) => (
        <circle key={`f${i}`} cx={x} cy={y} r={r} fill={fill} />
      ))}
    </>
  );
}

const CROWN: Circle[] = [
  [970, 380, 78], [898, 398, 44], [922, 330, 46], [984, 304, 46], [1040, 342, 46], [1050, 402, 44], [1008, 446, 42], [932, 448, 42],
];
const HEDGE: Circle[] = Array.from({ length: 7 }, (_, i): Circle => [1506 + i * 24, 578 + (i % 2) * 6, 30 + (i % 3) * 3]);
const STARS: Circle[] = [
  [640, 40, 2.5], [860, 210, 2.5], [930, 130, 3], [1090, 80, 3.5], [1130, 250, 2.5], [1230, 160, 3],
  [1330, 70, 2.5], [1530, 300, 3],
];

const round = (n: number, r: number, petal: ReactNode) =>
  Array.from({ length: n }, (_, i) => (
    <g key={i} transform={`rotate(${(360 / n) * i}) translate(0 ${-r})`}>
      {petal}
    </g>
  ));

const HEADS: Record<"sunflower" | "tulip" | "daisy", ReactNode> = {
  sunflower: (
    <>
      {round(12, 32, <ellipse rx="10" ry="18" fill="#ffd84d" />)}
      <circle r="23" fill="#8a5a36" />
      <path d="M-9-7h.1M3-11h.1M11 0h.1M-3 3h.1M5 11h.1M-11 8h.1" strokeWidth="5" />
    </>
  ),
  tulip: (
    <path d="M0 26C-28 26-30-4-26-32c10 4 16 10 18 16C-6-28-2-36 0-40c2 4 6 12 8 24 2-6 8-12 18-16C30-4 28 26 0 26Z" fill="#e8694c" />
  ),
  daisy: (
    <>
      {round(9, 22, <ellipse rx="9" ry="15" fill="#ffffff" />)}
      <circle r="13" fill="#ffd84d" />
    </>
  ),
};

const FLOWERS: { x: number; h: number; head: keyof typeof HEADS }[] = [
  { x: 934, h: 176, head: "sunflower" },
  { x: 1072, h: 118, head: "tulip" },
  { x: 1208, h: 150, head: "daisy" },
  { x: 1352, h: 126, head: "tulip" },
  { x: 1494, h: 186, head: "sunflower" },
];

function Flower({ x, h, head, open }: (typeof FLOWERS)[number] & { open: boolean }) {
  return (
    <g transform={`translate(${x} 868)`} stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <g className={GROW} style={{ transform: `scale(${open ? 1 : 0.5})` }}>
        <path d={`M0 0V${-h}`} strokeWidth="11" />
        <path d={`M0 0V${-h}`} stroke="#5fae62" strokeWidth="5" />
        <path d="M0-26c-30 2-46-12-50-34 28-2 46 10 50 34Z" fill="#5fae62" />
        <path d="M0-46c26 2 42-10 46-30-26-2-42 8-46 30Z" fill="#5fae62" />
        <g transform={`translate(0 ${-h})`}>
          <g className={GROW} style={{ transform: `scale(${open ? 1 : 0.5})` }}>
            {HEADS[head]}
          </g>
        </g>
      </g>
    </g>
  );
}

/** Fenster mit Rollo, das sich beim Eingeben des Passworts schließt */
function Window({ x, closed }: { x: number; closed: boolean }) {
  return (
    <g transform={`translate(${x} 474)`}>
      <path d="M0 0h42v48H0Z" fill="var(--s-window)" />
      <path d="M21 0v48M0 24h42" />
      <g className={GROW} style={{ transform: `scaleY(${closed ? 1 : 0.14})` }}>
        <path d="M0 0h42v48H0Z" fill="var(--s-blind)" />
        <path d="M0 12h42M0 24h42M0 36h42" strokeWidth="1.5" opacity="0.45" />
      </g>
    </g>
  );
}

const DAY = { opacity: "calc(1 - var(--s-night))" };
const NIGHT = { opacity: "var(--s-night)" };
const CLOUD: Circle[] = [[1050, 170, 30], [1088, 152, 38], [1128, 170, 30]];
const SMALL_CLOUD: Circle[] = [[1226, 240, 20], [1254, 228, 26], [1282, 240, 20]];

/** Am Tag die Sonne, in der Nacht der Mond */
function Orb({ strokeWidth = 3 }: { strokeWidth?: number }) {
  return (
    <>
      <circle cx="1450" cy="212" r="58" fill="var(--s-orb)" stroke={INK} strokeWidth={strokeWidth} />
      <g fill="#d8cfae" style={NIGHT}>
        <circle cx="1432" cy="196" r="11" />
        <circle cx="1466" cy="230" r="15" />
        <circle cx="1470" cy="184" r="7" />
      </g>
    </>
  );
}

/** Sonne und Wolken am Tag, Mond und Sterne in der Nacht */
function Sky() {
  return (
    <>
      <g fill="var(--s-orb)" style={NIGHT}>
        {STARS.map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} />
        ))}
      </g>
      <Orb />
      <g style={DAY}>
        <Blob circles={CLOUD} fill="#ffffff" />
        <Blob circles={SMALL_CLOUD} fill="#ffffff" />
      </g>
    </>
  );
}

/**
 * Himmel für Handy und Tablet: Sonne und Wolken stehen fest über dem Garten (.auth-sky in styles.css). Das Formular steht
 * davor, sie schauen nur an dessen Rand hervor.
 */
export function SkyBehindForm() {
  return (
    <div aria-hidden="true" className="auth-sky pointer-events-none lg:hidden">
      <svg viewBox="1390 152 120 120" className="absolute -bottom-3 -right-2.5 size-18 min-[360px]:size-23 sm:bottom-6 sm:-right-24 sm:size-32">
        <Orb strokeWidth={2} />
      </svg>
      <svg viewBox="1014 108 150 98" style={DAY} className="absolute -bottom-7 left-[52%] w-20 sm:bottom-10 sm:-left-38 sm:w-34">
        <Blob circles={CLOUD} fill="#ffffff" />
      </svg>
      <svg viewBox="1200 196 108 70" style={DAY} className="absolute -right-28 bottom-44 hidden w-24 sm:block">
        <Blob circles={SMALL_CLOUD} fill="#ffffff" />
      </svg>
    </div>
  );
}

const VIEWS = {
  /** Ganze Seite am Computer: links Platz für das Formular, rechts das Haus */
  wide: { viewBox: "0 0 1600 900", align: "xMaxYMax slice" },
  /**
   * Nur der Garten für Handy und Tablet, der Himmel kommt von der Seite selbst. Das Seitenverhältnis in auth-layout.tsx
   * muss zu viewBox passen, sonst werden Baum und Haus abgeschnitten.
   */
  phone: { viewBox: "800 236 800 674", align: "xMidYMax slice" },
  tablet: { viewBox: "350 236 1250 674", align: "xMidYMax slice" },
};

/** progress: 0 = nichts ausgefüllt, 1 = alles ausgefüllt. blinds: Rollos geschlossen. */
export function GardenScene({
  view,
  progress,
  blinds,
  className,
}: {
  view: keyof typeof VIEWS;
  progress: number;
  blinds: boolean;
  className?: string;
}) {
  const open = Math.round(progress * FLOWERS.length);
  // Reihenfolge, in der die Blumen aufgehen: nicht stur von links nach rechts
  const order = [2, 0, 4, 1, 3];
  const { viewBox, align } = VIEWS[view];
  const id = useId();
  const horizon = `url(#${id})`;
  return (
    <svg viewBox={viewBox} preserveAspectRatio={align} aria-hidden="true" className={className}>
      <defs>
        {/* Hinter dem Formular laufen die Hügellinien aus, damit keine Kontur durch die Schrift geht. */}
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="700" y1="0" x2="900" y2="0">
          <stop offset="0" stopColor={INK} stopOpacity="0" />
          <stop offset="1" stopColor={INK} />
        </linearGradient>
      </defs>
      {view === "wide" && <Sky />}

      <path d="M-10 690C180 630 420 660 620 610C780 568 880 486 1010 480S1170 500 1240 512S1500 470 1610 500V910H-10Z" fill="var(--s-hill)" stroke={horizon} strokeWidth="3" />
      <Blob circles={HEDGE} fill="var(--s-hedge)" />

      {/* Haus */}
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M1414 400v-82h30v82Z" fill="var(--s-wall)" />
        <path d="M1252 425h216v172h-216Z" fill="var(--s-wall)" />
        <path d="m1228 434 132-118 132 118Z" fill="var(--s-roof)" />
        <circle cx="1360" cy="392" r="15" fill="var(--s-window)" />
        <g transform="translate(1334 597)">
          <path d="M0 0v-84a26 26 0 0 1 52 0v84Z" fill="var(--s-indoor)" />
          <g className={GROW} style={{ transform: `scaleX(${progress >= 1 ? 0.24 : 1})` }}>
            <path d="M0 0v-84a26 26 0 0 1 52 0v84Z" fill="#a9744f" />
            <path d="M40-43h.1" strokeWidth="7" strokeLinecap="round" />
          </g>
        </g>
        <Window x={1274} closed={blinds} />
        <Window x={1404} closed={blinds} />
      </g>

      <path d="M-10 790C180 752 420 770 640 730C820 696 980 612 1260 594S1520 600 1610 588V910H-10Z" fill="var(--s-grass)" stroke={horizon} strokeWidth="3" />
      <g stroke="var(--s-stripe)" strokeWidth="20" strokeLinecap="round">
        <path d="M900 690h230M1440 640h130M1470 680h100" />
      </g>
      {/* Der Weg führt von der Haustür nach links unten zum Formular */}
      <path d="M1336 597C1322 680 1190 736 1010 776S600 850 440 912H820C930 862 1150 836 1262 776S1392 690 1386 597Z" fill="var(--s-path)" stroke={horizon} strokeWidth="3" strokeLinejoin="round" />

      {/* Apfelbaum */}
      <path d="M952 440h38l8 214c-18 9-40 9-56 0Z" fill="#a9744f" stroke={INK} strokeWidth="3" />
      <Blob circles={CROWN} fill="var(--s-crown)" />
      {[[912, 350], [996, 318], [1032, 396], [950, 420], [976, 368]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="10" fill="#e8694c" stroke={INK} strokeWidth="3" />
      ))}

      {/* Zaun: links offen, dort kommt der Weg heraus */}
      <g fill="var(--s-fence)" stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M898 738h712v18H898ZM898 806h712v18H898Z" />
        {Array.from({ length: 13 }, (_, i) => (
          <path key={i} d={`M${890 + i * 56} 866V716l18-22 18 22v150Z`} />
        ))}
      </g>
      <path d="M868 910c0-34 22-62 42-58q20 16 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0V910Z" fill="var(--s-hedge)" stroke={INK} strokeWidth="3" />
      {FLOWERS.map((f, i) => (
        <Flower key={f.x} {...f} open={order.indexOf(i) < open} />
      ))}
    </svg>
  );
}
