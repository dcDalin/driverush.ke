/**
 * The verdict under a scene waits for the scene to show it (owner,
 * 2026-12-04: runs are played live, so nobody knows when a crash or a stop
 * comes until it does). A question (`SceneChoice`) asks for the wait at
 * Check (`wait`); the stage says when its run's moment has been shown
 * (`SceneMomentContext`, from `SceneStage`), and the verdict lands a beat
 * after, never sooner than `least` after Check.
 */
import * as React from "react";

/** Called by the stage once its run's moment has been shown. */
export const SceneMomentContext = React.createContext<(() => void) | null>(
  null,
);

/** The longest a verdict waits for a scene that never says (ms). */
const GIVE_UP = 15000;
/** How long after the moment the verdict lands (ms). */
const AFTER = 400;

export function useMomentWait(least: number) {
  const pending = React.useRef<{
    resolve: (ms: number) => void;
    since: number;
    timer: number;
  } | null>(null);
  React.useEffect(
    () => () => {
      if (pending.current) window.clearTimeout(pending.current.timer);
    },
    [],
  );
  const wait = React.useCallback(
    () =>
      new Promise<number>((resolve) => {
        if (pending.current) window.clearTimeout(pending.current.timer);
        const since = performance.now();
        const timer = window.setTimeout(() => {
          pending.current = null;
          resolve(0);
        }, GIVE_UP);
        pending.current = { resolve, since, timer };
      }),
    [],
  );
  const reached = React.useCallback(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    window.clearTimeout(p.timer);
    const elapsed = performance.now() - p.since;
    p.resolve(Math.max(least - elapsed, AFTER));
  }, [least]);
  return { wait, reached };
}
