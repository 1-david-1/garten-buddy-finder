/**
 * Fortschritt der Führung als kleines Beet: Was noch kommt, ist ein Keimling. Der aktuelle Schritt ist eine Knospe, und was
 * hinter einem liegt, blüht. Gleicher Zeichenstil wie der Garten auf der Anmeldeseite (auth/garden-scene.tsx).
 */

import type { ReactNode } from "react";

const LEAF = "var(--s-crown)";

const petals = (n: number, r: number, petal: ReactNode) =>
  Array.from({ length: n }, (_, i) => (
    <g key={i} transform={`rotate(${(360 / n) * i}) translate(0 ${-r})`}>
      {petal}
    </g>
  ));

const BLOOMS = [
  <>
    {petals(8, 4.4, <ellipse rx="2.1" ry="3" fill="#ffffff" />)}
    <circle r="2.8" fill="#ffd84d" />
  </>,
  <path
    d="M0 5.5C-6 5.5-6.5-1-5.6-7c2.2.9 3.4 2.1 3.9 3.4C-1.3-6-.4-7.7 0-8.6.4-7.7 1.3-6 1.7-3.6 2.2-4.9 3.4-6.1 5.6-7 6.5-1 6 5.5 0 5.5Z"
    fill="#e8694c"
  />,
  <>
    {petals(9, 4.8, <ellipse rx="1.9" ry="3.2" fill="#ffd84d" />)}
    <circle r="3.4" fill="#8a5a36" />
  </>,
];

function Plant({
  x,
  state,
  kind,
}: {
  x: number;
  state: "seed" | "bud" | "bloom";
  kind: number;
}) {
  return (
    <g transform={`translate(${x} 31)`}>
      {state === "seed" ? (
        <path
          d="M0 0v-6M0-5c-4 .5-6-1.5-6.5-4.5C-3-10-.5-8.5 0-5ZM0-5c4 .5 6-1.5 6.5-4.5C3-10 .5-8.5 0-5Z"
          fill={LEAF}
        />
      ) : (
        <>
          <path d="M0 0v-15" />
          <path
            d="M0-3c-4 .5-6.5-1.5-7-4.5 4-.5 6.5 1 7 4.5ZM0-6c3.5.5 6-1 6.5-4-3.5-.5-6 1-6.5 4Z"
            fill={LEAF}
          />
          {state === "bud" ? (
            <path d="M0-14c-4.5 0-5-5 0-10 5 5 4.5 10 0 10Z" fill="#f3a48f" />
          ) : (
            <g transform="translate(0 -19)">{BLOOMS[kind % BLOOMS.length]}</g>
          )}
        </>
      )}
    </g>
  );
}

export function TourBed({
  count,
  index,
  className,
}: {
  count: number;
  index: number;
  className?: string;
}) {
  const width = count * 20 + 4;
  return (
    <span
      className={`garden-scene block ${className ?? ""}`}
      aria-hidden="true"
    >
      <svg
        viewBox={`0 0 ${width} 36`}
        width={width}
        height="36"
        className="max-w-full"
      >
        <g
          stroke="var(--icon-ink)"
          strokeWidth="1.3"
          strokeLinejoin="round"
          strokeLinecap="round"
          fill="none"
        >
          <path
            d={`M1 35c2-4 5-5 9-4.5H${width - 10}c4-.5 7 .5 9 4.5Z`}
            fill="#a9744f"
          />
          {Array.from({ length: count }, (_, i) => (
            <Plant
              key={i}
              x={12 + i * 20}
              kind={i}
              state={i < index ? "bloom" : i === index ? "bud" : "seed"}
            />
          ))}
        </g>
      </svg>
    </span>
  );
}
