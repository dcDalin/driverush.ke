/**
 * A development check on every 3D scene: no two vehicles are ever drawn
 * inside each other, and nothing jumps (a loop that starts again with a
 * cut). Each moving vehicle (`Vehicle`, `Boda`) puts its body here; once a
 * frame the scene's canvas (`OverlapWatch` in `world-canvas.tsx`) measures
 * every pair's footprints on the road as drawn, so traffic drawn outside
 * the physics (a looped strip, a move on its own clock) is caught too.
 *
 * What it finds goes to the console and to `window.__sceneFaults`, which
 * the scenes' sweep (`npm run scenes:collide`) reads. Off in a build.
 */
import * as THREE from "three";

import { type ActorKind, KIND } from "~/lib/lesson/sim/drive";

export type SceneFault =
  | {
      type: "overlap";
      scene: string;
      a: string;
      b: string;
      /** How far the footprints are into each other (m). */
      depth: number;
      t: number;
    }
  | {
      type: "jump";
      scene: string;
      a: string;
      metres: number;
      t: number;
      /** Where it was and where it is (m on the road). */
      from: [number, number];
      to: [number, number];
    };

type Body = {
  object: THREE.Object3D;
  name: string;
  /** Half its length and breadth on the road (m). */
  hl: number;
  hw: number;
  /** Something that never moves (a pole, a sign, a building, a tree). */
  still: boolean;
  /** A vehicle: only pairs with a vehicle in them are checked. */
  vehicle: boolean;
  was: { x: number; z: number } | null;
};

/** On in development only: a build never carries the check. */
export const WATCHING = import.meta.env.DEV && typeof window !== "undefined";

const bodies = new Set<Body>();

/** Puts a drawn vehicle under watch; returns how to take it off. */
export function watchBody(
  object: THREE.Object3D,
  kind: ActorKind,
  name: string,
): () => void {
  const { length, breadth } = KIND[kind];
  return add({
    object,
    name,
    hl: length / 2,
    hw: breadth / 2,
    still: false,
    vehicle: kind !== "walker" && kind !== "crate",
    was: null,
  });
}

/** What a fixed thing's marker carries (`userData.still`): its half sizes (m). */
export type StillMark = { name: string; hl: number; hw: number };

/**
 * Marks something that stands still (a post, a trunk, a building) for the
 * check: `r` is a post's half width, or `hl` by `hw` a footprint along the
 * object's own x and z. The marker is the object itself or an empty one
 * placed where the thing stands (`<Still>` in `still.tsx`).
 */
export function markStill(
  object: THREE.Object3D,
  name: string,
  size: { r: number } | { hl: number; hw: number },
) {
  if (!WATCHING) return;
  const mark: StillMark =
    "r" in size
      ? { name, hl: size.r, hw: size.r }
      : { name, hl: size.hl, hw: size.hw };
  object.userData.still = mark;
}

/**
 * Marks a whole built thing (a building) by its footprint: a marker at the
 * middle of its box, as long and wide as the box, in its own frame. Call
 * it before the thing is placed (its box is then its own).
 */
export function markBox(object: THREE.Object3D, name: string) {
  if (!WATCHING) return;
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  const marker = new THREE.Object3D();
  marker.position.set(middle.x, 0, middle.z);
  markStill(marker, name, { hl: size.z / 2, hw: size.x / 2 });
  object.add(marker);
}

/** Each canvas's fixed things, found again every so often. */
const stillsOf = new WeakMap<THREE.Scene, { bodies: Body[]; frames: number }>();

function stillsIn(scene: THREE.Scene): Body[] {
  const known = stillsOf.get(scene);
  if (known && known.frames < 30) {
    known.frames += 1;
    return known.bodies;
  }
  const found: Body[] = [];
  scene.traverse((object) => {
    const mark = object.userData.still as StillMark | undefined;
    if (!mark) return;
    found.push({
      object,
      name: mark.name,
      hl: mark.hl,
      hw: mark.hw,
      still: true,
      vehicle: false,
      was: null,
    });
  });
  stillsOf.set(scene, { bodies: found, frames: 0 });
  return found;
}

function add(body: Body): () => void {
  bodies.add(body);
  return () => {
    bodies.delete(body);
  };
}

/** A footprint on the road: middle, heading (radians) and half sizes (m). */
type Footprint = { x: number; z: number; yaw: number; hl: number; hw: number };

const scratch = new THREE.Vector3();
const turn = new THREE.Quaternion();
const euler = new THREE.Euler();

function footprintOf(body: Body): Footprint {
  const { object } = body;
  object.getWorldPosition(scratch);
  object.getWorldQuaternion(turn);
  euler.setFromQuaternion(turn, "YXZ");
  return {
    x: scratch.x,
    z: scratch.z,
    yaw: euler.y,
    hl: body.hl,
    hw: body.hw,
  };
}

/**
 * How far two footprints are into each other along the axis that parts
 * them most (the separating axis test): 0 or less, they do not touch.
 */
export function overlapDepth(a: Footprint, b: Footprint): number {
  const axes = [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2];
  let least = Infinity;
  for (const angle of axes) {
    // A vehicle's length runs along its local z (yaw 0 faces +z or -z).
    const ax = Math.sin(angle);
    const az = Math.cos(angle);
    const reach = (f: Footprint) =>
      Math.abs(Math.sin(f.yaw) * ax + Math.cos(f.yaw) * az) * f.hl +
      Math.abs(Math.cos(f.yaw) * ax - Math.sin(f.yaw) * az) * f.hw;
    const apart = Math.abs((b.x - a.x) * ax + (b.z - a.z) * az);
    least = Math.min(least, reach(a) + reach(b) - apart);
    if (least <= 0) return least;
  }
  return least;
}

/** Overlaps shallower than this are a scrape at a crash, not a pass-through. */
const TOUCH = 0.15;
/** Farther than this in one frame is a jump, not driving (m). */
const JUMP = 8;

/**
 * How much faster than life the scenes play (the sweep sets
 * `window.__sceneSpeed`, to get through them all sooner).
 */
export function sceneSpeed(): number {
  if (!WATCHING) return 1;
  const speed = (window as { __sceneSpeed?: number }).__sceneSpeed;
  return typeof speed === "number" && speed > 0 ? speed : 1;
}

const reported = new Set<string>();
const point = new THREE.Vector3();

/** Whether a spot on the road is in the picture. */
function inView(camera: THREE.Camera, x: number, z: number): boolean {
  point.set(x, 0.5, z).project(camera);
  return point.z < 1 && Math.abs(point.x) < 1.05 && Math.abs(point.y) < 1.05;
}

function report(fault: SceneFault) {
  const key =
    fault.type === "overlap"
      ? `${fault.scene}|${fault.a}|${fault.b}`
      : `${fault.scene}|${fault.a}|jump`;
  const list = ((window as { __sceneFaults?: SceneFault[] }).__sceneFaults ??=
    []);
  list.push(fault);
  if (reported.has(key)) return;
  reported.add(key);
  console.warn(
    fault.type === "overlap"
      ? `[scene] ${fault.scene}: ${fault.a} and ${fault.b} drawn ${fault.depth.toFixed(2)} m into each other at ${fault.t.toFixed(2)} s`
      : `[scene] ${fault.scene}: ${fault.a} jumped ${fault.metres.toFixed(1)} m at ${fault.t.toFixed(2)} s`,
  );
}

/**
 * One frame's check of the bodies drawn in `scene` (one canvas). `t` is
 * the wall clock in seconds, for the report.
 */
export function checkScene(
  scene: THREE.Scene,
  camera: THREE.Camera,
  label: string,
  t: number,
  /** The picture is dipped (a loop's seam): a jump now is not seen. */
  dipped = false,
) {
  if (scene.userData.wrapped) dipped = true;
  const here: { body: Body; f: Footprint }[] = [];
  for (const body of [...bodies, ...stillsIn(scene)]) {
    let root: THREE.Object3D = body.object;
    let shown = true;
    while (root.parent) {
      if (!root.visible) shown = false;
      root = root.parent;
    }
    if (root !== scene) continue;
    if (!shown || !body.object.visible) {
      body.was = null;
      continue;
    }
    const f = footprintOf(body);
    if (body.was && !body.still) {
      const moved = Math.hypot(f.x - body.was.x, f.z - body.was.z);
      // A jump out of sight (a loop starting again off the picture) is fine.
      if (
        !dipped &&
        moved > JUMP * sceneSpeed() &&
        (inView(camera, body.was.x, body.was.z) || inView(camera, f.x, f.z))
      ) {
        report({
          type: "jump",
          scene: label,
          a: body.name,
          metres: moved,
          t,
          from: [body.was.x, body.was.z],
          to: [f.x, f.z],
        });
      }
    }
    body.was = { x: f.x, z: f.z };
    here.push({ body, f });
  }
  for (let i = 0; i < here.length; i += 1) {
    for (let j = i + 1; j < here.length; j += 1) {
      if (!here[i]!.body.vehicle && !here[j]!.body.vehicle) continue;
      const depth = overlapDepth(here[i]!.f, here[j]!.f);
      if (depth > TOUCH) {
        report({
          type: "overlap",
          scene: label,
          a: here[i]!.body.name,
          b: here[j]!.body.name,
          depth,
          t,
        });
      }
    }
  }
}
