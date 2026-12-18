/**
 * One place of a `<Hotspot>`: read by the Hotspot, renders nothing itself.
 * In a file of its own because the Hotspot is fetched only by lessons that
 * use one (`lazy-blocks.tsx`), while a part has to be the same function for
 * the lesson that writes it and the block that reads it.
 */
import type * as React from "react";

export type SpotProps = {
  /** The place's name in the scene (`hotspot-scenes.ts`). */
  at: string;
  correct?: boolean;
  because?: string;
  /** What the place is, in words: its name for a screen reader and below. */
  children?: React.ReactNode;
};

export function Spot(_: SpotProps) {
  return null;
}
