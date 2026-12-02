/**
 * The bar on top of a lesson (Gonasi's segmented progress): one segment per
 * block, as wide as the block's weight. A done segment fills from the left
 * with a little spring; the one being played breathes.
 */
import "./lesson-play.css";

import type { BlockInfo } from "~/lib/lesson/block-types";
import { cn } from "~/lib/utils";

import type { Outcome } from "./block-runner";

export function SegmentedProgress({
  blocks,
  active,
  activeDone,
  outcomes = {},
  continuous = false,
}: {
  blocks: readonly BlockInfo[];
  active: number;
  /** The active block is answered (its segment fills before Continue). */
  activeDone: boolean;
  /**
   * How each answered block went, one rule for every kind of block: right
   * first time is green; right after a miss, or missed with the answer
   * then shown, is amber; shown by Show me, or a guess, is "seen" (grey).
   */
  outcomes?: Readonly<Record<string, Outcome>>;
  /**
   * One step on screen (Brilliant's way): one rounded bar that fills in
   * Kenya green as the lesson goes, not a segment per block.
   */
  continuous?: boolean;
}) {
  const done = Math.min(blocks.length, active + (activeDone ? 1 : 0));
  if (continuous) {
    const total = blocks.reduce((sum, b) => sum + b.weight, 0) || 1;
    const filled = blocks.slice(0, done).reduce((sum, b) => sum + b.weight, 0);
    return (
      <div
        role="progressbar"
        aria-label="Lesson progress"
        aria-valuemin={0}
        aria-valuemax={blocks.length}
        aria-valuenow={done}
        className="relative h-3.5 min-w-0 flex-1 overflow-hidden rounded-full bg-state-todo"
      >
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-state-done transition-[width] duration-500 ease-snap"
          style={{ width: `${(filled / total) * 100}%` }}
        >
          {/* A highlight along its top, as a raised thing has. */}
          <span className="absolute inset-x-2 top-[3px] h-[3px] rounded-full bg-white/30" />
        </span>
      </div>
    );
  }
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
          // Never a sliver: a light block is at least a dot.
          className="relative h-full min-w-2.5 basis-0 overflow-hidden rounded-full bg-state-todo"
        >
          <span
            className={cn(
              "lesson-segment-fill absolute inset-0 rounded-full",
              outcomes[b.id] === "seen"
                ? // Grey, but a grey that shows on the empty track in
                  // both themes (the locked grey is the track's own).
                  "bg-neutral-strong"
                : outcomes[b.id] === "missed" || outcomes[b.id] === "later"
                  ? "bg-state-next"
                  : "bg-state-done",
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
