/**
 * Which practice cards the theory page will show (`practice-cards.tsx`),
 * read from the theory store's saved text: Review once enough questions
 * are met, Mistakes while any is left. Neither depends on the day, so the
 * server and the browser agree, and the page can hold the cards' places
 * before the browser draws them (owner, 2026-12-05).
 */
import {
  REVIEW_MIN,
  type ReviewBlock,
  reviewCounts,
  type ReviewState,
} from "./review";
import { REVIEW_BLOCKS } from "./review-blocks.gen";

export type PracticeShown = { review: boolean; mistakes: boolean };

const NONE: PracticeShown = { review: false, mistakes: false };

export function practiceShown(
  raw: string | null,
  index: readonly ReviewBlock[] = REVIEW_BLOCKS,
): PracticeShown {
  if (!raw) return NONE;
  try {
    const saved = JSON.parse(raw) as {
      version?: number;
      state?: Partial<ReviewState>;
    };
    // The store's version 1 was never released and starts clean.
    if ((saved.version ?? 0) < 2 || !saved.state) return NONE;
    // `now` only sets which questions are due, which is not asked here.
    const counts = reviewCounts(
      index,
      {
        lessons: saved.state.lessons ?? {},
        skills: saved.state.skills ?? {},
        mistakes: saved.state.mistakes ?? {},
      },
      0,
    );
    return { review: counts.met >= REVIEW_MIN, mistakes: counts.mistakes > 0 };
  } catch {
    return NONE;
  }
}
