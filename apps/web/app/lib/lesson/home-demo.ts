/**
 * The home page's opening question: the first block of the first theory
 * lesson, shown where a first visit lands, so the first thing a visitor
 * does is the thing the course is. Its words are the lesson's own
 * (`01-reading-the-road/01-stop-or-give-way.mdx`, block `hook`);
 * `home-demo.test.ts` fails if the two drift apart.
 *
 * Answering here carries into the lesson: "Keep going" opens it at this
 * same question with the visitor's answer already picked (`seedHomeDemo`),
 * so one tap plays it out there with its own verdict, right or wrong.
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
 * Carries the answer given on the home page into the lesson: its attempt is
 * begun, and the first block opens with that answer already picked (a
 * draft, not an answer), so the lesson's own player plays it out and says
 * how it went. Nothing is recorded as right: a wrong pick here reads as
 * wrong there. Does nothing when the lesson is already under way or its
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
  store.saveDraft(HOME_DEMO.lessonId, block.id, {
    answer: choice,
    phase: "answering",
    misses: 0,
  });
  return true;
}
