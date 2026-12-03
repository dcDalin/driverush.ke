/**
 * A scene's clock: how far into its run the picture is. It stands at
 * `startAt` until the scene is ready (nothing plays behind the loader),
 * then runs on the wall clock; it restarts whenever `run` changes. The
 * judges read `now()`, the picture reads it every frame, so what is
 * judged is what was seen.
 */
import * as React from "react";

export type SceneClockOptions = {
  /** Seconds. */
  duration: number;
  loop?: boolean;
  paused?: boolean;
  /** Start again from `startAt` whenever this changes. */
  run: string | number;
  startAt?: number;
  /** Show where everything ends up, without the journey. */
  finished?: boolean;
  /** The scene is on screen and complete: the clock may run. */
  ready: boolean;
};

export type SceneClock = {
  now: () => number;
  /** Whether time is passing (the picture must redraw every frame). */
  running: () => boolean;
};

export function useSceneClock(options: SceneClockOptions): SceneClock {
  const { duration, loop = false, paused = false, run, ready } = options;
  const startAt = options.startAt ?? 0;
  const finished = options.finished ?? false;
  const state = React.useRef({
    // Seconds into the run at `wall`, and the wall clock then (ms), or
    // null while the clock stands.
    at: startAt,
    wall: null as number | null,
  });

  const read = React.useCallback(() => {
    const s = state.current;
    const t =
      s.wall === null ? s.at : s.at + (performance.now() - s.wall) / 1000;
    if (loop) return ((t % duration) + duration) % duration;
    return Math.min(Math.max(0, t), duration);
  }, [duration, loop]);

  // A new run, or a new moment to stand at: start over from there.
  React.useLayoutEffect(() => {
    const still =
      !loop &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    state.current = {
      at: finished || still ? duration : startAt,
      wall: null,
    };
  }, [run, startAt, finished, duration, loop]);

  // Runs only when ready and not paused; a pause holds the moment.
  React.useLayoutEffect(() => {
    const s = state.current;
    const go = ready && !paused && !finished;
    if (go && s.wall === null) {
      s.wall = performance.now();
    } else if (!go && s.wall !== null) {
      s.at = read();
      s.wall = null;
    }
  }, [ready, paused, finished, run, startAt, read]);

  return React.useMemo(
    () => ({
      now: read,
      running: () => {
        const s = state.current;
        return s.wall !== null && (loop || read() < duration);
      },
    }),
    [read, loop, duration],
  );
}
