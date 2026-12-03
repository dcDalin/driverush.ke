/**
 * Small pieces the timed scene blocks (the overtaking road, the dead and
 * the working traffic lights) share on top of `SceneStage`:
 *
 *  - `Redraw`: a second clock of the block's own (your car's move, while
 *    the stage's loop stands) keeps the picture drawing while it runs;
 *  - `RedrawOn`: a stopped picture (a Why? sheet's slider) draws again
 *    when the moment it stands at changes;
 *  - `useClockValue`: a value read from a clock (the light showing), as
 *    React state that changes only when the value does.
 */
import { useThree } from "@react-three/fiber";
import * as React from "react";

type Running = { running: () => boolean };

/** Draws every frame while `clock` runs, and a few frames after it stops. */
export function Redraw({ clock }: { clock: Running }) {
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => {
    let id = 0;
    let tail = 0;
    const tick = () => {
      if (clock.running()) {
        tail = 4;
        invalidate();
      } else if (tail > 0) {
        tail -= 1;
        invalidate();
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [clock, invalidate]);
  return null;
}

/** Draws once more whenever `value` changes. */
export function RedrawOn({ value }: { value: unknown }) {
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => {
    invalidate();
    const id = requestAnimationFrame(() => invalidate());
    return () => cancelAnimationFrame(id);
  }, [value, invalidate]);
  return null;
}

/**
 * `read(now())` as React state, followed every frame while `active`: the
 * component renders again only when the value changes. `read` may be a
 * new function each render; the latest is used.
 */
export function useClockValue<T>(
  now: React.RefObject<(() => number) | null>,
  read: (t: number) => T,
  active: boolean,
  /** Read afresh whenever this changes (a new run). */
  run?: unknown,
): T {
  const readRef = React.useRef(read);
  React.useLayoutEffect(() => {
    readRef.current = read;
  });
  const [value, setValue] = React.useState<T>(() =>
    read(now.current ? now.current() : 0),
  );
  React.useEffect(() => {
    const at = () => readRef.current(now.current ? now.current() : 0);
    setValue(at());
    if (!active) return;
    let id = 0;
    const tick = () => {
      setValue(at());
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active, now, run]);
  return value;
}
