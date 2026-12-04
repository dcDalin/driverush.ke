/**
 * A theory lesson's moments, as progress events (`emit.ts`, sent by the
 * outbox): a lesson opened, a block answered (with its words' hash and the
 * new box of each skill it tests), a lesson finished. All on the learner's
 * own track. The database builds learner_block_progress and
 * learner_skill_progress from them (`record_learner_events.sql`).
 */
import { emitEvent } from "~/lib/progress/events/emit";

import type { BlockInfo } from "./block-types";
import type { BlockResult, SkillBoxes } from "./theory-store";

/** An attempt's id (`SavedLesson.id`) rides along, when there is one. */
const withAttempt = (attempt: string | undefined) =>
  attempt ? { attempt } : {};

export function lessonStarted(lessonId: string, attempt?: string) {
  emitEvent("level_started", {
    level: lessonId,
    payload: { kind: "lesson", ...withAttempt(attempt) },
  });
}

export function blockAnswered(
  lessonId: string,
  block: Pick<BlockInfo, "id" | "hash" | "skills">,
  result: BlockResult,
  seconds: number,
  skills: SkillBoxes,
  attempt?: string,
) {
  emitEvent("block_answered", {
    level: lessonId,
    payload: {
      ...withAttempt(attempt),
      block: block.id,
      hash: block.hash,
      score: Math.max(0, Math.min(100, Math.round(result.score))),
      tries: Math.max(0, Math.min(50, result.tries)),
      revealed: result.revealed,
      seconds: Math.max(0, Math.min(3600, Math.round(seconds))),
      // An older lesson chunk (a cached build) may not name its skills.
      skills: (block.skills ?? [])
        .slice(0, 10)
        .map((id) => ({ id, box: skills[id]?.box ?? 0 })),
    },
  });
}

export function lessonFinished(
  lessonId: string,
  run?: { attempt?: string; score: number; stars: number },
) {
  emitEvent("level_completed", {
    level: lessonId,
    payload: {
      kind: "lesson",
      ...(run
        ? {
            ...withAttempt(run.attempt),
            score: Math.max(0, Math.min(100, Math.round(run.score))),
            stars: Math.max(0, Math.min(3, run.stars)),
          }
        : {}),
    },
  });
}

/** A chapter's road test passed (each try's answers go as block events). */
export function roadTestPassed(
  roadTestLevel: string,
  right: number,
  total: number,
) {
  emitEvent("level_completed", {
    level: roadTestLevel,
    payload: { kind: "road_test", right, total },
  });
}
