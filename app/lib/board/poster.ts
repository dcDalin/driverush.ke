/**
 * The board's picture: a still of the game's own table, low beside the
 * learner's car on the roundabout, the island behind it. One picture,
 * shipped with the site (`public/og/`), so development, staging and
 * production all show the same one (owner, 2026-12-05: no picture that
 * changes with the day or the school). Its cars are plain: no school's
 * paint, so no school is shown over the others.
 *
 * `board-thumb.tsx` and `course-cover.tsx` offer both sizes with srcset;
 * the board's social card (`/og/board.jpg`) and the share picture are made
 * from it. Taken from `/tools/og?card=board-3d` by
 * `scripts/build-og-images.mjs` (`npm run build:og`).
 */
import type { CSSProperties } from "react";

import { BOARD_STILL_BLUR } from "./poster.gen";

/** The still, 1200 x 630. */
export const BOARD_STILL = "/og/board-3d.webp?v=2";
/** The same at 2400 x 1260, for sharp screens. */
export const BOARD_STILL_2X = "/og/board-3d-2400.webp?v=2";

/** Both, for an `<img srcSet>`. */
export const BOARD_STILL_SRCSET = `${BOARD_STILL} 1200w, ${BOARD_STILL_2X} 2400w`;

/**
 * The still's blur under it while it loads (`poster.gen.ts`, a ThumbHash
 * drawn at build time): the `<img>`'s own background, placed as its
 * `object-position` places the picture, so the blur and the still line up.
 * No script: it is there from the first paint.
 */
export function boardStillBlur(position: string): CSSProperties {
  return {
    backgroundImage: `url("${BOARD_STILL_BLUR}")`,
    backgroundSize: "cover",
    backgroundPosition: position,
  };
}
