/**
 * "Am I ready for my NTSA test?" across the whole course (owner,
 * 2026-12-05), for the course map's overview: the three parts the test
 * asks about, each 0 to 100 and ready at 80, the mock test, one number for
 * all of it, and the part to work on next.
 *
 *   board   the Model Town Board's `readiness` (stars count), what schools see
 *   signs   signs known (a strong review box) in either trainer, of all 145
 *   theory  theory skills held at a strong review box (`theoryReadiness`)
 *
 * Ready for the test means every part ready and a mock test passed (4 of 5
 * tasks driven clean, `PROGRESS_LIMITS.mockPassClean`). The board counts
 * double in the one number: it is the part learners fail. Pure, so the page
 * and its tests agree.
 */
import type { CourseProgress } from "~/lib/board/curriculum";
import { readiness as boardReadiness } from "~/lib/board/curriculum";
import { PROGRESS_LIMITS } from "~/lib/progress/limits";

export type PartId = "board" | "signs" | "theory";

/** How much each part weighs in the one number. */
export const READINESS_WEIGHTS: Readonly<Record<PartId, number>> = {
  board: 2,
  signs: 1,
  theory: 1,
};

/** A part at this share or more is ready (the schools' "ready" line). */
export const PART_READY = PROGRESS_LIMITS.readyReadiness;

export type Part = { id: PartId; percent: number; ready: boolean };

export type Stage = "none" | "started" | "way" | "near" | "ready";

export type TestReadiness = {
  /** 0 to 100, the parts weighed by `READINESS_WEIGHTS`. */
  overall: number;
  parts: Part[];
  mock: { clean: number; total: number; passed: boolean } | null;
  /** Every part ready and a mock test passed. */
  ready: boolean;
  stage: Stage;
  /** What to work on next: the weakest part, then the mock test. */
  focus: PartId | "mock" | null;
};

export type ReadinessInput = {
  board: CourseProgress;
  /** Signs known, of how many. */
  signs: { known: number; total: number };
  /** Theory skills held, 0 to 100. */
  theory: number;
};

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** "Not started", "Getting started", "On the way", "Nearly there", "Ready". */
export const STAGE_LABEL: Readonly<Record<Stage, string>> = {
  none: "Not started",
  started: "Getting started",
  way: "On the way",
  near: "Nearly there",
  ready: "Ready for your test",
};

export function testReadiness(input: ReadinessInput): TestReadiness {
  const percents: Record<PartId, number> = {
    board: clamp(boardReadiness(input.board)),
    signs: clamp(
      input.signs.total > 0 ? (input.signs.known / input.signs.total) * 100 : 0,
    ),
    theory: clamp(input.theory),
  };
  const ids = Object.keys(READINESS_WEIGHTS) as PartId[];
  const parts = ids.map((id) => ({
    id,
    percent: percents[id],
    ready: percents[id] >= PART_READY,
  }));
  const weight = ids.reduce((sum, id) => sum + READINESS_WEIGHTS[id], 0);
  const overall = clamp(
    ids.reduce((sum, id) => sum + percents[id] * READINESS_WEIGHTS[id], 0) /
      weight,
  );

  const best = input.board.mockBest;
  const mock = best
    ? {
        clean: best.clean,
        total: best.total,
        passed: best.clean >= PROGRESS_LIMITS.mockPassClean,
      }
    : null;
  const partsReady = parts.every((p) => p.ready);
  const ready = partsReady && mock?.passed === true;

  // The weakest part not yet ready; on a tie, the board, then signs, then
  // theory (the course's own order).
  let focus: TestReadiness["focus"] = null;
  for (const part of parts) {
    if (part.ready) continue;
    if (focus === null || part.percent < percents[focus as PartId]) {
      focus = part.id;
    }
  }
  if (focus === null && !mock?.passed) focus = "mock";

  const stage: Stage = ready
    ? "ready"
    : partsReady || overall >= PART_READY
      ? "near"
      : overall >= 40
        ? "way"
        : overall > 0 || mock
          ? "started"
          : "none";

  return { overall, parts, mock, ready, stage, focus };
}
