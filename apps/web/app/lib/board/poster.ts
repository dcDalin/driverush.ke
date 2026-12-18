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
 * from it. The files and its blur: `lib/stills.ts`.
 */
import type { CSSProperties } from "react";

import { stillBlur, STILLS } from "../stills";

/** The still, 1200 x 630. */
export const BOARD_STILL = STILLS.board.src;
/** The same at 2400 x 1260, for sharp screens. */
export const BOARD_STILL_2X = STILLS.board.src2x;
/** Both, for an `<img srcSet>`. */
export const BOARD_STILL_SRCSET = STILLS.board.srcSet;

/** The still's blur under it while it loads (`stillBlur`). */
export function boardStillBlur(position: string): CSSProperties {
  return stillBlur(STILLS.board, position);
}
