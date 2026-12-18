/**
 * `<LineArt kind="yellow-broken" />`: a short stretch of road with one of
 * the painted lines on it, inline in any block (a card, an option, a
 * reading). The lines are `app/lib/lesson/road-lines.ts`;
 * `npm run lessons:check` fails on an unknown one.
 */
import { cn } from "@workspace/ui/lib/utils";

import { TAR, WHITE, YELLOW } from "~/components/course/cover/paint";
import { isRoadLine, ROAD_LINES } from "~/lib/lesson/road-lines";

export function LineArt({
  kind,
  label,
  size = "md",
}: {
  kind: string;
  /** Accessible name; the line's own name when left out. */
  label?: string;
  size?: "sm" | "md";
}) {
  if (!isRoadLine(kind)) return null;
  const line = ROAD_LINES[kind];
  return (
    <svg
      viewBox="0 0 120 48"
      role="img"
      aria-label={label ?? line.name}
      className={cn(
        "inline-block h-auto rounded-soft align-middle",
        size === "sm" ? "w-24" : "w-36",
      )}
    >
      <rect width="120" height="48" fill={TAR} />
      <line
        x1="0"
        y1="24"
        x2="120"
        y2="24"
        stroke={line.colour === "white" ? WHITE : YELLOW}
        strokeWidth="4"
        strokeDasharray={line.broken ? "18 12" : undefined}
        strokeDashoffset={line.broken ? -6 : undefined}
      />
    </svg>
  );
}
