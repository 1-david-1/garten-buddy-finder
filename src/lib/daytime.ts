import { useSyncExternalStore } from "react";

export type Daytime = "day" | "night";

/** Freiburg im Breisgau */
const LAT = 47.999;
const LON = 7.842;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Höhe der Sonne über dem Horizont in Freiburg, in Grad (auf etwa ein halbes Grad genau) */
export function sunHeight(date: Date) {
  const days = date.getTime() / 86_400_000 - 10_957.5;
  const mean = rad(357.529 + 0.98560028 * days);
  const along = rad(280.459 + 0.98564736 * days + 1.915 * Math.sin(mean) + 0.02 * Math.sin(2 * mean));
  const tilt = rad(23.439);
  const height = Math.asin(Math.sin(tilt) * Math.sin(along));
  const right = Math.atan2(Math.cos(tilt) * Math.sin(along), Math.cos(along));
  const hour = rad(280.46062 + 360.98564737 * days + LON) - right;
  return (
    (Math.asin(Math.sin(rad(LAT)) * Math.sin(height) + Math.cos(rad(LAT)) * Math.cos(height) * Math.cos(hour)) * 180) / Math.PI
  );
}

/** Nacht ist, wenn es draußen dunkel ist: ab dem Ende der Dämmerung, im Sommer also spät und im Winter früh. */
export const daytimeAt = (date: Date): Daytime => (sunHeight(date) < -6 ? "night" : "day");

const now = () => daytimeAt(new Date());
/** Beim ersten Anzeigen gilt, was der Server geschickt hat. Danach zählt sofort die eigene Uhr. */
const first = () => {
  const sent =
    typeof document === "undefined" ? undefined : document.querySelector<HTMLElement>("[data-daytime]")?.dataset.daytime;
  return sent === "day" || sent === "night" ? sent : now();
};

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 60_000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/** Tag oder Nacht in Deutschland, egal welche Zeitzone das Gerät hat */
export const useDaytime = () => useSyncExternalStore(subscribe, now, first);
