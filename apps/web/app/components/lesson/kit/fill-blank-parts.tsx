/**
 * `<FillBlank>`'s parts: `<Chip>`, a word for the gap, and `<Blank />`,
 * the gap in the sentence. Their own file, so the tags cost nothing:
 * `<FillBlank>` itself (with its dragging) is fetched only by a lesson
 * that uses it.
 */
import * as React from "react";

import { BlankContext } from "./fill-blank-context";

export type ChipProps = {
  correct?: boolean;
  because?: string;
  children?: React.ReactNode;
};

/** A word for the gap (read by `<FillBlank>`). */
export function Chip(_: ChipProps) {
  return null;
}

/** The gap in a `<FillBlank>` sentence. */
export function Blank() {
  const gap = React.use(BlankContext);
  // Word joiners either side: the gap never wraps away from the word or
  // the full stop beside it ("stopping ." on a line of its own).
  return (
    <>
      {"⁠"}
      {gap ?? (
        <span className="mx-1 inline-flex min-w-24 border-b-[3px] border-ink-2/50 align-baseline">
          {" "}
        </span>
      )}
      {"⁠"}
    </>
  );
}
