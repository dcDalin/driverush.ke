/**
 * `<Step>`: one step of an `<Order>` (or of a `<WorkedExample>`), written
 * in its right place among the others. Its own file, so the tag costs
 * nothing: `<Order>` itself is fetched only by a lesson that uses it.
 */
import type * as React from "react";

export type StepProps = {
  because?: string;
  /** In a `<WorkedExample scene>`: the moment (s) the picture holds on. */
  at?: number;
  children?: React.ReactNode;
};

/** One step, in its right place among the others (read by `<Order>`). */
export function Step(_: StepProps) {
  return null;
}
