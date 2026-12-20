import type { BoardTier } from "@workspace/board-3d/quality";

import { GAME_FRAME } from "./game-frame";

/**
 * The sharp picture (shadows, the cars' full finish, up to twice the
 * screen's pixels) on any computer that gets the game frame, a small
 * laptop window too; the lighter one on phones and tablets.
 */
export function tierOfScreen(): BoardTier {
  if (typeof window === "undefined") return "low";
  const fine = window.matchMedia("(pointer: fine)").matches;
  return fine && window.matchMedia(GAME_FRAME).matches ? "high" : "low";
}
