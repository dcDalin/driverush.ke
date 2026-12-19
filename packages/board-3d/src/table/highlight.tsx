/**
 * A thing on the table picked out whole: every mesh of a car (or a cone, a
 * person) drawn with an outline round its own shape, the way an editor
 * picks an object, instead of a ring on the road. Set `Highlight` round
 * what to pick out; each mesh carries an `<Edge />`, which draws nothing
 * until it is.
 */
import { Outlines } from "@react-three/drei";
import * as React from "react";

export type HighlightLook = {
  color: string;
  /** Screen pixels: the same on a phone as zoomed right in. */
  thickness: number;
};

export const Highlight = React.createContext<HighlightLook | null>(null);

/** Picked: the room's teal, bold. */
export const PICKED: HighlightLook = { color: "#1fb6c1", thickness: 5 };
/** Under the finger or the mouse, and can be picked: lighter. */
export const HOVERED: HighlightLook = { color: "#8fe3e8", thickness: 2.5 };
/** Would land where there is no room: red. */
export const BLOCKED: HighlightLook = { color: "#e5243b", thickness: 5 };

/** Inside a mesh: its outline while a `Highlight` is set round it. */
export function Edge() {
  const look = React.useContext(Highlight);
  if (!look) return null;
  return (
    <Outlines
      color={look.color}
      thickness={look.thickness}
      // Pixels. drei 10.7's shader has its two branches the wrong way round:
      // `screenspace` grows the shape in world units (4 would be 4 m), off
      // moves it out on the screen. Kept off for an edge in pixels.
      screenspace={false}
      // Smoothed all round: the models' hard edges would split the shell
      // at every corner. Only big parts carry an edge, so the copy is small.
      angle={Math.PI}
      toneMapped={false}
    />
  );
}
