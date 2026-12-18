import * as React from "react";

import type { CourseProgress } from "./board/curriculum";
import { useStoreString } from "./progress/snapshot";

/**
 * Which levels of the board course are done, read-only, for the pages that
 * list them or link to the next one. It reads the saved key and not the store,
 * so those pages don't load the game's store to draw a button. On a learner
 * page the account's copy is read until the phone holds it (`snapshot.tsx`);
 * elsewhere `null` on the server and during hydration, as before.
 */
export function useCourseProgress(): CourseProgress | null {
  const raw = useStoreString("board");
  return React.useMemo(() => parseCourseProgress(raw), [raw]);
}

/** The board's saved progress from its store's string (its persist blob). */
export function parseCourseProgress(
  raw: string | null | undefined,
): CourseProgress | null {
  if (raw == null) return null;
  try {
    const state = (JSON.parse(raw || "{}") as { state?: CourseProgress }).state;
    return {
      learned: Array.isArray(state?.learned) ? state.learned : [],
      bestStars: state?.bestStars ?? {},
      bestScores: state?.bestScores,
      daily: state?.daily,
      mockBest: state?.mockBest,
    };
  } catch {
    return { learned: [], bestStars: {} };
  }
}
