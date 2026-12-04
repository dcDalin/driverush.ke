/**
 * A scene's traffic run with no scene: raw Rapier bodies made from the same
 * plans (`bodyPlan`) a scene's `<RigidBody>`s are, driven by the same
 * brains, stepped at the same 1/60 s, written into the same `LiveRun`. The
 * tests use it (on `test/support/rapier-world.ts`), and so does the
 * authoring script (`npm run scenes:explain`). A learner's phone never runs
 * this: its scenes drive the bodies live (`world3d/sim-world.tsx`).
 */
import {
  addDriver,
  type Body,
  bodyPlan,
  newTraffic,
  type Rapier,
  STEP,
  type World,
} from "./brains";
import { LiveRun, type RunPlan } from "./live-run";
import { afterStep, beforeStep, collided } from "./run-step";

/** Runs a plan to its end (or `until` seconds) on `world`, and returns it. */
export function runHeadless(
  rapier: Rapier,
  world: World,
  plan: RunPlan | LiveRun,
  until?: number,
): LiveRun {
  const run = plan instanceof LiveRun ? plan : new LiveRun(plan);
  const { input } = run;
  const traffic = newTraffic(rapier, world, run.metre);
  world.timestep = STEP;
  world.createCollider(
    rapier.ColliderDesc.cuboid(5000, 0.5, 5000)
      .setTranslation(0, -0.5, 0)
      .setFriction(0.8),
  );
  for (const actor of input.actors) {
    const p = bodyPlan(actor, run.metre, input.size ?? 1);
    const desc = (
      p.type === "kinematicPosition"
        ? rapier.RigidBodyDesc.kinematicPositionBased()
        : rapier.RigidBodyDesc.dynamic()
    )
      .setTranslation(...p.position)
      .setRotation({
        x: 0,
        y: Math.sin(p.yaw / 2),
        z: 0,
        w: Math.cos(p.yaw / 2),
      })
      .setLinvel(...p.velocity)
      .setLinearDamping(p.linearDamping)
      .setAngularDamping(p.angularDamping)
      .enabledRotations(false, true, false);
    const body = world.createRigidBody(desc);
    world.createCollider(
      rapier.ColliderDesc.cuboid(...p.half)
        .setMassProperties(p.mass, p.centreOfMass, p.inertia, {
          x: 0,
          y: 0,
          z: 0,
          w: 1,
        })
        .setFriction(p.friction)
        .setRestitution(p.restitution)
        .setCollisionGroups(p.groups)
        .setActiveEvents(rapier.ActiveEvents.COLLISION_EVENTS),
      body,
    );
    addDriver(traffic, actor, p, body, input.size ?? 1);
  }
  const events = new rapier.EventQueue(true);
  const end = Math.min(until ?? run.seconds, run.seconds);
  const steps = Math.ceil(end / STEP - 1e-9);
  const bodyOf = (handle: number): Body | null =>
    world.getCollider(handle)?.parent() ?? null;
  for (let i = 0; i < steps; i += 1) {
    beforeStep(traffic, i * STEP);
    world.step(events);
    const t = (i + 1) * STEP;
    afterStep(traffic, run, t);
    events.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const a = bodyOf(h1);
      const b = bodyOf(h2);
      if (a && b) collided(traffic, run, a, b, t);
    });
  }
  events.free();
  return run;
}
