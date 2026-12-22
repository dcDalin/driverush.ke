/**
 * The exercise on the board beside the one it was saved as
 * (docs/live/exercises.md): what Save would change.
 */
import type { Point, Pose2 } from "@workspace/live-protocol/board";
import type { Exercise, ExerciseNow } from "@workspace/live-protocol/room";

const samePoint = (a: Point | null, b: Point | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.z === b.z);

const samePose = (a: Pose2 | null, b: Pose2 | null) =>
  samePoint(a, b) && (a?.heading ?? 0) === (b?.heading ?? 0);

/** True when saving would change something: new, renamed or moved. */
export function exerciseChanged(
  saved: Exercise | null,
  now: ExerciseNow | null,
  start: Pose2 | null,
  finish: Point | null,
): boolean {
  if (!now) return false;
  if (!saved) return true;
  return (
    saved.name !== now.name ||
    !samePose(saved.start, start) ||
    !samePoint(saved.finish, finish)
  );
}
