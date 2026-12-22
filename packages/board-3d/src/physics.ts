/**
 * The table top as a physics world, by Rapier. The learner's car is a real
 * body with weight and momentum: the engine pushes it along its heading, the
 * tyres stop it sliding sideways, and how sharply it turns depends on its
 * speed. Kerbs, the central reserves, the island and the ends of the roads are
 * solid, so the car bumps into them instead of driving over them. Other cars
 * can be shoved; a car turned upside down to close a way cannot.
 *
 * The table is flat: every body slides on it, turning about the upright axis
 * only, its height and tilt locked (no gravity, no floor to pay for).
 *
 * Two places run it, with the same functions:
 *  - the main site's scene (`apps/web/app/components/board/table/board-physics.tsx`): `<RigidBody>`s
 *    inside `<SteppedPhysics>`, `boardCarStep` before each step and
 *    `readStep` after it, through `@react-three/rapier`'s step hooks;
 *  - Node, for the tests (`createPhysics` / `physicsStep`): the same bodies
 *    built by hand in a world of their own, stepped here.
 * Both are made from this file's data (`fixedPieces`, `otherBodies`,
 * `CAR_COLLIDER`), so a body behaves the same in a test as on a phone.
 *
 * What the car touched is read from the world's contact pairs right after
 * each step (`readStep`), not from the collision events `@react-three/rapier`
 * hands out after the frame: the referee needs it in the step it happened,
 * as Matter.js gave it before.
 */
import type {
  RapierCollider,
  RapierContext,
  RapierRigidBody,
} from "@react-three/rapier";
import {
  CAR,
  type CarInput,
  type CarState,
  lockAt,
  speedCeiling,
} from "@workspace/board-core/car";
import {
  type BoardCarId,
  type CarSize,
  modelBeside,
  sizeOf,
} from "@workspace/board-core/cars";
import type { BoardChallenge } from "@workspace/board-core/challenges";
import type { Contact } from "@workspace/board-core/contact";
import {
  BOUNDS,
  carCorners,
  frameShift,
  kerbSegments,
  onTarmac,
  reserves,
} from "@workspace/board-core/full-board";
import { ISLAND_R } from "@workspace/board-core/geometry";

/** The Rapier `@react-three/rapier` runs (its module, and its world). */
export type Rapier = RapierContext["rapier"];
export type World = RapierContext["world"];

const DT = 1 / 60;
/** The share of sideways speed the tyres kill each step. No drifting. */
const GRIP = 0.9;
/**
 * How long the cars slide after a hit before the attempt is called. Long
 * enough to see the bump, short enough that the card does not feel late.
 */
const CRASH_TIME = 0.35;
/** Slower than this with the throttle on means the car is blocked. */
const STALL_SPEED = 0.3;
const STALL_TIME = 0.35;
/** How fast a blocked car turns, as if it were rolling at this speed. */
const PIVOT_SPEED = 1.2;
/** Blocked against the scenery, the car backs off this long and tries again. */
const BACKOFF_TIME = 0.4;
const BACKOFF_SPEED = 0.9;
/** Kerbs are drawn thin but stop the car like a wall this thick. */
const KERB_DEPTH = 2;
/** A car's corner this close to the frame is up against it. */
const FRAME_NEAR = 0.02;
/** Two shapes this close count as touching (Rapier keeps a small gap). */
const TOUCH = 0.03;
/**
 * How fast a shoved car comes to rest, and the learner's car once a crash
 * plays out by itself: Rapier's damping, per second, matched to the share
 * of speed Matter.js took off each step before (0.09 and 0.07).
 */
const SHOVED_DAMPING = 5.9;
const CRASH_DAMPING = 4.5;

/** Every body's middle, and how tall the cars and the scenery stand. */
export const BODY_Y = 0.5;
export const CAR_HALF_HEIGHT = 0.5;
export const FIXED_HALF_HEIGHT = 1;
/** A car's corners are rounded this much, so it slides off what it grazes. */
export const CHAMFER = 0.35;

/**
 * Every car's collider: the learner's car slides along a kerb rather than
 * sticking to it, and a bump has a little bounce. Friction takes the lower
 * of the two touching shapes', the bounce the higher, as Matter.js did.
 */
export const CAR_COLLIDER = {
  friction: 0.1,
  restitution: 0.15,
  density: 1,
  frictionRule: "Min",
  restitutionRule: "Max",
} as const;
export const FIXED_COLLIDER = { friction: 0.1, restitution: 0 } as const;

/** What a body is, carried in its `userData`. */
export type BodyTag =
  | { kind: "player" }
  | { kind: "car"; index: number }
  /** A car the instructor has turned upside down to close a way. */
  | { kind: "block"; index: number }
  | { kind: "kerb" }
  | { kind: "reserve" }
  | { kind: "island" }
  | { kind: "end" };

const KINDS = new Set<BodyTag["kind"]>([
  "player",
  "car",
  "block",
  "kerb",
  "reserve",
  "island",
  "end",
]);

export function isBodyTag(value: unknown): value is BodyTag {
  if (typeof value !== "object" || value === null || !("kind" in value)) {
    return false;
  }
  const { kind } = value;
  return typeof kind === "string" && KINDS.has(kind as BodyTag["kind"]);
}

/** What the learner's car has just touched. */
export type { Contact } from "@workspace/board-core/contact";
// The referees' contacts are exactly the bodies other than the player's.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
const contactsMatch: Same<Exclude<BodyTag["kind"], "player">, Contact> = true;
void contactsMatch;

export type OtherPose = { x: number; z: number; heading: number };

/**
 * The board's compass heading (0 = away from the south seat, clockwise) as a
 * turn about the upright axis, and back.
 */
export const yawOf = (heading: number) => -heading;
export const quatOf = (heading: number) => ({
  x: 0,
  y: Math.sin(yawOf(heading) / 2),
  z: 0,
  w: Math.cos(yawOf(heading) / 2),
});
export function headingOfBody(body: RapierRigidBody): number {
  const q = body.rotation();
  return -2 * Math.atan2(q.y, q.w);
}
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A round box's half extents and corner radius, for `RoundCuboidCollider`. */
export function carShape(size: CarSize): [number, number, number, number] {
  return [
    size.width / 2 - CHAMFER,
    CAR_HALF_HEIGHT - CHAMFER,
    size.length / 2 - CHAMFER,
    CHAMFER,
  ];
}

// ---- the scenery, as data ----------------------------------------------------

export type FixedPiece =
  | {
      kind: "kerb" | "reserve" | "end";
      shape: "cuboid";
      x: number;
      z: number;
      /** Turn about the upright axis, radians. */
      yaw: number;
      hx: number;
      hz: number;
    }
  | { kind: "island"; shape: "cylinder"; x: number; z: number; radius: number };

/** A fixed box, given by two opposite corners in metres. */
function box(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  kind: "reserve" | "end",
): FixedPiece {
  return {
    kind,
    shape: "cuboid",
    x: (x0 + x1) / 2,
    z: (z0 + z1) / 2,
    yaw: 0,
    hx: Math.abs(x1 - x0) / 2,
    hz: Math.abs(z1 - z0) / 2,
  };
}

let scenery: FixedPiece[] | null = null;

/**
 * Everything on the table that doesn't move: the island, a wall behind every
 * kerb on the board, the pieces of central reserve, and the frame, which is
 * where a road ends. Worked out once.
 */
export function fixedPieces(): readonly FixedPiece[] {
  if (scenery) return scenery;
  const out: FixedPiece[] = [
    { kind: "island", shape: "cylinder", x: 0, z: 0, radius: ISLAND_R },
  ];
  for (const kerb of kerbSegments()) {
    const dx = kerb.bx - kerb.ax;
    const dz = kerb.bz - kerb.az;
    const length = Math.hypot(dx, dz);
    if (length < 0.01) continue;
    const mx = (kerb.ax + kerb.bx) / 2;
    const mz = (kerb.az + kerb.bz) / 2;
    // The wall stands on the field side of the kerb line, never on the road.
    let nx = -dz / length;
    let nz = dx / length;
    if (onTarmac(mx + nx * 0.5, mz + nz * 0.5)) {
      nx = -nx;
      nz = -nz;
    }
    out.push({
      kind: "kerb",
      shape: "cuboid",
      x: mx + (nx * KERB_DEPTH) / 2,
      z: mz + (nz * KERB_DEPTH) / 2,
      // Its length runs along the kerb line.
      yaw: -Math.atan2(dz, dx),
      hx: (length + 0.2) / 2,
      hz: KERB_DEPTH / 2,
    });
  }
  for (const r of reserves()) out.push(box(r.x0, r.z0, r.x1, r.z1, "reserve"));
  const { x0, x1, z0, z1 } = BOUNDS;
  const frame = 4;
  out.push(
    box(x0 - frame, z0 - frame, x1 + frame, z0, "end"),
    box(x0 - frame, z1, x1 + frame, z1 + frame, "end"),
    box(x0 - frame, z0, x0, z1, "end"),
    box(x1, z0, x1 + frame, z1, "end"),
  );
  scenery = out;
  return out;
}

/** A car standing on the table at the start of a task. */
export type CarBody = {
  tag: Extract<BodyTag, { kind: "car" | "block" }>;
  x: number;
  z: number;
  heading: number;
  size: CarSize;
  /** An upside-down car stays where the instructor put it. */
  fixed: boolean;
};

/** The task's other cars as bodies: each takes up its own model's room. */
export function otherBodies(
  challenge: BoardChallenge,
  driven: BoardCarId,
): CarBody[] {
  return challenge.otherCars.map((other, i) => ({
    tag: other.flipped
      ? { kind: "block", index: i }
      : { kind: "car", index: i },
    x: other.x,
    z: other.z,
    heading: other.heading,
    size: sizeOf(modelBeside(driven, other.car, i)),
    fixed: Boolean(other.flipped),
  }));
}

/** How a shoved car slows down, for its `<RigidBody>`. */
export const OTHER_DAMPING = SHOVED_DAMPING;

// ---- the world ---------------------------------------------------------------

export type Physics = {
  world: World;
  player: RapierRigidBody;
  others: RapierRigidBody[];
  /** Made here, in a world of its own: stepped and freed here too. */
  own: boolean;
  /** The driven vehicle's wheelbase: a long one turns in a wider circle. */
  wheelbase: number;
  /** Its length and width, square-cornered, as it is drawn. */
  length: number;
  width: number;
  /** Where the other cars are now. Read by the scene. */
  poses: OtherPose[];
  /** New contacts made during the latest step. */
  contacts: Contact[];
  /**
   * Which standing bodies (their tags' `index`) the car newly touched in
   * the latest step: a class's board says which piece was hit by it.
   */
  hits: number[];
  crashed: boolean;
  /**
   * Touching another car ends the drive in a crash. Off when the rules'
   * "Other cars" are switched off (`rules.ts`): the cars still bump.
   */
  crashes: boolean;
  /** The crash was into an upside-down car closing a way. */
  hitBlock: boolean;
  crashTime: number;
  /** How hard the latest hit was, 0 to 1, for the shake and the sound. */
  impact: number;
  steer: number;
  /** How long the car has been pushing against something without moving. */
  stalled: number;
  /** The car is resting against the scenery this step. */
  touching: boolean;
  /** Time left backing off a kerb it was wedged on. */
  backoff: number;
  /**
   * Which way out of each wall the car is against, as unit vectors pointing
   * from the wall towards the car. The engine never pushes it further in.
   */
  walls: { x: number; z: number }[];
  /** The car is up against the frame, by its drawn corners. */
  atFrame: boolean;
  /** The car's heading, counted on past a full turn as Matter.js did. */
  heading: number;
  /** The other cars' headings, the same way. */
  otherHeadings: number[];
  /** What the car was touching after the last step (collider handles). */
  touched: Set<number>;
  /** How fast it was going into the step, for how hard a hit was. */
  speed: number;
};

/** A fresh drive's state round bodies already in a world. */
function physicsOf(
  world: World,
  player: RapierRigidBody,
  others: RapierRigidBody[],
  size: CarSize,
  own: boolean,
): Physics {
  return {
    world,
    player,
    others,
    own,
    wheelbase: size.wheelbase,
    length: size.length,
    width: size.width,
    poses: others.map(() => ({ x: 0, z: 0, heading: 0 })),
    contacts: [],
    hits: [],
    crashed: false,
    crashes: true,
    hitBlock: false,
    crashTime: 0,
    impact: 0,
    steer: 0,
    stalled: 0,
    touching: false,
    backoff: 0,
    walls: [],
    atFrame: false,
    heading: 0,
    otherHeadings: others.map(() => 0),
    touched: new Set(),
    speed: 0,
  };
}

function placeBody(body: RapierRigidBody, x: number, z: number, h: number) {
  body.setTranslation({ x, y: BODY_Y, z }, true);
  body.setRotation(quatOf(h), true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
}

/**
 * Put every body where a fresh attempt has it: the learner's car on `car`,
 * the others where the task stands them, all at rest, and the drive's own
 * state cleared.
 */
export function resetPhysics(
  physics: Physics,
  car: CarState,
  starts: readonly OtherPose[],
): void {
  placeBody(physics.player, car.x, car.z, car.heading);
  physics.player.setLinearDamping(0);
  physics.player.setAngularDamping(0);
  physics.heading = car.heading;
  physics.others.forEach((body, i) => {
    const at = starts[i];
    if (!at) return;
    if (body.isDynamic()) placeBody(body, at.x, at.z, at.heading);
    physics.otherHeadings[i] = at.heading;
    const pose = physics.poses[i];
    if (pose) Object.assign(pose, at);
  });
  Object.assign(physics, {
    crashed: false,
    crashes: true,
    hitBlock: false,
    crashTime: 0,
    impact: 0,
    steer: 0,
    stalled: 0,
    touching: false,
    backoff: 0,
    atFrame: false,
    speed: 0,
  });
  physics.contacts.length = 0;
  physics.hits.length = 0;
  physics.walls.length = 0;
  physics.touched.clear();
}

/** The driven vehicle changed size: the scene has a new collider for it. */
export function resizePhysics(physics: Physics, size: CarSize): void {
  physics.wheelbase = size.wheelbase;
  physics.length = size.length;
  physics.width = size.width;
}

/**
 * The drive round bodies the scene made (`<RigidBody>`s, tagged with
 * `BodyTag`s), placed for a fresh attempt.
 */
export function attachPhysics(
  world: World,
  player: RapierRigidBody,
  others: RapierRigidBody[],
  car: CarState,
  starts: readonly OtherPose[],
  driven: BoardCarId,
): Physics {
  const physics = physicsOf(world, player, others, sizeOf(driven), false);
  resetPhysics(physics, car, starts);
  return physics;
}

let RAPIER: Rapier | null = null;

/**
 * Hands over Rapier for drives with no scene (the tests): `createPhysics`
 * builds its own world with it. The scene's world never needs this.
 */
export function setRapier(rapier: Rapier): void {
  RAPIER = rapier;
}

export function hasRapier(): boolean {
  return RAPIER !== null;
}

/**
 * Something standing on the table: a vehicle (a box its model's size) or a
 * small piece (round: a cone, a warning triangle, a person).
 */
export type Standing = {
  tag: BodyTag;
  x: number;
  z: number;
  heading: number;
  shape: { size: CarSize } | { radius: number };
  /** Stays where it was put: a car on its roof, a person, a locked piece. */
  fixed: boolean;
  /** How quickly it stops once shoved: a car's tyres, a cone's base. */
  damping: number;
  /** Weight for its size, a car's being 1: a cone flies, a lorry barely moves. */
  density?: number;
};

/** A standing body in a world, made by hand (a scene declares its own). */
export function addStanding(world: World, one: Standing): RapierRigidBody {
  const rapier = RAPIER;
  if (!rapier) throw new Error("addStanding: no Rapier (setRapier first)");
  const rules = rapier.CoefficientCombineRule;
  const body = world.createRigidBody(
    (one.fixed ? rapier.RigidBodyDesc.fixed() : rapier.RigidBodyDesc.dynamic())
      .setTranslation(one.x, BODY_Y, one.z)
      .setRotation(quatOf(one.heading))
      .enabledRotations(false, true, false)
      .enabledTranslations(true, false, true)
      .setLinearDamping(one.damping)
      .setAngularDamping(one.damping),
  );
  body.userData = one.tag;
  const desc =
    "size" in one.shape
      ? rapier.ColliderDesc.roundCuboid(...carShape(one.shape.size))
      : rapier.ColliderDesc.cylinder(CAR_HALF_HEIGHT, one.shape.radius);
  world.createCollider(
    desc
      .setDensity(CAR_COLLIDER.density * (one.density ?? 1))
      .setFriction(CAR_COLLIDER.friction)
      .setRestitution(CAR_COLLIDER.restitution)
      .setFrictionCombineRule(rules[CAR_COLLIDER.frictionRule])
      .setRestitutionCombineRule(rules[CAR_COLLIDER.restitutionRule]),
    body,
  );
  return body;
}

/**
 * The table in a world of its own, for a drive with no scene (a test, or a
 * live class's driver): the scenery, the driven car on `car`, and `others`
 * standing where they are given.
 */
export function createDrive(
  car: CarState,
  driven: BoardCarId,
  others: readonly Standing[],
): Physics {
  const rapier = RAPIER;
  if (!rapier) throw new Error("createDrive: no Rapier (setRapier first)");
  const world = new rapier.World({ x: 0, y: 0, z: 0 });
  world.timestep = DT;

  const kinds = new Map<string, RapierRigidBody>();
  const fixedOf = (kind: FixedPiece["kind"]) => {
    let body = kinds.get(kind);
    if (!body) {
      body = world.createRigidBody(rapier.RigidBodyDesc.fixed());
      body.userData = { kind } satisfies BodyTag;
      kinds.set(kind, body);
    }
    return body;
  };
  for (const piece of fixedPieces()) {
    const desc =
      piece.shape === "cuboid"
        ? rapier.ColliderDesc.cuboid(piece.hx, FIXED_HALF_HEIGHT, piece.hz)
            .setTranslation(piece.x, BODY_Y, piece.z)
            .setRotation(quatOfYaw(piece.yaw))
        : rapier.ColliderDesc.cylinder(
            FIXED_HALF_HEIGHT,
            piece.radius,
          ).setTranslation(piece.x, BODY_Y, piece.z);
    desc
      .setFriction(FIXED_COLLIDER.friction)
      .setRestitution(FIXED_COLLIDER.restitution);
    world.createCollider(desc, fixedOf(piece.kind));
  }

  const size = sizeOf(driven);
  const player = addStanding(world, {
    tag: { kind: "player" },
    x: car.x,
    z: car.z,
    heading: car.heading,
    shape: { size },
    fixed: false,
    damping: 0,
  });
  const bodies = others.map((one) => addStanding(world, one));
  const physics = physicsOf(world, player, bodies, size, true);
  resetPhysics(physics, car, others);
  return physics;
}

/**
 * The table in a world of its own, for a drive with no scene: the same
 * bodies the main site's `board-physics.tsx` declares, built by hand.
 */
export function createPhysics(
  challenge: BoardChallenge,
  car: CarState,
  /** The vehicle being driven. Left out, a car. */
  driven: BoardCarId = "saloon",
): Physics {
  return createDrive(
    car,
    driven,
    otherBodies(challenge, driven).map((one) => ({
      tag: one.tag,
      x: one.x,
      z: one.z,
      heading: one.heading,
      shape: { size: one.size },
      fixed: one.fixed,
      damping: SHOVED_DAMPING,
    })),
  );
}

function quatOfYaw(yaw: number) {
  return { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
}

/** Frees a world `createPhysics` made. A scene's world is the scene's. */
export function freePhysics(physics: Physics | null): void {
  if (physics?.own) physics.world.free();
}

// ---- one step ----------------------------------------------------------------

/**
 * Engine, brakes, tyres and steering for one step: the car's velocity and
 * turn set for the step about to run. Pure handling on a Rapier body, run in
 * `useBeforePhysicsStep` in the scene and before `world.step()` in a test.
 */
export function boardCarStep(physics: Physics, input: CarInput): void {
  physics.contacts.length = 0;
  physics.hits.length = 0;
  if (physics.crashed) return;
  const { player } = physics;
  const sin = Math.sin(physics.heading);
  const cos = Math.cos(physics.heading);
  // Metres a second, split into "along the car" and "across the car".
  const v = player.linvel();
  let forward = v.x * sin - v.z * cos;
  let across = v.x * cos + v.z * sin;

  if (input.throttle < 0) {
    // Reverse gear: stop first, then back up at a walking pace.
    if (forward > 0.05) {
      forward = Math.max(0, forward - CAR.brake * DT);
    } else {
      const target = CAR.reverseSpeed * Math.min(1, -input.throttle);
      forward =
        forward < -target
          ? Math.min(-target, forward + CAR.brake * DT)
          : Math.max(-target, forward - CAR.accel * 0.7 * DT);
    }
  } else if (forward >= 0) {
    // The engine pulls less the nearer the top speed; it takes the car past
    // cruise only while the wheels are straight, and above the ceiling the
    // speed comes off steadily, not at once.
    const ceiling = speedCeiling(input.steer);
    const before = forward;
    const fill = forward / CAR.maxSpeed;
    forward += input.throttle * CAR.accel * (1 - fill) * DT;
    if (forward > ceiling) {
      forward = Math.max(ceiling, Math.min(forward, before) - CAR.shed * DT);
    }
    forward -= input.brake * CAR.brake * DT;
    if (input.throttle <= 0) forward -= CAR.coast * DT;
    forward = Math.min(CAR.maxSpeed, Math.max(0, forward));
  } else {
    // Rolling backwards with reverse let go, or knocked back by a bump: the
    // brakes bring it to rest.
    forward = Math.min(0, forward + CAR.brake * DT);
  }
  across *= 1 - GRIP;

  const lock = lockAt(forward);
  const target = Math.max(-1, Math.min(1, input.steer)) * lock;
  const turn = CAR.steerRate * DT;
  physics.steer += Math.max(-turn, Math.min(turn, target - physics.steer));
  // Nose against a kerb with nowhere to go, and no reverse gear: let the car
  // swing round on the spot, slowly, so nobody gets stuck.
  const pushing = input.throttle > 0 && forward < STALL_SPEED;
  physics.stalled = pushing ? physics.stalled + DT : 0;
  // Wedged on a kerb: ease back off it while the nose swings, then go again.
  // A thumb held against a wall should not hold the car there.
  if (
    physics.stalled > STALL_TIME &&
    physics.touching &&
    physics.backoff <= 0
  ) {
    physics.backoff = BACKOFF_TIME;
  }
  let rolling =
    physics.stalled > STALL_TIME ? Math.max(forward, PIVOT_SPEED) : forward;
  if (physics.backoff > 0) {
    physics.backoff -= DT;
    forward = input.throttle > 0 ? -BACKOFF_SPEED : 0;
    rolling = PIVOT_SPEED * 2;
    if (physics.backoff <= 0) physics.stalled = 0;
  }
  physics.touching = false;
  const yaw = (rolling / physics.wheelbase) * Math.tan(physics.steer);

  // Against a wall, the engine's push into it is dropped and only the slide
  // along it is kept. Driving at it again and again otherwise sinks the car
  // into the kerb or the frame a little further each step.
  let moveX = sin * forward + cos * across;
  let moveZ = -cos * forward + sin * across;
  for (const out of physics.walls) {
    const into = moveX * out.x + moveZ * out.z;
    if (into < 0) {
      moveX -= into * out.x;
      moveZ -= into * out.z;
    }
  }
  physics.speed = Math.hypot(moveX, moveZ);
  player.setLinvel({ x: moveX, y: 0, z: moveZ }, true);
  // The heading grows clockwise; a turn about the upright axis the other way.
  player.setAngvel({ x: 0, y: -yaw, z: 0 }, true);
}

/** The corners of the car as it is drawn: square, where its body is rounded. */
function drawnCorners(physics: Physics) {
  const at = physics.player.translation();
  return carCorners(
    { x: at.x, z: at.z, heading: physics.heading },
    physics.length,
    physics.width,
  );
}

/** A knock at cruise is a full one; faster is no harder. */
const impactOf = (speed: number) =>
  Math.min(1, Math.max(0.35, speed / CAR.cruise));

/**
 * The frame is solid wood: no part of the car is ever drawn inside it. The
 * body has rounded corners and can sink a little way into what it hits, so
 * at an angle a square bumper would show buried in the wood. The car is set
 * back against the frame's inner face by its drawn corners.
 */
function holdInFrame(physics: Physics): void {
  const { player } = physics;
  const shift = frameShift(drawnCorners(physics));
  if (shift.x !== 0 || shift.z !== 0) {
    // Arriving at the frame is a contact, as hitting it is, even when the
    // rounded body never got into its wall.
    if (!physics.atFrame && !physics.contacts.includes("end")) {
      physics.contacts.push("end");
      physics.impact = impactOf(physics.speed);
    }
    const at = player.translation();
    player.setTranslation(
      { x: at.x + shift.x, y: BODY_Y, z: at.z + shift.z },
      true,
    );
    // Nor does it keep moving into the frame.
    const v = player.linvel();
    player.setLinvel(
      {
        x: shift.x * v.x < 0 ? 0 : v.x,
        y: 0,
        z: shift.z * v.z < 0 ? 0 : v.z,
      },
      true,
    );
  }
  const against = frameShift(drawnCorners(physics), FRAME_NEAR);
  physics.atFrame = against.x !== 0 || against.z !== 0;
  // Wedged nose first on the frame, it backs off as it would from a kerb.
  if (physics.atFrame) physics.touching = true;
}

function tagOf(collider: RapierCollider): BodyTag | null {
  const data = collider.parent()?.userData;
  return isBodyTag(data) ? data : null;
}

/**
 * What the car is touching after this step: new contacts (the referee's),
 * whether it rests on the scenery, and which way out of each wall it is
 * against.
 */
function readContacts(physics: Physics): void {
  const { world, player } = physics;
  const mine = player.collider(0);
  physics.walls.length = 0;
  const now = new Set<number>();
  const at = player.translation();
  world.contactPairsWith(mine, (other) => {
    const tag = tagOf(other);
    if (!tag || tag.kind === "player") return;
    let close = false;
    let nx = 0;
    let nz = 0;
    world.contactPair(mine, other, (manifold) => {
      for (let i = 0; i < manifold.numContacts(); i += 1) {
        if (manifold.contactDist(i) > TOUCH) continue;
        close = true;
        const n = manifold.normal();
        nx = n.x;
        nz = n.z;
      }
    });
    if (!close) return;
    now.add(other.handle);
    const fixed = other.parent()?.isFixed() ?? true;
    if (fixed && tag.kind !== "car" && tag.kind !== "block") {
      physics.touching = true;
      const length = Math.hypot(nx, nz);
      if (length > 1e-6) {
        nx /= length;
        nz /= length;
        // Turned to point from the wall towards the car.
        const from = other.translation();
        if (nx * (at.x - from.x) + nz * (at.z - from.z) < 0) {
          nx = -nx;
          nz = -nz;
        }
        physics.walls.push({ x: nx, z: nz });
      }
    }
    if (physics.touched.has(other.handle)) return;
    // A new touch: what it was, and how hard.
    physics.contacts.push(tag.kind);
    if (tag.kind === "car" || tag.kind === "block")
      physics.hits.push(tag.index);
    physics.impact = impactOf(physics.speed);
    if (
      (tag.kind === "car" || tag.kind === "block") &&
      !physics.crashed &&
      physics.crashes
    ) {
      physics.crashed = true;
      physics.hitBlock = tag.kind === "block";
      // From here the bump plays out by itself.
      player.setLinearDamping(CRASH_DAMPING);
      player.setAngularDamping(CRASH_DAMPING);
    }
  });
  physics.touched = now;
}

/**
 * After a step: what was touched, the car kept out of the frame, and every
 * car's new place copied out (`car` for the learner's, `poses` for the
 * rest). Returns true once a crash into another car has played out.
 */
export function readStep(
  physics: Physics,
  car: CarState,
  input: CarInput,
): boolean {
  const { player } = physics;
  physics.heading += wrapPi(headingOfBody(player) - physics.heading);
  readContacts(physics);
  holdInFrame(physics);
  // The frame, which the car may have been set back against just now.
  if (physics.atFrame) {
    const out = frameShift(drawnCorners(physics), FRAME_NEAR);
    if (out.x !== 0) physics.walls.push({ x: Math.sign(out.x), z: 0 });
    if (out.z !== 0) physics.walls.push({ x: 0, z: Math.sign(out.z) });
  }

  physics.others.forEach((body, i) => {
    const pose = physics.poses[i];
    if (!pose) return;
    const at = body.translation();
    const was = physics.otherHeadings[i] ?? 0;
    const heading = was + wrapPi(headingOfBody(body) - was);
    physics.otherHeadings[i] = heading;
    pose.x = at.x;
    pose.z = at.z;
    pose.heading = heading;
  });

  const at = player.translation();
  const v = player.linvel();
  const sin = Math.sin(physics.heading);
  const cos = Math.cos(physics.heading);
  car.x = at.x;
  car.z = at.z;
  car.heading = physics.heading;
  car.speed = v.x * sin - v.z * cos;
  // only a car in reverse gear counts as going backwards, not one bumped back
  if (input.throttle >= 0 && car.speed < 0) car.speed = 0;
  car.steer = physics.crashed ? 0 : physics.steer;

  if (!physics.crashed) return false;
  physics.crashTime += DT;
  return physics.crashTime >= CRASH_TIME;
}

/**
 * Advance a world of its own one step (a test's, or a drive with no scene)
 * and copy the car's new place into `car`. Returns true once a crash into
 * another car has played out.
 */
export function physicsStep(
  physics: Physics,
  car: CarState,
  input: CarInput,
): boolean {
  boardCarStep(physics, input);
  physics.world.step();
  return readStep(physics, car, input);
}
