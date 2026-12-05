/**
 * A scene's clock: how far into its run the picture is. It stands at
 * `startAt` until the scene is ready (nothing plays behind the loader),
 * then runs; it restarts whenever `run` changes. The judges read `now()`,
 * the picture reads it every frame, and a scene's physics is stepped to it
 * (`world3d/sim-world.tsx`): one clock, so what is judged is what was seen.
 *
 * It is ticked by the canvas's own frames (`<ClockDriver>`, from a
 * `useFrame`), so a tab out of sight (no frames) holds it, and its speed
 * can change as it goes: the learner's slow motion (`setSlow`, half speed),
 * and the scene's own teaching moments (`slowAt`), where it eases down to a
 * crawl and back. A moment learnt only as it happens (a crash in a run
 * being played for the first time) slows the play from then on, never with
 * a jolt. Looping (a scene that is done replays its lesson quietly), it
 * rests a beat on the last frame before starting again.
 *
 * A scene that cannot be drawn (its still picture shows instead) has no
 * frames: `dom` ticks it from the page's own animation frames.
 */
import { useFrame, useThree } from "@react-three/fiber";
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
  /** Ticked by the page, not a canvas (a scene drawn as its still picture). */
  dom?: boolean;
  /**
   * Seconds a loop rests on its last frame before it starts again (left
   * out, 1.4): a done story's livery beat is longer (`director.tsx`).
   */
  rest?: number;
};

export type SceneClock = {
  now: () => number;
  /** Whether time is passing (the picture must redraw every frame). */
  running: () => boolean;
  /** From the start again (or from `startAt`), playing. */
  replay: () => void;
  /**
   * How many times Watch again was pressed for this run: a scene's physics
   * starts afresh on each (`sim-world.tsx` is keyed by it).
   */
  replays: number;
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
  /**
   * Moves the clock on by `dt` seconds of the screen's time; true while it
   * is running (`<ClockDriver>` calls it every frame).
   */
  tick: (dt: number) => boolean;
  /** Tells `listener` whenever the clock jumps or starts (so a frame is drawn). */
  onJump: (listener: () => void) => () => void;
};

/** How slow a teaching moment plays, and over how long around it (s). */
const CRAWL = 0.3;
const BEFORE = 0.5;
const AFTER = 1.4;
/** How long a moment learnt late takes to slow the play (s). */
const EASE_IN = 0.35;
/** How long a looping scene rests on its last frame, unless told (s). */
const REST = 1.4;
/** The dip at a loop's seam: out over the end of the rest, in after (s). */
const DIP_OUT = 0.35;
const DIP_IN = 0.45;
/** The learner's slow motion: half speed (the ½× button). */
const SLOW = 0.5;
/** The most screen time one tick moves it on (a slow frame plays slower). */
const MAX_TICK = 0.1;

export function useSceneClock(options: SceneClockOptions): SceneClock {
  const { duration, loop = false, paused = false, run, ready } = options;
  const seamless = options.seamless ?? false;
  const startAt = options.startAt ?? 0;
  const loopFrom = options.loopFrom ?? startAt;
  const finished = options.finished ?? false;
  const dom = options.dom ?? false;
  const [slow, setSlowState] = React.useState(false);
  // Watch again: the scene's physics starts afresh.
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
    /** When each teaching moment became known (clock seconds). */
    known: new Map<number, number>(),
  });
  const slowAt = React.useRef(options.slowAt ?? []);
  slowAt.current = options.slowAt ?? [];
  const slowRef = React.useRef(slow);
  slowRef.current = slow;
  const loopRef = React.useRef(loop);
  loopRef.current = loop;
  const rest = options.rest ?? REST;
  const settings = React.useRef({ duration, seamless, rest });
  settings.current = { duration, seamless, rest };
  const listeners = React.useRef(new Set<() => void>());
  const jump = React.useCallback(() => {
    for (const listener of listeners.current) listener();
  }, []);

  // A new run, or a new moment to stand at: start over from there.
  // Whether it loops is read when it ends, not a reason to start again: a
  // block that becomes done keeps its picture going (no jump back).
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
    s.known.clear();
    jump();
  }, [run, startAt, loopFrom, finished, duration, jump]);

  const go = ready && !paused && !finished;
  React.useEffect(() => {
    state.current.going = go;
    if (go) jump();
  }, [go, run, startAt, replays, jump]);

  const tick = React.useCallback((wallDt: number): boolean => {
    const s = state.current;
    if (!s.going) return false;
    const { duration: end, seamless: wraps, rest: pause } = settings.current;
    const dt = Math.min(MAX_TICK, Math.max(0, wallDt)) * sceneSpeed();
    // Slower near a teaching moment: eased in and out, never a jolt. A
    // moment known ahead eases in before it; one learnt as it happened
    // eases in from then.
    let rate = slowRef.current ? SLOW : 1;
    for (const m of slowAt.current) {
      if (m < s.pass) continue;
      let known = s.known.get(m);
      if (known === undefined) {
        known = Math.min(s.at, m - BEFORE);
        s.known.set(m, known);
      }
      const d = s.at - m;
      const lead = Math.min(BEFORE, m - known);
      if (d > -lead && d < AFTER) {
        const edge =
          Math.min(d + lead, AFTER - d, EASE_IN, s.at - known) / EASE_IN;
        rate = Math.min(rate, 1 - (1 - CRAWL) * Math.max(0, Math.min(1, edge)));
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
        // Its moments are known now, ahead of them.
        s.known.clear();
      }
    } else {
      s.at += dt * rate;
      if (s.at >= end && loopRef.current && wraps && end > 0) {
        s.at %= end;
        s.pass = 0;
        s.wraps += 1;
      } else if (s.at >= end) {
        s.at = end;
        if (loopRef.current) s.rest = pause;
        else {
          s.going = false;
          return false;
        }
      }
    }
    return true;
  }, []);

  // Drawn as a still picture, the page's own frames tick it.
  React.useEffect(() => {
    if (!dom || !go) return;
    let last = performance.now();
    let frame = 0;
    const step = (wall: number) => {
      const dt = (wall - last) / 1000;
      last = wall;
      if (tick(dt)) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [dom, go, run, startAt, replays, tick]);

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
        state.current.known.clear();
        setReplays((n) => n + 1);
        jump();
      },
      replays,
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
      tick,
      onJump: (listener: () => void) => {
        listeners.current.add(listener);
        return () => {
          listeners.current.delete(listener);
        };
      },
    }),
    [read, slow, replays, tick, jump],
  );
}

/**
 * Ticks a scene clock from the canvas's frames (before anything reads it),
 * and keeps the frames coming while it runs, even on a canvas that only
 * draws on demand (a block's own move while the stage stands still).
 */
export function ClockDriver({ clock }: { clock: SceneClock }) {
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => {
    invalidate();
    return clock.onJump(() => invalidate());
  }, [clock, invalidate]);
  useFrame((_, delta) => {
    if (clock.tick(delta)) invalidate();
  }, -110);
  return null;
}
