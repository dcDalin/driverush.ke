/**
 * A scene's clock: how far into its run the picture is. It stands at
 * `startAt` until the scene is ready (nothing plays behind the loader),
 * then runs; it restarts whenever `run` changes. The judges read `now()`,
 * the picture reads it every frame, so what is judged is what was seen.
 *
 * It ticks on the screen's frames, so its speed can change as it goes:
 * the learner's slow motion (`setSlow`), and the scene's own teaching
 * moments (`slowAt`), where it eases down to a crawl and back. Looping (a
 * scene that is done replays its lesson quietly), it rests a beat on the
 * last frame before starting again. A tab out of sight draws no frames,
 * and the clock waits with it.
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
  /** Where a replay or a loop starts (left out, `startAt`). */
  loopFrom?: number;
  /** Show where everything ends up, without the journey. */
  finished?: boolean;
  /** The scene is on screen and complete: the clock may run. */
  ready: boolean;
  /** Moments (seconds) the clock slows down around, to teach them. */
  slowAt?: readonly number[];
};

export type SceneClock = {
  now: () => number;
  /** Whether time is passing (the picture must redraw every frame). */
  running: () => boolean;
  /** From the start again (or from `startAt`), playing. */
  replay: () => void;
  setSlow: (slow: boolean) => void;
  slow: boolean;
  /** How fast it runs now, for the picture (1 normal). */
  rate: () => number;
};

/** How slow a teaching moment plays, and over how long around it (s). */
const CRAWL = 0.3;
const BEFORE = 0.5;
const AFTER = 1.4;
/** How long a looping scene rests on its last frame (s). */
const REST = 1.4;
/** The learner's slow motion. */
const SLOW = 0.4;

export function useSceneClock(options: SceneClockOptions): SceneClock {
  const { duration, loop = false, paused = false, run, ready } = options;
  const startAt = options.startAt ?? 0;
  const loopFrom = options.loopFrom ?? startAt;
  const finished = options.finished ?? false;
  const [slow, setSlowState] = React.useState(false);
  // A replay of a run that had ended starts the ticking again.
  const [replays, setReplays] = React.useState(0);
  const state = React.useRef({
    at: startAt,
    rest: 0,
    going: false,
    rate: 1,
    from: startAt,
    /** Where this pass began: a moment before it is not slowed for. */
    pass: startAt,
  });
  const slowAt = React.useRef(options.slowAt ?? []);
  slowAt.current = options.slowAt ?? [];
  const slowRef = React.useRef(slow);
  slowRef.current = slow;

  // A new run, or a new moment to stand at: start over from there.
  React.useLayoutEffect(() => {
    const still =
      !loop &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const at = finished || still ? duration : startAt;
    Object.assign(state.current, { at, rest: 0, from: loopFrom, pass: at });
  }, [run, startAt, loopFrom, finished, duration, loop]);

  const go = ready && !paused && !finished;
  React.useEffect(() => {
    state.current.going = go;
    if (!go) return;
    let last = performance.now();
    let frame = 0;
    const tick = (wall: number) => {
      const s = state.current;
      const dt = Math.min(0.1, (wall - last) / 1000);
      last = wall;
      // Slower near a teaching moment: eased in and out, never a jolt.
      let rate = slowRef.current ? SLOW : 1;
      for (const m of slowAt.current) {
        if (m < s.pass) continue;
        const d = s.at - m;
        if (d > -BEFORE && d < AFTER) {
          const edge = Math.min(d + BEFORE, AFTER - d, 0.35) / 0.35;
          rate = Math.min(rate, 1 - (1 - CRAWL) * Math.min(1, edge));
        }
      }
      s.rate = rate;
      if (s.rest > 0) {
        s.rest -= dt;
        if (s.rest <= 0) {
          s.at = s.from;
          s.pass = s.from;
        }
      } else {
        s.at += dt * rate;
        if (s.at >= duration) {
          s.at = duration;
          if (loop) s.rest = REST;
          else {
            s.going = false;
            return;
          }
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      state.current.going = false;
    };
  }, [go, duration, loop, run, startAt, replays]);

  const read = React.useCallback(() => {
    const t = state.current.at;
    return Math.min(Math.max(0, t), duration);
  }, [duration]);

  return React.useMemo(
    () => ({
      now: read,
      running: () => state.current.going,
      replay: () => {
        const from = state.current.from;
        Object.assign(state.current, { at: from, rest: 0, pass: from });
        setReplays((n) => n + 1);
      },
      setSlow: setSlowState,
      slow,
      rate: () => state.current.rate,
    }),
    [read, slow],
  );
}
