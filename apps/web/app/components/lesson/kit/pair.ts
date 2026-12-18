/**
 * One pair of a `<Match>`, and one place on a `<FocusQuiz>` picture: read
 * by their blocks, render nothing themselves. In a file of their own because
 * both blocks are fetched only by lessons that use them (`lazy-blocks.tsx`),
 * while a part has to be the same function for the lesson that writes it and
 * the block that reads it.
 */
import type * as React from "react";

export type PairProps = {
  /** The left card's words (with `leftSign`, the sign's name aloud). */
  left?: string;
  /** Or a road sign on the left card, by its page slug. */
  leftSign?: string;
  right: string;
};

export function Pair(_: PairProps) {
  return null;
}

export type RegionProps = {
  /** Left edge, top edge, width and height: percentages of the picture. */
  x: number | string;
  y: number | string;
  w: number | string;
  h: number | string;
  /** Its name, shown when revealed. */
  label: string;
  /** More words under the name, once revealed. */
  children?: React.ReactNode;
};

export function Region(_: RegionProps) {
  return null;
}
