/**
 * A pedestrian crossing on a two-way road, in 3D
 * (`world3d/crossing-world.tsx`) (lesson 1.5), a custom
 * block: someone steps towards the crossing as you come up to it. The
 * handbook (p. 10): a pedestrian crossing is a safe and marked area where
 * the driver needs to slow down and stop, to enable pedestrians to cross.
 *
 * A question with `<Option outcome>`s, played out right or wrong: `stop`
 * (stops before the crossing, they cross, you go), `through` (keeps going,
 * they jump back) or `on` (stops late, on the stripes, and they walk round
 * the bonnet). `predict` makes it a guess.
 */
import "./scenes.css";

import type * as React from "react";

import { crossingPlan } from "~/lib/lesson/crossing-physics";

import { CrossingStage } from "../world3d/crossing-world";
import { SceneFlag } from "../world3d/scene-flag";
import { useLiveRun } from "../world3d/use-run";
import { SceneChoice, type ScenePlay } from "./scene-choice";

type Outcome = "stop" | "through" | "on";

export function CrossingScene({
  predict,
  why,
  children,
}: {
  id: string;
  predict?: boolean;
  why?: string;
  children?: React.ReactNode;
}) {
  return (
    <SceneChoice<Outcome>
      predict={predict}
      why={why}
      scene={(play) => <Scene play={play} />}
      live
    >
      {children}
    </SceneChoice>
  );
}

/** The lazy loader waits on nothing: the scene loads its own models. */
export const PICTURES: readonly string[] = [];

function Scene({ play }: { play: ScenePlay<Outcome> }) {
  // Played live by the physics (`crossing-physics.ts`): the car brakes as
  // a car can, the child is someone it can hit, and the flag says what
  // happened when it does.
  const run = useLiveRun(play.outcome ?? "waiting", () =>
    play.outcome ? crossingPlan(play.outcome) : null,
  );
  return (
    <CrossingStage
      label="A two-way road with a pedestrian crossing. Your car is coming up to it, and a child stands at the kerb about to cross."
      run={run}
      playKey={`${play.outcome}-${play.run}`}
      finished={play.finished || !play.outcome}
      flagSlot={(flag) => <SceneFlag delay={flag.delay}>{flag.text}</SceneFlag>}
    />
  );
}
