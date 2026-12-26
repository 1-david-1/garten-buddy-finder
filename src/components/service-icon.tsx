/**
 * Gezeichnete Symbole für die neun Leistungen. Ein Stil für alle: gleiche Strichstärke, dunkle Kontur,
 * wenige Gartenfarben. Ersetzt die Emojis, die auf jedem Gerät anders aussehen.
 *
 * <ServiceIcon>    kleines Symbol neben Text
 * <ServicePicture> große farbige Fläche, wenn ein Angebot kein Foto hat (wie eine Samentüte)
 */

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

// Auf dunklem Grund hell, auf den farbigen Feldern immer dunkel (siehe PAPER_INK)
const INK = "var(--icon-ink)";
const PAPER_INK = { "--icon-ink": "#16241b" } as CSSProperties;
const LEAF = "#5fae62";
const LEAF_LIGHT = "#a8d69b";
const SUN = "#ffd84d";
const SOIL = "#a9744f";
const WATER = "#8fc6de";
const TOMATO = "#e8694c";
const STEEL = "#dfe7e4";

const DRAWINGS: Record<string, ReactNode> = {
  rasenmähen: (
    <>
      <path d="M4 42h40" />
      <path d="M36 42v-6M40 42v-8M44 42v-5" stroke={LEAF} strokeWidth="3" />
      <path d="M12 26 5 8H2" />
      <path d="M9 34v-5a4 4 0 0 1 4-4h13a7 7 0 0 1 7 7v2Z" fill={TOMATO} />
      <path d="M15 25v-5h9v5" fill={STEEL} />
      <circle cx="13" cy="37" r="5" fill={SUN} />
      <circle cx="29" cy="37" r="5" fill={SUN} />
    </>
  ),
  heckenschnitt: (
    <>
      <path d="M22 25 9 5c-3 4-2 9 1 13l9 11Z" fill={STEEL} />
      <path d="M26 25 39 5c3 4 2 9-1 13l-9 11Z" fill={STEEL} />
      <path d="M21 27 12 44" stroke={INK} strokeWidth="8" />
      <path d="M27 27 36 44" stroke={INK} strokeWidth="8" />
      <path d="M20.5 28 12 44" stroke={TOMATO} strokeWidth="4" />
      <path d="M27.5 28 36 44" stroke={TOMATO} strokeWidth="4" />
      <circle cx="24" cy="25" r="3.5" fill={SUN} />
    </>
  ),
  unkraut: (
    <>
      <path d="M24 27c-8 1-14-2-17-9 7-3 14-1 17 6" fill={LEAF} />
      <path d="M24 27c8 1 14-2 17-9-7-3-14-1-17 6" fill={LEAF} />
      <path d="M24 24c-6-6-6-14 0-20 6 6 6 14 0 20Z" fill={LEAF_LIGHT} />
      <path d="M20 27h8l-2 9c-.5 3-1 6-2 9-1-3-1.5-6-2-9Z" fill={SOIL} />
      <path d="M21 33c-4 1-6 3-7 6M27 34c4 1 6 3 7 6" />
    </>
  ),
  blumenbeete: (
    <>
      <path d="M24 26v18" />
      <path d="M24 41c-7 1-12-2-14-8 7-1 12 1 14 8Z" fill={LEAF} />
      <path d="M24 38c6 1 11-1 13-7-6-1-11 1-13 7Z" fill={LEAF} />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <ellipse key={a} cx="24" cy="8.5" rx="4.5" ry="5.5" fill={TOMATO} transform={`rotate(${a} 24 16)`} />
      ))}
      <circle cx="24" cy="16" r="4.5" fill={SUN} />
    </>
  ),
  laub: (
    <>
      <path d="M10 39C3 22 14 6 41 6c1 26-14 39-31 33Z" fill="#eaa13a" />
      <path d="M5 44c6-11 14-20 26-28" />
      <path d="M15 32c5 1 9 1 13-1M21 25c5 1 9 0 12-2M16 30c-1-4-1-8 0-11M23 22c0-4 0-6 1-9" />
    </>
  ),
  baumpflege: (
    <>
      <path d="M21 44V29h6v15Z" fill={SOIL} />
      <path d="M24 33c-4 3-13 1-14-5-6-2-6-11 1-12C11 8 18 3 24 4c7-1 13 4 13 12 7 1 7 10 1 12-1 6-10 8-14 5Z" fill={LEAF} />
      <path d="M24 34V20M24 27l6-5M24 24l-5-4" />
    </>
  ),
  gartendesign: (
    <>
      <rect x="5" y="7" width="38" height="34" rx="2" fill="#ffffff" />
      <path d="M5 26h15V7H7a2 2 0 0 0-2 2Z" fill={LEAF_LIGHT} />
      <path d="M20 41c0-9 7-12 23-11v9a2 2 0 0 1-2 2Z" fill={SUN} />
      <circle cx="33" cy="17" r="6" fill={LEAF} />
      <circle cx="12" cy="16" r="2.5" fill={TOMATO} />
      <path d="M9 34h6" />
    </>
  ),
  bewässerung: (
    <>
      <path d="M30 27 42 13" stroke={INK} strokeWidth="6" />
      <path d="M30 27 41.5 13.5" stroke={WATER} strokeWidth="2.5" />
      <path d="m37 9 8 7" strokeWidth="3" />
      <path d="M9 21h22v18a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3Z" fill={WATER} />
      <path d="M9 27c-7-1-7 11 0 10" />
      <path d="M12 21c0-10 16-10 16 0" />
      <path d="M42 24v3M46 21v4M39 28v4" stroke="#3f8fb5" />
    </>
  ),
  sonstiges: (
    <>
      <path d="M24 5v13" stroke={INK} strokeWidth="8" />
      <path d="M24 5v12" stroke={TOMATO} strokeWidth="4" />
      <path d="M24 18v7" strokeWidth="3" />
      <path d="M15 25h18v7c0 6-5 10-9 13-4-3-9-7-9-13Z" fill={STEEL} />
      <path d="M24 29v8" />
    </>
  ),
};

const PAPER: Record<string, string> = {
  rasenmähen: "#dcefd3",
  heckenschnitt: "#d3e8dc",
  unkraut: "#eadfcd",
  blumenbeete: "#fbe1d7",
  laub: "#fdebc4",
  baumpflege: "#dcebd9",
  gartendesign: "#e4ebdf",
  bewässerung: "#dbecf3",
  sonstiges: "#ebe8dc",
};

export function ServiceIcon({ type, className }: { type: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke={INK}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn("size-6 shrink-0", className)}
    >
      {DRAWINGS[type] ?? DRAWINGS.sonstiges}
    </svg>
  );
}

/** Symbol auf farbigem Feld, z. B. am Anfang einer Listenzeile. */
export function ServiceTile({ type, className }: { type: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex size-12 shrink-0 items-center justify-center rounded-lg dark:brightness-90", className)}
      style={{ ...PAPER_INK, backgroundColor: PAPER[type] ?? PAPER.sonstiges }}
    >
      <ServiceIcon type={type} className="size-[68%]" />
    </span>
  );
}

export function ServicePicture({ type, className }: { type: string; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("flex w-full items-center justify-center dark:brightness-[.85]", className)}
      style={{ ...PAPER_INK, backgroundColor: PAPER[type] ?? PAPER.sonstiges }}
    >
      <ServiceIcon type={type} className="h-auto w-3/5 sm:h-3/5 sm:w-auto" />
    </div>
  );
}
