/**
 * The stick's state between the page and the table. The stick itself is 3D,
 * drawn in the table's canvas (`components/board/table/drive-stick.tsx`);
 * the words round it (the first-push hint, "Reverse") stay in the page
 * (`board-controls.tsx`). They meet here.
 *
 * Only what changes rarely lives in the store (and re-renders): whether the
 * stick is live, whether it should show how to push it, whether it has been
 * pushed. Where the knob is goes straight into `runtime.ts`'s `stick`, and
 * whether a thumb holds it into `touch`, both read every step and never
 * through React.
 */
import { create } from "zustand";

export type StickHud = {
  /** The learner may drive: the stick is drawn and takes a thumb. */
  active: boolean;
  /** Show how to push the stick when it sits unpushed (the first drive). */
  nudge: boolean;
  /** The resting knob is showing how to push it now. */
  nudging: boolean;
  /** The stick has been pushed this drive, and by which hand first. */
  pushed: "touch" | "keys" | null;
  /** The learner's thumb is holding the stick (or not), for the page. */
  held: boolean;
  /**
   * Where the page keeps room for the stick, in CSS pixels from the top left
   * of the window: the band along the bottom a thumb may land in, and the
   * middle of the resting stick. The page measures it; the stick sits there.
   */
  layout: StickLayout | null;
};

export type StickLayout = {
  band: { x0: number; y0: number; x1: number; y1: number };
  rest: { x: number; y: number };
};

export const useStickHud = create<StickHud>()(() => ({
  active: false,
  nudge: false,
  nudging: false,
  pushed: null,
  held: false,
  layout: null,
}));

/** The page's room for the stick, measured. */
export function setStickLayout(layout: StickLayout): void {
  const was = useStickHud.getState().layout;
  if (
    was &&
    was.band.x0 === layout.band.x0 &&
    was.band.x1 === layout.band.x1 &&
    was.band.y0 === layout.band.y0 &&
    was.band.y1 === layout.band.y1 &&
    was.rest.x === layout.rest.x &&
    was.rest.y === layout.rest.y
  ) {
    return;
  }
  useStickHud.setState({ layout });
}

/** A thumb is on the stick: the keys give way to it. Read every step. */
export const touch = { dragging: false };

/** The page says whether the stick is live, and whether to nudge. */
export function setStickLive(active: boolean, nudge: boolean): void {
  const now = useStickHud.getState();
  if (now.active === active && now.nudge === nudge) return;
  useStickHud.setState({
    active,
    nudge,
    nudging: active && nudge ? now.nudging : false,
  });
}

/** The stick was pushed past its dead zone: the hint and the nudge go. */
export function markPushed(by: "touch" | "keys"): void {
  const now = useStickHud.getState();
  if (now.pushed && !now.nudging) return;
  useStickHud.setState({ pushed: now.pushed ?? by, nudging: false });
}

/** Show the learner how to push the stick (the first drive). */
export function startNudge(): void {
  const now = useStickHud.getState();
  if (!now.active || !now.nudge || now.pushed || now.nudging) return;
  useStickHud.setState({ nudging: true });
}

/** A fresh drive: nothing pushed yet. */
export function resetStickHud(): void {
  useStickHud.setState({ pushed: null, nudging: false, held: false });
  touch.dragging = false;
}
