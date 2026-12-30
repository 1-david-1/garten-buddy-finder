import { useDaytime, type Daytime } from "@/lib/daytime";

const FILES = import.meta.glob<string>(
  "../../assets/garten/{day,night,maske}-*.webp",
  {
    eager: true,
    query: "?url",
    import: "default",
  },
);
export const file = (name: string) => FILES[`../../assets/garten/${name}.webp`];
export const gardenUrl = (
  time: Daytime,
  frame: number,
  size: "s" | "l" | "xl",
) => file(`${time}-${frame}-${size}`);

/**
 * Ein Gartenbild, das zum Ambiente passt: Nacht im dunklen Design, sonst je nachdem, ob es draußen hell oder dunkel ist.
 * Das Design kennt nur der Browser. Darum stehen am Tag beide Bilder bereit, und dank "lazy" lädt nur das sichtbare.
 */
export function GardenImage({
  frame,
  sizes,
  className,
  priority,
}: {
  frame: number;
  sizes: string;
  className: string;
  priority?: boolean;
}) {
  const times: Daytime[] =
    useDaytime() === "night" ? ["night"] : ["day", "night"];
  return times.map((time) => (
    <img
      key={time}
      src={gardenUrl(time, frame, "l")}
      srcSet={`${gardenUrl(time, frame, "s")} 800w, ${gardenUrl(time, frame, "l")} 1400w, ${gardenUrl(time, frame, "xl")} 2240w`}
      sizes={sizes}
      width={2240}
      height={1600}
      alt=""
      loading="lazy"
      fetchPriority={priority ? "high" : undefined}
      draggable={false}
      className={`${className} ${times.length === 1 ? "" : time === "day" ? "dark:hidden" : "hidden dark:block"}`}
    />
  ));
}
