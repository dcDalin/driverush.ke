/**
 * The 3D board's stills, one per painted part (`features.ts`), shown by a
 * board word's popup (`<Term>` with `art: { board }`, `<Peek board>`).
 * Photographed by `npm run board:stills` into `board-stills.gen.ts`.
 */
import { BOARD_FEATURES } from "@workspace/board-core/features";

import { BOARD_STILLS } from "./board-stills.gen";

/** The still of this part, and what it shows, or null without one. */
export function boardStill(id: string): { src: string; alt: string } | null {
  const src = BOARD_STILLS[id];
  const feature = BOARD_FEATURES.find((f) => f.id === id);
  if (!src || !feature) return null;
  return {
    src,
    alt: `The model town board: the ${feature.name.toLowerCase()}.`,
  };
}

/** What is wrong with a part named for its still, or empty when it shows. */
export function boardStillProblem(id: string): string {
  if (!BOARD_FEATURES.some((f) => f.id === id)) {
    return "names no painted part of the board (features.ts)";
  }
  if (!BOARD_STILLS[id]) return "has no still (npm run board:stills)";
  return "";
}
