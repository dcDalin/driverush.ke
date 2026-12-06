/**
 * `<SteppedPhysics>`: `@react-three/rapier`'s `<Physics>`, paused, and stepped
 * by us from one `useFrame`, at a fixed 1/60 s (`docs/3d.md`, rule 7). So:
 *
 *  - the scene's time is the physics' time: `speed` slows it (½× replays) or
 *    holds it (0, an opening shot, a question on screen), and a test steps it
 *    exactly (`step(renderer, n)` runs n frames of 1/60 s);
 *  - a slow frame plays slower instead of piling up steps: at most
 *    `maxSteps` steps run per frame (a cheap phone that drops to 20 fps sees
 *    the scene at about 2/3 speed for that moment, never a frozen catch-up);
 *  - a hidden tab draws no frames, so it runs no physics either.
 *
 * `usePhysicsTime()` reads the seconds stepped so far, without re-rendering.
 * Use it, not the R3F clock, for anything that must match what the physics
 * did (the judges, captions, the director).
 */
import { useFrame, useThree } from "@react-three/fiber";
import {
  Physics,
  type PhysicsProps,
  useAfterPhysicsStep,
  useRapier,
} from "@react-three/rapier";
import * as React from "react";

/** One physics step: 60 a second. */
export const STEP = 1 / 60;

export type PhysicsTime = {
  /** Seconds of physics stepped since the world was made. */
  seconds: number;
  /** Steps taken. */
  steps: number;
};

const TimeContext = React.createContext<React.RefObject<PhysicsTime> | null>(
  null,
);

/** The physics' own clock (a ref: read it in `useFrame`, never in render). */
export function usePhysicsTime(): React.RefObject<PhysicsTime> {
  const time = React.useContext(TimeContext);
  if (!time) throw new Error("usePhysicsTime: not inside <SteppedPhysics>");
  return time;
}

/**
 * The most steps a followed clock's jump may run in one frame (four
 * seconds). A longer jump (a finished scene set up again at its end) is
 * caught up over the next frames, so a cheap phone never freezes on one
 * frame of hundreds of steps. The steps are the same whole 1/60 s ones in
 * the same order, so the outcome is too; only the picture catches up later.
 */
export const MAX_CATCH_UP = 240;

function Stepper({
  speed,
  maxSteps,
  follow,
  time,
}: {
  speed: number | (() => number);
  maxSteps: number;
  follow?: () => number;
  time: React.RefObject<PhysicsTime>;
}) {
  const { step } = useRapier();
  const invalidate = useThree((s) => s.invalidate);
  useAfterPhysicsStep(() => {
    time.current.steps += 1;
    time.current.seconds = time.current.steps * STEP;
  });
  // Early in the frame (negative priority runs first), before anything that
  // reads the bodies' new places.
  useFrame((_, delta) => {
    if (follow) {
      // Whole steps, one at a time, until the physics has reached the
      // clock it follows (at most one step past it), or this frame's share
      // of a long jump is done (the rest next frame).
      const target = follow();
      let n = 0;
      while (time.current.seconds < target - 1e-9 && n < MAX_CATCH_UP) {
        step(STEP);
        n += 1;
      }
      // Still behind: ask for the next frame, even on a canvas that draws
      // only on demand (a held scene), so the catch-up finishes.
      if (time.current.seconds < target - 1e-9) invalidate();
      return;
    }
    const now = typeof speed === "function" ? speed() : speed;
    if (now <= 0) return;
    step(Math.min(delta * now, maxSteps * STEP));
  }, -100);
  return null;
}

export type SteppedPhysicsProps = Omit<
  PhysicsProps,
  "paused" | "timeStep" | "updateLoop"
> & {
  /**
   * 1 is life speed, 0.5 half speed, 0 holds the world still. A function is
   * read every frame, for a speed kept outside React (the board's drive,
   * which holds still while a sheet is over the table).
   */
  speed?: number | (() => number);
  /** The most steps one frame may run (default 4: 1/15 s). */
  maxSteps?: number;
  /**
   * Instead of `speed`: step until the physics' time reaches this clock's
   * (seconds), one whole step at a time. A scene whose own clock slows,
   * holds, jumps to a moment or rests on a loop's last frame
   * (`use-scene-clock.ts`) steps its physics with it: one clock. The clock
   * keeps a slow frame short, so the physics never piles up steps.
   */
  follow?: () => number;
};

export function SteppedPhysics({
  speed = 1,
  maxSteps = 4,
  follow,
  children,
  ...props
}: SteppedPhysicsProps) {
  const time = React.useRef<PhysicsTime>({ seconds: 0, steps: 0 });
  return (
    <Physics {...props} paused timeStep={STEP} interpolate={false}>
      <TimeContext value={time}>
        <Stepper
          speed={speed}
          maxSteps={maxSteps}
          follow={follow}
          time={time}
        />
        {children}
      </TimeContext>
    </Physics>
  );
}
