/**
 * The bar on top of a lesson (Gonasi's segmented progress): one segment per
 * block, as wide as the block's weight. A done segment fills from the left
 * with a little spring; the one being played breathes.
 */
import "./lesson-play.css";

import type { BlockInfo } from "~/lib/lesson/block-types";
import { cn } from "~/lib/utils";

export function SegmentedProgress({
  blocks,
  active,
  activeDone,
}: {
  blocks: readonly BlockInfo[];
  active: number;
  /** The active block is answered (its segment fills before Continue). */
  activeDone: boolean;
}) {
  const done = Math.min(blocks.length, active + (activeDone ? 1 : 0));
  return (
    <div
      role="progressbar"
      aria-label="Lesson progress"
      aria-valuemin={0}
      aria-valuemax={blocks.length}
      aria-valuenow={done}
      className="flex h-2.5 min-w-0 flex-1 gap-1"
    >
      {blocks.map((b, i) => (
        <span
          key={b.id}
          style={{ flexGrow: b.weight }}
          className="relative h-full basis-0 overflow-hidden rounded-full bg-state-todo"
        >
          <span
            className={cn(
              "lesson-segment-fill absolute inset-0 rounded-full bg-state-done",
              i < done ? "scale-x-100" : "scale-x-0",
            )}
          />
          {i === active && !activeDone ? (
            <span className="lesson-segment-now absolute inset-0 rounded-full bg-state-now" />
          ) : null}
        </span>
      ))}
    </div>
  );
}
