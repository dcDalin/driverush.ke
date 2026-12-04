/**
 * A value read from a scene's clock (the light showing), as React state
 * that changes only when the value does: for words and lamps drawn over
 * the picture, outside the canvas. (A clock of a block's own is ticked in
 * the canvas by `ClockDriver`, `use-scene-clock.ts`.)
 */
import * as React from "react";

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
