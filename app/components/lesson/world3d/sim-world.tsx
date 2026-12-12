/**
 * A scene's traffic, live on `@react-three/rapier` (owner, 2026-12-04: no
 * more runs baked at build time). Every actor of a run (`LiveRun`) is a
 * `<RigidBody>` with a cuboid collider made from its plan (`bodyPlan`):
 * vehicles are dynamic, on Rapier's ray-cast wheels
 * (`DynamicRayCastVehicleController`, made from `useRapier().world`);
 * someone on foot is `kinematicPosition`; a crate is a loose box. The
 * drivers' brains (`app/lib/lesson/sim/brains.ts`, pure, tested headless)
 * steer and brake them in `useBeforePhysicsStep`; `useAfterPhysicsStep`
 * writes the run down; `onCollisionEnter` (a typed `BodyTag` on each body)
 * is a crash.
 *
 * The physics follows the scene's clock (`<SteppedPhysics follow>`): half
 * speed, a held opening, a jump to a moment, a hidden tab, all from the one
 * clock. The bodies themselves draw nothing: the picture is drawn from the
 * run as written (`run.tracks`, `run.poses`), sampled at the clock's
 * moment, so a scene can stand at any moment it has played, the camera
 * can look at where someone is, and the judges see what was drawn.
 */
import {
  type CollisionEnterPayload,
  CuboidCollider,
  type RapierRigidBody,
  RigidBody,
  useAfterPhysicsStep,
  useBeforePhysicsStep,
  useRapier,
} from "@react-three/rapier";
import * as React from "react";

import {
  addDriver,
  bodyPlan,
  type Driver,
  newTraffic,
  removeDriver,
} from "~/lib/lesson/sim/brains";
import type { LiveRun } from "~/lib/lesson/sim/live-run";
import { afterStep, beforeStep, collided } from "~/lib/lesson/sim/run-step";
import { SteppedPhysics, usePhysicsTime } from "~/lib/three/stepped-physics";

/** What a body in a scene's physics is, on its `userData`. */
export type BodyTag = { kind: "actor"; id: string } | { kind: "road" };

export function isBodyTag(value: unknown): value is BodyTag {
  if (typeof value !== "object" || value === null || !("kind" in value)) {
    return false;
  }
  return value.kind === "road" || (value.kind === "actor" && "id" in value);
}

const ROAD: BodyTag = { kind: "road" };
/** Turned about no axis (Rapier's own rotation for a mass's frame). */
const LEVEL = { x: 0, y: 0, z: 0, w: 1 };

/**
 * A run, played live and stepped to `clock`. `offset` is where the run's
 * own zero is on the clock (a move that starts when Go was pressed).
 * Keyed by its caller per take: a new take is a new world.
 */
export function LiveSim({
  run,
  clock,
  offset = 0,
}: {
  run: LiveRun;
  clock: { now: () => number };
  offset?: number;
}) {
  // Nothing steps until every body has its collider and its driver (the
  // bodies' colliders come in React's passive effects, after the first
  // frame may already have been drawn).
  const ready = React.useRef(false);
  const follow = React.useCallback(
    () =>
      ready.current
        ? Math.min(run.seconds, Math.max(0, clock.now() - offset))
        : 0,
    [run, clock, offset],
  );
  return (
    <SteppedPhysics follow={follow} colliders={false}>
      <SimWorld run={run} ready={ready} />
    </SteppedPhysics>
  );
}

function SimWorld({
  run,
  ready,
}: {
  run: LiveRun;
  /** Set once every actor is in the world and driven. */
  ready: React.RefObject<boolean>;
}) {
  const { rapier, world } = useRapier();
  const time = usePhysicsTime();
  const size = run.input.size ?? 1;
  const plans = React.useMemo(
    () => run.input.actors.map((a) => bodyPlan(a, run.metre, size)),
    [run, size],
  );
  // One tag object per body for good: react-three-rapier takes a changed
  // prop (a new `userData` object counts) as new options, and puts the body
  // back where its mesh was last drawn and its starting velocity on again.
  const tags = React.useMemo(
    () =>
      plans.map((plan) => ({ kind: "actor", id: plan.id }) satisfies BodyTag),
    [plans],
  );
  const traffic = React.useMemo(
    () => newTraffic(rapier, world, run.metre),
    [rapier, world, run],
  );
  const bodies = React.useRef<(RapierRigidBody | null)[]>([]);
  // A new world is a new take: the run starts afresh, before any frame.
  // Once per world: a scene hidden a moment by its loader (something else
  // in it still loading) runs its layout effects again when it shows, and
  // the run must not start over then.
  const started = React.useRef<LiveRun | null>(null);
  React.useLayoutEffect(() => {
    if (started.current === run) return;
    started.current = run;
    run.reset();
  }, [run]);
  // Every body is made (children first): their drivers, in the cast's order.
  React.useEffect(() => {
    const drivers: Driver[] = [];
    run.input.actors.forEach((actor, i) => {
      const body = bodies.current[i];
      const plan = plans[i];
      if (body && plan)
        drivers.push(addDriver(traffic, actor, plan, body, size));
    });
    ready.current = true;
    return () => {
      ready.current = false;
      for (const d of drivers) removeDriver(traffic, d);
    };
  }, [run, plans, traffic, size, ready]);
  useBeforePhysicsStep(() => {
    beforeStep(traffic, time.current.seconds);
  });
  useAfterPhysicsStep(() => {
    afterStep(traffic, run, time.current.seconds);
  });
  const order = React.useMemo(
    () => new Map(run.ids.map((id, i) => [id, i])),
    [run],
  );
  const hit = React.useCallback(
    ({ target, other }: CollisionEnterPayload) => {
      const self = target.rigidBody;
      const them = other.rigidBody;
      if (!self || !them) return;
      const a = self.userData;
      const b = them.userData;
      if (!isBodyTag(a) || !isBodyTag(b)) return;
      if (a.kind !== "actor" || b.kind !== "actor") return;
      // Both bodies hear of it: the one first in the cast tells it.
      if ((order.get(a.id) ?? 0) > (order.get(b.id) ?? 0)) return;
      collided(traffic, run, self, them, time.current.seconds);
    },
    [order, traffic, run, time],
  );
  return (
    <>
      <RigidBody type="fixed" colliders={false} userData={ROAD}>
        <CuboidCollider
          args={[5000, 0.5, 5000]}
          position={[0, -0.5, 0]}
          friction={0.8}
        />
      </RigidBody>
      {plans.map((plan, i) => (
        <RigidBody
          key={plan.id}
          ref={(body) => {
            bodies.current[i] = body;
          }}
          type={plan.type}
          position={plan.position}
          rotation={[0, plan.yaw, 0]}
          linearVelocity={plan.velocity}
          linearDamping={plan.linearDamping}
          angularDamping={plan.angularDamping}
          enabledRotations={[false, true, false]}
          colliders={false}
          userData={tags[i]}
          onCollisionEnter={hit}
        >
          <CuboidCollider
            args={plan.half}
            massProperties={{
              mass: plan.mass,
              centerOfMass: plan.centreOfMass,
              principalAngularInertia: plan.inertia,
              angularInertiaLocalFrame: LEVEL,
            }}
            friction={plan.friction}
            restitution={plan.restitution}
            collisionGroups={plan.groups}
          />
        </RigidBody>
      ))}
    </>
  );
}
