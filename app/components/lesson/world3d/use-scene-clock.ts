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

import { sceneSpeed } from "./overlap-watch";

export type SceneClockOptions = {
  /** Seconds. */
  duration: number;
  loop?: boolean;
  /**
   * The run repeats exactly (traffic and roadside the same at its end as
   * at its start): it loops straight on, with no rest and no dip.
   */
  seamless?: boolean;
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
  /**
   * How far the picture is dipped (0 to 1) around a loop's new start, so
   * a replay fades out and in instead of every car jumping back.
   */
  seam: () => number;
  /** How many times it has gone round seamlessly (a jump nobody sees). */
  wraps: () => number;
  /**
   * Takes so far: one for each time the picture started from somewhere
   * (the first start, a new run, a loop's restart, Watch again), never a
   * seamless wrap. The camera opens a take on your car (`director.tsx`).
   */
  takes: () => number;
  /** Seconds into this take, at the scene's own speed. */
  take: () => number;
  /** Seconds left of a loop's rest on its last frame (0 when not resting). */
  resting: () => number;
};

/** How slow a teaching moment plays, and over how long around it (s). */
const CRAWL = 0.3;
const BEFORE = 0.5;
const AFTER = 1.4;
/** How long a looping scene rests on its last frame (s). */
const REST = 1.4;
/** The dip at a loop's seam: out over the end of the rest, in after (s). */
const DIP_OUT = 0.35;
const DIP_IN = 0.45;
/** The learner's slow motion. */
const SLOW = 0.4;

export function useSceneClock(options: SceneClockOptions): SceneClock {
  const { duration, loop = false, paused = false, run, ready } = options;
  const seamless = options.seamless ?? false;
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
    /** Seconds since the picture last jumped back (a loop, a replay). */
    since: Infinity,
    wraps: 0,
    takes: 0,
    take: 0,
  });
  const slowAt = React.useRef(options.slowAt ?? []);
  slowAt.current = options.slowAt ?? [];
  const slowRef = React.useRef(slow);
  slowRef.current = slow;

  // A new run, or a new moment to stand at: start over from there.
  // Whether it loops is read when it ends, not a reason to start again: a
  // block that becomes done keeps its picture going (no jump back).
  const loopRef = React.useRef(loop);
  loopRef.current = loop;
  const started = React.useRef(false);
  React.useLayoutEffect(() => {
    const still =
      !loopRef.current &&
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const at = finished || still ? duration : startAt;
    const s = state.current;
    // A new run that starts somewhere else than the picture stands (or
    // jumps to its end) comes up out of a dip, not with a cut; the first
    // run needs none.
    const jumped = started.current && Math.abs(s.at - at) > 0.05;
    if (jumped && import.meta.env.DEV) {
      console.debug(
        `[scene] clock ${String(run)} from ${s.at.toFixed(2)} to ${at.toFixed(2)}`,
      );
    }
    started.current = true;
    Object.assign(s, {
      at,
      rest: 0,
      from: loopFrom,
      pass: at,
      since: jumped ? 0 : s.since,
      takes: s.takes + 1,
      take: 0,
    });
  }, [run, startAt, loopFrom, finished, duration]);

  const go = ready && !paused && !finished;
  React.useEffect(() => {
    state.current.going = go;
    if (!go) return;
    let last = performance.now();
    let frame = 0;
    const tick = (wall: number) => {
      const s = state.current;
      const dt = Math.min(0.1, (wall - last) / 1000) * sceneSpeed();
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
      s.since += dt;
      s.take += dt;
      if (s.rest > 0) {
        s.rest -= dt;
        if (s.rest <= 0) {
          s.at = s.from;
          s.pass = s.from;
          s.since = 0;
          s.takes += 1;
          s.take = 0;
        }
      } else {
        s.at += dt * rate;
        if (s.at >= duration && loop && seamless && duration > 0) {
          s.at %= duration;
          s.pass = 0;
          s.wraps += 1;
        } else if (s.at >= duration) {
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
  }, [go, duration, loop, seamless, run, startAt, replays]);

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
        Object.assign(state.current, {
          at: from,
          rest: 0,
          pass: from,
          since: 0,
          takes: state.current.takes + 1,
          take: 0,
        });
        setReplays((n) => n + 1);
      },
      setSlow: setSlowState,
      slow,
      rate: () => state.current.rate,
      wraps: () => state.current.wraps,
      takes: () => state.current.takes,
      take: () => state.current.take,
      resting: () => Math.max(0, state.current.rest),
      seam: () => {
        const s = state.current;
        if (s.rest > 0) return Math.min(1, Math.max(0, 1 - s.rest / DIP_OUT));
        return s.since < DIP_IN ? 1 - s.since / DIP_IN : 0;
      },
    }),
    [read, slow],
  );
}
