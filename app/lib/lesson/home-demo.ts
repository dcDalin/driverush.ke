/**
 * The home page's opening question: the first block of the first theory
 * lesson, shown where a first visit lands, so the first thing a visitor
 * does is the thing the course is. Its words are the lesson's own
 * (`01-reading-the-road/01-stop-or-give-way.mdx`, block `hook`);
 * `home-demo.test.ts` fails if the two drift apart.
 *
 * Answering here counts in the lesson: "Keep going" saves the answer as
 * that block's (`seedHomeDemo`), and the lesson opens at its second block.
 */
import { analytics } from "~/lib/analytics";

import type { BlockInfo } from "./block-types";
import { lessonStarted } from "./theory-events";
import { activeAttempt, useTheoryStore } from "./theory-store";

export const HOME_DEMO = {
  chapterId: "reading-the-road",
  lessonId: "stop-or-give-way",
  blockId: "hook",
  /** The lesson's `minutes`. */
  minutes: 4,
  prompt:
    "The road looks clear. A matatu is far off on your right. What do you do?",
  options: [
    {
      outcome: "roll",
      label: "Roll through slowly",
      title: "Near miss.",
      because:
        "A boda boda was hidden behind the matatu. That is why the sign said STOP.",
    },
    {
      outcome: "stop",
      label: "Stop at the line, then go",
      title: "That's the one.",
      because:
        "You stopped, the boda boda you could not see went past, and then you went. Let's see why the sign asked for that.",
    },
  ],
} as const;

export type HomeDemoChoice = (typeof HOME_DEMO.options)[number]["outcome"];

/**
 * Saves the answer given on the home page as the lesson's first block, as
 * the lesson's own player would have (a guess: any answer is fine, and it
 * is not scored). Does nothing when the lesson is already under way or its
 * first block is no longer this one.
 */
export function seedHomeDemo(
  blocks: readonly BlockInfo[],
  choice: number,
  now = Date.now(),
): boolean {
  const block = blocks[0];
  if (!block || block.id !== HOME_DEMO.blockId || block.scored) return false;
  const store = useTheoryStore.getState();
  if (activeAttempt(store, HOME_DEMO.lessonId)) return false;
  store.start(HOME_DEMO.lessonId, now);
  // The lesson's own player finds the attempt begun, so says nothing.
  lessonStarted(HOME_DEMO.lessonId);
  analytics.theoryLessonStarted({ lesson: HOME_DEMO.lessonId, from: "home" });
  store.saveBlock(
    HOME_DEMO.lessonId,
    block,
    {
      score: 100,
      tries: 1,
      revealed: false,
      hash: block.hash,
      state: { answer: choice, phase: "right", misses: 0 },
    },
    now,
  );
  return true;
}
