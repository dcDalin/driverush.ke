/**
 * The pictures of the three courses: real 3D stills of the product, one for
 * everyone and the same on every environment (`lib/stills.ts`, owner,
 * 2026-12-05). Each shows what you do in it:
 *
 * - `board`: the game's own 3D table, low beside a plain car on the
 *   roundabout (owner, 2026-12-04: the drawing "doesn't make users want to
 *   play");
 * - `signs`: the signs trainer's own 3D models on a roadside ("the 3d signs
 *   here as a thumbnail");
 * - `theory`: a lesson's own 3D street scene, a taxi coming up to a zebra
 *   crossing with people at the kerb (the drawing's "fake brake lights"
 *   looked bad).
 *
 * Each comes in two sizes and shows its blur until it arrives. `view` is how
 * it is framed: `tile` for a card's picture, `banner` for a wide strip
 * across the top of one (`course-start.tsx`).
 */
import { cn } from "@workspace/ui/lib/utils";

import { stillBlur, STILLS } from "~/lib/stills";

export type CourseId = "theory" | "board" | "signs";

export type CoverView = "tile" | "banner";

/** Where a still is held in its frame (`object-position`). */
const FOCUS: Record<CourseId, Record<CoverView, string>> = {
  // The car sits low in the middle.
  board: { banner: "50% 75%", tile: "50% 65%" },
  // The signs' faces are high.
  signs: { banner: "50% 40%", tile: "50% 35%" },
  // The taxi on the left and the crossing in the middle.
  theory: { banner: "50% 55%", tile: "35% 50%" },
};

const LABEL: Record<CourseId, string> = {
  theory:
    "A taxi comes up to a zebra crossing on a street of shops, people waiting at the kerb.",
  board:
    "A car on the Model Town Board's roundabout, the green island behind it.",
  signs: "Three road signs in 3D on a roadside: STOP, give way and a 50 limit.",
};

export function CourseCover({
  course,
  view = "tile",
  priority = false,
  className,
}: {
  course: CourseId;
  view?: CoverView;
  /** The page's first picture (its LCP): fetched first, never lazily. */
  priority?: boolean;
  className?: string;
}) {
  const still = STILLS[course];
  const at = FOCUS[course][view];
  return (
    <img
      src={still.src}
      srcSet={still.srcSet}
      sizes="(min-width: 40rem) 36rem, 100vw"
      alt={LABEL[course]}
      width={1200}
      height={630}
      decoding="async"
      // React 19 renders the lowercase `fetchpriority` attribute from this.
      fetchPriority={priority ? "high" : undefined}
      // its blur until it arrives, placed as the picture is
      style={{ ...stillBlur(still, at), objectPosition: at }}
      className={cn("block h-full w-full object-cover", className)}
    />
  );
}

/**
 * The pictures the covers draw, for saving offline with the course
 * (`vite.config.ts` reads `cover/offline.gen.json`): none since they are
 * stills, which are kept once seen like any picture.
 */
export const COVER_PICTURES: readonly string[] = [];
