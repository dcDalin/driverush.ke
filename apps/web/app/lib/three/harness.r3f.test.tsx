/**
 * The test kit itself: a scene mounts in Node, frames run, and Rapier steps
 * inside `<Physics>` exactly once per frame when we step it ourselves.
 */
import { useFrame } from "@react-three/fiber";
import { type RapierRigidBody, RigidBody } from "@react-three/rapier";
import * as React from "react";
import type * as THREE from "three";
import { describe, expect, it } from "vitest";

import { renderScene, settle, step } from "../../../test/support/r3f";
import {
  MAX_CATCH_UP,
  type PhysicsTime,
  STEP,
  SteppedPhysics,
  usePhysicsTime,
} from "./stepped-physics";

function Spinner() {
  const ref = React.useRef<THREE.Mesh>(null!);
  useFrame((_, dt) => {
    ref.current.rotation.y += dt;
  });
  return (
    <mesh ref={ref} name="spinner">
      <boxGeometry />
      <meshBasicMaterial />
    </mesh>
  );
}

function Drop({ onBody }: { onBody: (body: RapierRigidBody) => void }) {
  const ref = React.useRef<RapierRigidBody>(null!);
  React.useEffect(() => onBody(ref.current), [onBody]);
  return (
    <RigidBody ref={ref} position={[0, 10, 0]} colliders="cuboid">
      <mesh>
        <boxGeometry />
        <meshBasicMaterial />
      </mesh>
    </RigidBody>
  );
}

describe("the R3F test kit", () => {
  it("runs useFrame with the given delta", async () => {
    const r = await renderScene(<Spinner />);
    const mesh = r.scene.findByProps({ name: "spinner" });
    await step(r, 2, 0.5);
    expect((mesh.instance as THREE.Mesh).rotation.y).toBeCloseTo(1);
  });

  it("steps Rapier at 1/60 s per frame inside <SteppedPhysics>", async () => {
    let body: RapierRigidBody | null = null;
    const r = await renderScene(
      <SteppedPhysics>
        <Drop onBody={(b) => (body = b)} />
      </SteppedPhysics>,
    );
    // Rapier loads its WebAssembly before the world mounts.
    await settle(() => body !== null);
    const start = body!.translation().y;
    await step(r, 60);
    const fallen = start - body!.translation().y;
    // One second of free fall: about 4.9 m.
    expect(fallen).toBeGreaterThan(4);
    expect(fallen).toBeLessThan(5.5);
  });
});

function ReadTime({ onTime }: { onTime: (t: PhysicsTime) => void }) {
  const time = usePhysicsTime();
  React.useEffect(() => onTime(time.current), [time, onTime]);
  return null;
}

describe("a followed clock's jump", () => {
  it("is caught up over several frames, never all in one", async () => {
    let body: RapierRigidBody | null = null;
    let time: PhysicsTime | null = null;
    // Ten seconds on at once: a finished scene set up again at its end.
    const target = 10;
    const r = await renderScene(
      <SteppedPhysics follow={() => target}>
        <ReadTime onTime={(t) => (time = t)} />
        <Drop onBody={(b) => (body = b)} />
      </SteppedPhysics>,
    );
    await settle(() => body !== null && time !== null);
    const before = time!.steps;
    await step(r, 1);
    expect(time!.steps - before).toBeLessThanOrEqual(MAX_CATCH_UP);
    await step(r, Math.ceil(target / STEP / MAX_CATCH_UP) + 1);
    expect(time!.seconds).toBeGreaterThanOrEqual(target - 1e-9);
    expect(time!.seconds).toBeLessThanOrEqual(target + STEP + 1e-9);
  });
});

describe("the headless Rapier world", () => {
  it("drops a body under gravity in Node", async () => {
    const { rapierWorld, stepWorld } =
      await import("../../../test/support/rapier-world");
    const { rapier, world } = await rapierWorld();
    const body = world.createRigidBody(
      rapier.RigidBodyDesc.dynamic().setTranslation(0, 10, 0),
    );
    world.createCollider(rapier.ColliderDesc.cuboid(0.5, 0.5, 0.5), body);
    stepWorld(world, 60);
    expect(10 - body.translation().y).toBeGreaterThan(4);
  });
});
