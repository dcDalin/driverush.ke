import type { BoardTier } from "@workspace/board-3d/quality";

/** The lighter picture on phones and small screens. */
export function tierOfScreen(): BoardTier {
  if (typeof window === "undefined") return "low";
  const fine = window.matchMedia("(pointer: fine)").matches;
  return fine && window.innerWidth >= 1024 ? "high" : "low";
}
