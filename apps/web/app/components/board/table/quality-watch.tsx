/**
 * Keeps the board at a quality the device can hold, whenever it draws
 * without stopping: a drive, a route playing back, the idle reel, a lesson's
 * camera moving, a replay. The board draws on demand otherwise, so a stretch
 * of drawing is found by its frames: one that runs a second with no gap is
 * watched by drei's `PerformanceMonitor`, which steps the ladder down when it
 * runs slow and back up when it has room to spare (`quality.ts`). A gap ends
 * the stretch, and the monitor with it, so a board that stood still is never
 * taken for a slow one.
 *
 * Every stretch of 5 seconds or more is measured (frames a second, sampled
 * once a second) and handed to `onStretch`.
 */
import { PerformanceMonitor } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as React from "react";

/** A gap between frames this long ends a stretch. */
const GAP_MS = 250;
/** A stretch is watched once it has run this long. */
const WATCH_AFTER_MS = 1000;
/** A stretch shorter than this is not reported. */
const REPORT_AFTER_S = 5;
/** Most samples kept from one stretch: half an hour of them. */
const MAX_SAMPLES = 1800;
/** Under this many frames a second, for most of 3 seconds: down a step. */
const SLOW_FPS = 26;
/** Over this, for most of 3 seconds: up a step. */
const FAST_FPS = 50;
/** Changes of step, up or down, before the board stops adapting this visit. */
const FLIPFLOPS = 3;

export type Stretch = {
  /** Frames a second, one sample a second. */
  samples: number[];
  seconds: number;
  rungStart: number;
};

export type Adapt = {
  /** Where the board stands on its ladder now. */
  rung: number;
  /** A step up (`stepUp`) would change anything on this screen. */
  canClimb: boolean;
  /** A step down (`stepDown`) would. */
  canDecline: boolean;
  /** Go down a step. */
  onSlow: () => void;
  /** Go up a step. */
  onFast: () => void;
  /** A stretch of drawing ended: how smooth it ran. */
  onStretch: (stretch: Stretch) => void;
};

type Run = {
  start: number;
  last: number;
  windowStart: number;
  frames: number;
  samples: number[];
  rungStart: number;
};

export function QualityWatch({
  adapt,
  paused,
}: {
  adapt: Adapt;
  /** Frames that are not the board's work (the opening turn round the car). */
  paused: () => boolean;
}) {
  const latest = React.useRef(adapt);
  latest.current = adapt;
  const run = React.useRef<Run | null>(null);
  const [watching, setWatching] = React.useState(false);
  const watchingRef = React.useRef(false);
  const [settled, setSettled] = React.useState(false);
  const flips = React.useRef(0);

  const end = React.useCallback(() => {
    const was = run.current;
    run.current = null;
    if (watchingRef.current) {
      watchingRef.current = false;
      setWatching(false);
    }
    if (!was) return;
    const seconds = (was.last - was.start) / 1000;
    if (seconds >= REPORT_AFTER_S && was.samples.length > 0) {
      latest.current.onStretch({
        samples: was.samples,
        seconds: Math.round(seconds),
        rungStart: was.rungStart,
      });
    }
  }, []);

  // The board stops asking for frames when nothing moves: notice the gap
  // here, so the monitor is gone before the next frame comes.
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      const r = run.current;
      if (r && performance.now() - r.last > GAP_MS) end();
    }, GAP_MS);
    return () => {
      window.clearInterval(timer);
      end();
    };
  }, [end]);

  // Before the scene's own work, and before the monitor counts the frame.
  useFrame(() => {
    const now = performance.now();
    let r = run.current;
    if (r && now - r.last > GAP_MS) {
      end();
      r = null;
    }
    if (!r) {
      run.current = {
        start: now,
        last: now,
        windowStart: now,
        frames: 0,
        samples: [],
        rungStart: latest.current.rung,
      };
      return;
    }
    r.last = now;
    r.frames += 1;
    if (now - r.windowStart >= 1000) {
      if (r.samples.length < MAX_SAMPLES) {
        r.samples.push((r.frames * 1000) / (now - r.windowStart));
      }
      r.frames = 0;
      r.windowStart = now;
    }
    if (!watchingRef.current && now - r.start >= WATCH_AFTER_MS) {
      watchingRef.current = true;
      setWatching(true);
    }
  }, -10);

  const bounds = React.useCallback(
    (): [number, number] => [
      latest.current.canDecline ? SLOW_FPS : 0,
      latest.current.canClimb ? FAST_FPS : Infinity,
    ],
    [],
  );
  const flipped = React.useCallback(() => {
    flips.current += 1;
    if (flips.current > FLIPFLOPS) setSettled(true);
  }, []);
  const onDecline = React.useCallback(() => {
    if (paused() || !latest.current.canDecline) return;
    latest.current.onSlow();
    flipped();
  }, [paused, flipped]);
  const onIncline = React.useCallback(() => {
    if (paused() || !latest.current.canClimb) return;
    latest.current.onFast();
    flipped();
  }, [paused, flipped]);
  const onFallback = React.useCallback(() => setSettled(true), []);

  if (!watching || settled) return null;
  return (
    <PerformanceMonitor
      ms={500}
      iterations={6}
      bounds={bounds}
      flipflops={FLIPFLOPS}
      onDecline={onDecline}
      onIncline={onIncline}
      onFallback={onFallback}
    />
  );
}
