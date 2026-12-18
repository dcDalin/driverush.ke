/**
 * The board course's lessons (owner, 2026-12-04: lessons teach, drives
 * practise): each lesson's record and the attempt in progress, the same
 * records and rules as theory's (`theory-store.ts`), saved as the
 * `board-lessons` store. It is kept once per track, like the rest of the
 * board (`TRACK_STORES`), so a school pass has its own copy.
 */
import { PROGRESS_KEYS } from "~/lib/progress/keys";

import { createLessonStore, rehydrateLessons } from "../lesson/theory-store";

export const useBoardLessonStore = createLessonStore("board-lessons");

/** Re-reads the store now, or once the open lesson closes. */
export function rehydrateBoardLessons() {
  rehydrateLessons(useBoardLessonStore);
}

/** Whether a board lesson has been finished on this track. */
export function boardLessonDone(lessonId: string): boolean {
  return Boolean(useBoardLessonStore.getState().lessons[lessonId]?.doneAt);
}

// Another tab wrote: read the merged copy (once the open lesson closes).
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === PROGRESS_KEYS["board-lessons"] && event.newValue) {
      rehydrateBoardLessons();
    }
  });
}
