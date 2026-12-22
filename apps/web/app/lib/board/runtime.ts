/**
 * The live drive: one car, the joystick, the table's physics and the referee,
 * stepped at a fixed rate. It sits in module scope on purpose. The scene reads
 * `car` and `view` every frame and the controls write `stick`, and none of it
 * goes through React.
 *
 * The physics is Rapier (`@workspace/board-3d/physics`). On a phone its world is the scene's
 * (`<SteppedPhysics>` in `board-physics.tsx`): the scene hands its bodies
 * over (`attachScene`) and calls `beforeStep` / `afterStep` round each step
 * from `@react-three/rapier`'s step hooks. With no scene (the tests), `tick`
 * builds and steps a world of its own with the same two functions.
 */
import type { RapierRigidBody } from "@react-three/rapier";
import type * as PhysicsModule from "@workspace/board-3d/physics";
import type { OtherPose, Physics, World } from "@workspace/board-3d/physics";
import { CAR, type CarInput, type CarState } from "@workspace/board-core/car";
import { type BoardCarId, sizeOf } from "@workspace/board-core/cars";
import {
  type BoardChallenge,
  hasReverse,
  isFreeDrive,
  isRouteTask,
  isTurnTask,
} from "@workspace/board-core/challenges";
import {
  createFree,
  freeRefStep,
  type FreeState,
  type Pose,
} from "@workspace/board-core/free-referee";
import { bearingOf, wrapPi } from "@workspace/board-core/geometry";
import {
  distanceNear,
  poseAt,
  type Route,
} from "@workspace/board-core/network";
import {
  COLLISION,
  createRef,
  type Fault,
  LANE_FAULTS,
  type RefState,
  refStep,
} from "@workspace/board-core/referee";
import {
  challengeRoute,
  challengeWays,
  ROAD_BOX,
  taskParks,
  taskStart,
} from "@workspace/board-core/route-demos";
import {
  createRouteRef,
  type RouteRefState,
  routeRefStep,
} from "@workspace/board-core/route-referee";
import { ALL_RULES, type RuleSet } from "@workspace/board-core/rules";
import type { Way } from "@workspace/board-core/ways";

import { importWithRetry } from "~/lib/import-with-retry";

import {
  AISLE_SPEED,
  type AssistState,
  createAssist,
  type DriveOptions,
  type Stick,
  STICK_DEADZONE,
  stickToInput,
} from "./joystick";

const STEP = 1 / 60;
/** A stalled tab mustn't fast-forward the car when it wakes. */
const MAX_FRAME = 0.1;

export const car: CarState = { x: 0, z: 0, heading: 0, speed: 0, steer: 0 };
/** Where the learner is holding the knob. The controls write this. */
export const stick: Stick = { x: 0, y: 0 };
/** Where the learner stands, and whether lane assist is on. Set by the store. */
export const drive: DriveOptions = { seat: "south", assist: true };

/** The vehicle being driven: the physics gives it its own size. */
let vehicle: BoardCarId = "saloon";

/**
 * The learner's vehicle is now this one (the scene says, as it does the
 * seat). A drive already set up is set up again at the new size: the vehicle
 * only changes while the car is standing on its start line.
 */
export function setVehicle(id: BoardCarId) {
  if (id === vehicle) return;
  vehicle = id;
  // Still on the start line: stand where this vehicle fits on the board.
  if (challenge && driving && !moved && snaps.length === 1) {
    Object.assign(car, taskStart(challenge, sizeOf(vehicle)));
    snaps[0]!.car = { ...car };
    trail.length = 0;
    trail.push({ x: car.x, z: car.z });
    settle();
  }
  if (engine && physics && challenge) rebuild();
}

/**
 * How the drive is judged. On the no-fail first drive a breach of lane
 * discipline is only said, as a small mistake, and the drive carries on. On
 * every other level it ends the attempt.
 */
export const judging: { forgiveLanes: boolean; rules: RuleSet } = {
  forgiveLanes: false,
  /**
   * Which rules the drive is held to (`rules.ts`): every one on a task;
   * free drive and a live class may switch groups off.
   */
  rules: ALL_RULES,
};

/** What the scene needs to know about the drive, beyond `car`. */
export const view = {
  others: [] as OtherPose[],
  braking: false,
  /** Backing up, for the lamps. */
  reversing: false,
  /** Set for a moment when something is hit, 0 to 1. */
  jolt: 0,
  /** Lane assist: 0 when the learner has the wheel, 1 when the lane is held. */
  hold: 0,
  /** Where on the held lane the assist is aiming, and which way the lane runs. */
  aimX: 0,
  aimZ: 0,
  along: 0,
  /** Holding back for reverse gear: 0 to 1 as it comes in. */
  backing: 0,
};

/**
 * The car as it is drawn: between the last two physics steps, so it moves
 * smoothly on a screen that is faster or slower than the physics.
 */
export const shown = { x: 0, z: 0, heading: 0 };

/** Where the car has been this attempt, a point about every metre. */
export const trail: { x: number; z: number }[] = [];
const TRAIL_GAP = 1;
const TRAIL_MAX = 900;

/**
 * A car leaning on a kerb backs off and touches it again. That is one bump,
 * not several: the next one only counts once the car has moved on this far.
 */
const BUMP_APART = 5;
const BUMPS = new Set(["kerb", "central_reserve", "island"]);
let lastBump: { x: number; z: number } | null = null;

/**
 * Free drive says each rule once where it is broken: crossing a continuous
 * line and straight back over it is one mistake. The same rule only counts
 * again once the car is this far on.
 */
const RULE_APART = 8;
const lastTold = new Map<string, { x: number; z: number }>();
/** The drive is free drive: nothing ends it (`free-referee.ts`). */
let freeRun = false;
let free: FreeState = createFree();

type Callbacks = {
  /** A serious mistake: the attempt is over. */
  onFault: (fault: Fault) => void;
  /** A small mistake: a star is lost and the drive goes on. */
  onSmall: (fault: Fault) => void;
  /**
   * The car has left the task's route without breaking a rule. Said once. The
   * drive goes on, but reaching the goal is no longer a pass.
   */
  onDeviation?: (fault: Fault) => void;
  onGoal: () => void;
};

// The physics code lives behind `@workspace/board-3d/physics`. It is fetched the first time
// someone starts a drive, so a visitor who only reads the guide never
// downloads it (Rapier itself comes with the scene).
let engine: typeof PhysicsModule | null = null;
let loading: Promise<void> | null = null;

/** The scene's bodies, handed over by `board-physics.tsx`. */
type SceneBodies = {
  world: World;
  player: RapierRigidBody;
  others: RapierRigidBody[];
  /** The task the bodies were made for, and its cars' flipped flags. */
  challenge: BoardChallenge;
  flipped: string;
};
let scene: SceneBodies | null = null;

let challenge: BoardChallenge | null = null;
let physics: Physics | null = null;
let ref: RefState = createRef();
/**
 * A route task's own referee, the correct ways it checks the drive against,
 * and the one of them the car is on, for hints, assist and the box.
 */
let routeRef: RouteRefState = createRouteRef();
let taskWays: Way[] = [];
let taskRoute: Route | null = null;
/** The way the goal was reached by, once it has been. */
let reached: Way | null = null;
let taskParking = false;
let assist: AssistState = createAssist();

/** What lane assist is doing, for tests and the bench to look at. Read only. */
export function assistState(): Readonly<AssistState> {
  return assist;
}
let callbacks: Callbacks | null = null;
let driving = false;
/** A sheet or a question is over the table: the drive holds still. */
let paused = false;
/**
 * The opening turn round the car is playing (showcase.ts): the car waits on
 * its start line, stick or no stick, and the clock has not started.
 */
let showing = false;
/** The learner has pushed the stick. The clock starts then, not before. */
let moved = false;
let carry = 0;
let elapsed = 0;

/**
 * The drive as it stood a little while ago, kept every couple of metres, so a
 * gentle level can put the car back before a mistake instead of ending.
 */
type Snap = {
  at: number;
  trail: number;
  car: CarState;
  ref: RefState;
  routeRef: RouteRefState;
  assist: AssistState;
};
const snaps: Snap[] = [];
const SNAP_GAP = 2;
const SNAP_MAX = 48;
/** Metres driven this attempt. */
let driven = 0;
/** After a set back the stick is ignored until it has been let go once. */
let letGo = false;
const REST: Stick = { x: 0, y: 0 };

function snapshot(): void {
  if (snaps.length >= SNAP_MAX) snaps.shift();
  snaps.push({
    at: driven,
    trail: trail.length,
    car: { ...car },
    ref: structuredClone(ref),
    routeRef: structuredClone(routeRef),
    assist: { ...assist },
  });
}
const before = { x: 0, z: 0, heading: 0 };
const input: CarInput = { steer: 0, throttle: 0, brake: 0 };

const flipsOf = (task: BoardChallenge) =>
  task.otherCars.map((one) => (one.flipped ? 1 : 0)).join("");

/**
 * The world the drive runs in, made afresh for the car where it is now: the
 * scene's bodies, put back in place, when they were made for this task;
 * otherwise a world of its own when Rapier was handed over (the tests);
 * otherwise none yet, and the car waits for the scene.
 */
function rebuild(): void {
  if (!engine || !challenge) return;
  const starts = challenge.otherCars.map(({ x, z, heading }) => ({
    x,
    z,
    heading,
  }));
  if (
    scene &&
    scene.challenge === challenge &&
    scene.flipped === flipsOf(challenge)
  ) {
    if (physics && !physics.own && physics.player === scene.player) {
      engine.resizePhysics(physics, sizeOf(vehicle));
      engine.resetPhysics(physics, car, starts);
    } else {
      engine.freePhysics(physics);
      physics = engine.attachPhysics(
        scene.world,
        scene.player,
        scene.others,
        car,
        starts,
        vehicle,
      );
    }
  } else if (!scene && engine.hasRapier()) {
    engine.freePhysics(physics);
    physics = engine.createPhysics(challenge, car, vehicle);
  } else {
    engine.freePhysics(physics);
    physics = null;
  }
  if (physics) physics.crashes = judging.rules.collisions;
  view.others = physics
    ? physics.poses
    : challenge.otherCars.map(({ x, z, heading }) => ({ x, z, heading }));
}

/**
 * Hold the drive to these rules from now on (`rules.ts`). The store sets every
 * rule for a task and the learner's own for free drive; a live class sets
 * the host's.
 */
export function setRules(rules: RuleSet): void {
  judging.rules = rules;
  if (physics) physics.crashes = rules.collisions;
}

/** Fetch the physics. The car waits on its start line until it's in. */
export function loadPhysics(): Promise<void> {
  loading ??= importWithRetry(() => import("@workspace/board-3d/physics")).then(
    (mod) => {
      engine = mod;
      if (driving && challenge && !physics) rebuild();
    },
    (error: unknown) => {
      // Asked for afresh the next time, not failed for good.
      loading = null;
      throw error;
    },
  );
  return loading;
}

/**
 * The scene's bodies for this task are in its world (`board-physics.tsx`):
 * the drive runs on them from now on. Returns the hand-back, for when the
 * bodies go.
 */
export function attachScene(bodies: Omit<SceneBodies, "flipped">): () => void {
  scene = { ...bodies, flipped: flipsOf(bodies.challenge) };
  const mine = scene;
  if (challenge) rebuild();
  return () => {
    if (scene !== mine) return;
    scene = null;
    if (physics && !physics.own) {
      physics = null;
      if (challenge) {
        view.others = challenge.otherCars.map(({ x, z, heading }) => ({
          x,
          z,
          heading,
        }));
      }
    }
  };
}

export function resetInput(): void {
  stick.x = 0;
  stick.y = 0;
  input.steer = 0;
  input.throttle = 0;
  input.brake = 0;
}

/** Put the car on its start line and hand control to the learner. */
export function beginChallenge(next: BoardChallenge, cb: Callbacks): void {
  const start = taskStart(next, sizeOf(vehicle));
  car.x = start.x;
  car.z = start.z;
  car.heading = start.heading;
  routeRef = createRouteRef();
  taskWays = isRouteTask(next) ? challengeWays(next) : [];
  taskRoute = taskWays[0]?.route ?? null;
  reached = null;
  taskParking = taskParks(next);
  freeRun = isFreeDrive(next);
  free = createFree();
  drive.reverse = hasReverse(next);
  // Where the task ends in one lane, lane assist joins the roundabout lane
  // that option goes round in and steers out into that lane.
  drive.exitTo =
    isTurnTask(next) && next.goal.lane != null
      ? { arm: next.goal.arm, lane: next.goal.lane }
      : null;
  car.speed = 0;
  car.steer = 0;
  challenge = next;
  callbacks = cb;
  ref = createRef();
  assist = createAssist();
  rebuild();
  if (!engine) {
    view.others = next.otherCars.map(({ x, z, heading }) => ({
      x,
      z,
      heading,
    }));
  }
  view.braking = false;
  view.reversing = false;
  view.jolt = 0;
  view.hold = 0;
  view.backing = 0;
  carry = 0;
  elapsed = 0;
  moved = false;
  paused = false;
  trail.length = 0;
  trail.push({ x: car.x, z: car.z });
  lastBump = null;
  lastTold.clear();
  driven = 0;
  letGo = false;
  snaps.length = 0;
  snapshot();
  settle();
  driving = true;
  resetInput();
  if (!engine) void loadPhysics();
}

/**
 * Put the car back where it was about this many metres ago, at rest, and carry
 * on with the same attempt. False when there is nothing to go back to.
 */
export function setBack(metres: number): boolean {
  if (!challenge || !callbacks || !engine || snaps.length === 0) return false;
  const want = driven - metres;
  let i = snaps.length - 1;
  while (i > 0 && snaps[i]!.at > want) i -= 1;
  const snap = snaps[i]!;
  snaps.length = i + 1;
  Object.assign(car, snap.car);
  car.speed = 0;
  car.steer = 0;
  ref = structuredClone(snap.ref);
  routeRef = structuredClone(snap.routeRef);
  taskRoute = taskWays[routeRef.way]?.route ?? taskWays[0]?.route ?? null;
  assist = { ...snap.assist };
  rebuild();
  view.braking = false;
  view.reversing = false;
  view.jolt = 0;
  view.hold = 0;
  view.backing = 0;
  trail.length = Math.max(1, snap.trail);
  driven = snap.at;
  lastBump = null;
  lastTold.clear();
  carry = 0;
  paused = false;
  settle();
  resetInput();
  letGo = true;
  driving = true;
  return true;
}

/**
 * Put the car down here, at rest, and carry on with the same drive: free
 * drive turning the car round at the frame. The rules start afresh from here.
 */
export function placeCar(pose: Pose): void {
  if (!challenge || !engine) return;
  car.x = pose.x;
  car.z = pose.z;
  car.heading = pose.heading;
  car.speed = 0;
  car.steer = 0;
  ref = createRef();
  assist = createAssist();
  rebuild();
  view.braking = false;
  view.reversing = false;
  view.hold = 0;
  view.backing = 0;
  trail.push({ x: car.x, z: car.z });
  // Setting back never goes past here: the road behind is another road now.
  snaps.length = 0;
  snapshot();
  lastBump = null;
  lastTold.clear();
  carry = 0;
  settle();
  resetInput();
  letGo = true;
}

/**
 * How the car left the task's route, if it has. After a set back this is the
 * drive as it stood then, so the car may be back on its route.
 */
export function deviation(): Fault | null {
  if (!challenge) return null;
  return isRouteTask(challenge) ? routeRef.off : ref.off;
}

/**
 * The correct way a route task's goal was reached by: the answer, another way
 * as good, or a longer one. Null for a turn task, or off the route.
 */
export function goalWay(): Way | null {
  return reached;
}

/**
 * The line of the correct way a route task's car is on, or was last on. The
 * hints follow it, so they never call a learner back off a correct way.
 */
export function currentWay(): Route | null {
  return taskRoute;
}

/** Metres driven this attempt. */
export function drivenMetres(): number {
  return driven;
}

/** Draw the car exactly where it is. */
function settle(): void {
  before.x = shown.x = car.x;
  before.z = shown.z = car.z;
  before.heading = shown.heading = car.heading;
}

export function stopDriving(): void {
  driving = false;
  car.speed = 0;
  view.braking = false;
  view.reversing = false;
  view.hold = 0;
  view.backing = 0;
  settle();
  resetInput();
}

/** Hold the drive still, clock and all, while something is over the table. */
export function setPaused(value: boolean): void {
  paused = value;
  if (value) resetInput();
}

const showingListeners = new Set<() => void>();

/** Hold the car still while the opening turn round it plays. */
export function setShowing(value: boolean): void {
  if (value === showing) return;
  showing = value;
  for (const listener of showingListeners) listener();
}

/** Is the opening turn playing? For the screen's own parts to make way. */
export function isShowing(): boolean {
  return showing;
}

export function subscribeShowing(listener: () => void): () => void {
  showingListeners.add(listener);
  return () => showingListeners.delete(listener);
}

/** Has the learner set off yet? */
export function hasMoved(): boolean {
  return moved;
}

export function isDriving(): boolean {
  return driving;
}

/** Seconds spent driving this attempt. */
export function elapsedSeconds(): number {
  return elapsed;
}

/**
 * How fast the car comes up to a place the task stops it, metres a second:
 * about what the old engine, topping out at 7, came in at.
 */
const ARRIVE = 6;
/**
 * And how fast it may still be going at the far end of the box, so a learner
 * who lets go late still stops inside it.
 */
const BOX_END = 3;

/** The fastest a car may go this far before a place it must be at `end`. */
const slowingTo = (end: number, room: number) =>
  Math.sqrt(end ** 2 + 2 * CAR.shed * Math.max(0, room));

/**
 * The fastest the car should be going here to come down to `ARRIVE` by the
 * next place the task stops it (a stop line, a change into reverse, the
 * box: `ROAD_BOX`, the route's last stretch) and on to `BOX_END` by the
 * route's end. The straights' extra speed (owner, 2026-12-21) comes off on
 * the way in, at `CAR.shed`, so a car at 43 km/h is back to a calm pace
 * before the line. Undefined with nothing ahead to stop for (free drive).
 */
function approachCap(): number | undefined {
  if (!challenge || car.speed <= BOX_END) return undefined;
  const route = taskRoute ?? challengeRoute(challenge);
  if (!route) return undefined;
  const at = taskRoute ? routeRef.progress : distanceNear(route, car);
  let next = route.length - ROAD_BOX;
  for (const step of route.steps) {
    const stops = step.control === "stop" || step.gear === "reverse";
    if (stops && step.from > at && step.from < next) next = step.from;
  }
  const cap = Math.min(
    next > at ? slowingTo(ARRIVE, next - at) : Infinity,
    slowingTo(BOX_END, route.length - at),
  );
  return cap === Infinity ? undefined : cap;
}

/** The drive's options with lane assist off, for getting into or out of a bay. */
const HANDS_ON: DriveOptions = { seat: "south", assist: false };

/**
 * Is the car at a parking bay, going in or coming out? Lane assist lets go
 * there: holding the lane is the opposite of what the learner is trying to do.
 */
function manoeuvring(): boolean {
  if (!taskRoute) return false;
  const at = routeRef.progress;
  const near = taskRoute.steps.some(
    (step) =>
      (step.road === "angle_bay" || step.road === "flush_bay") &&
      at > step.from - 7 &&
      at < step.to + 2,
  );
  if (!near) return false;
  HANDS_ON.seat = drive.seat;
  HANDS_ON.reverse = drive.reverse;
  // Lane assist lets go, and parking assist takes over for the reversing.
  HANDS_ON.guide = drive.assist ? reverseLine : undefined;
  // It keeps the aisle's slow speed on into the bay, as a driver would.
  HANDS_ON.cap = drive.assist ? AISLE_SPEED : undefined;
  return true;
}

/**
 * The line a reversing car should follow, from where it is: the stretch of the
 * task's route that is driven in reverse.
 */
function reverseLine(at: CarState): { heading: number; along: number } | null {
  if (!taskRoute) return null;
  const progress = routeRef.progress;
  const step = taskRoute.steps.find(
    (s) => s.gear === "reverse" && progress > s.from - 6 && progress < s.to,
  );
  if (!step) return null;
  const from = Math.max(step.from, progress);
  const aim = poseAt(taskRoute, Math.min(step.to, from + 2.6));
  // reversing, the car travels the opposite way to the way it faces
  const along = wrapPi(aim.heading + Math.PI);
  const gap = Math.hypot(aim.x - at.x, aim.z - at.z);
  return {
    along,
    heading: gap > 0.6 ? bearingOf(aim.x - at.x, aim.z - at.z) : along,
  };
}

/** Say a step's small mistakes. A kerb leaned on is one bump, not several. */
function saySmall(small: readonly Fault[], impact: number): void {
  for (const fault of small) {
    view.jolt = Math.max(view.jolt, 0.6 * Math.max(0.5, impact));
    if (BUMPS.has(fault.id)) {
      const again =
        lastBump !== null &&
        Math.hypot(car.x - lastBump.x, car.z - lastBump.z) < BUMP_APART;
      lastBump = { x: car.x, z: car.z };
      if (again) continue;
    }
    callbacks?.onSmall(fault);
  }
}

/** Free drive: is this a new mistake, and not the one just said here? */
function newHere(fault: Fault): boolean {
  const last = lastTold.get(fault.id);
  if (last && Math.hypot(car.x - last.x, car.z - last.z) < RULE_APART) {
    return false;
  }
  lastTold.set(fault.id, { x: car.x, z: car.z });
  return true;
}

/** The drive is running: the car moves and the clock counts. */
export function stepping(): boolean {
  return Boolean(
    driving &&
    !paused &&
    !showing &&
    challenge &&
    callbacks &&
    physics &&
    engine,
  );
}

/** A step was begun (`beforeStep`) and the crash was playing out then. */
let inStep: "none" | "drive" | "crash" = "none";

/**
 * Before a physics step: the stick read, lane assist asked, and the car's
 * velocity set for the step (`boardCarStep`). The scene calls it from
 * `useBeforePhysicsStep`; `tick` calls it with no scene.
 */
export function beforeStep(): void {
  inStep = "none";
  if (!stepping() || !physics || !engine) return;
  before.x = car.x;
  before.z = car.z;
  before.heading = car.heading;
  const pushed = Math.hypot(stick.x, stick.y) > STICK_DEADZONE;
  if (letGo && !pushed) letGo = false;
  if (!moved && pushed && !letGo) moved = true;
  if (moved) elapsed += STEP;
  view.jolt = Math.max(0, view.jolt - STEP * 2.5);

  if (physics.crashed) {
    // The bump plays out, then the examiner calls it.
    engine.boardCarStep(physics, input);
    inStep = "crash";
    return;
  }

  // lane assist keeps clear of the other cars
  drive.others = view.others;
  drive.cap = approachCap();
  stickToInput(
    letGo ? REST : stick,
    car,
    input,
    manoeuvring() ? HANDS_ON : drive,
    assist,
  );
  view.braking = input.brake > 0 && car.speed > 0.05;
  view.hold = assist.hold;
  view.aimX = assist.aimX;
  view.aimZ = assist.aimZ;
  view.along = assist.along;
  view.backing = assist.backing;
  engine.boardCarStep(physics, input);
  inStep = "drive";
}

/**
 * After a physics step: where everything went, what was touched, and the
 * referee's say. The scene calls it from `useAfterPhysicsStep`; `tick` calls
 * it with no scene. Returns false when the drive has stopped.
 */
export function afterStep(): boolean {
  const phase = inStep;
  inStep = "none";
  if (phase === "none" || !physics || !engine || !challenge || !callbacks) {
    return stepping();
  }
  carry = Math.max(0, carry - STEP);
  const over = engine.readStep(physics, car, input);
  replayRecord?.(car, physics.poses);
  if (phase === "crash") {
    if (over) {
      stopDriving();
      callbacks.onFault(
        physics.hitBlock ? { ...COLLISION, block: true } : COLLISION,
      );
      return false;
    }
    return true;
  }

  view.reversing = car.speed < -0.05;
  driven += Math.abs(car.speed) * STEP;
  if (driven - snaps[snaps.length - 1]!.at > SNAP_GAP) snapshot();
  // the trail always keeps its first point
  const last = trail[trail.length - 1]!;
  if (
    trail.length < TRAIL_MAX &&
    Math.hypot(car.x - last.x, car.z - last.z) > TRAIL_GAP
  ) {
    trail.push({ x: car.x, z: car.z });
  }

  if (physics.crashed) {
    view.jolt = Math.max(0.5, physics.impact);
    view.braking = false;
    return true;
  }

  if (freeRun) {
    const said = freeRefStep(
      ref,
      free,
      car,
      physics.contacts,
      STEP,
      sizeOf(vehicle),
      judging.rules,
    );
    saySmall(said.small, physics.impact);
    if (said.place) {
      placeCar(said.place);
      callbacks.onSmall(said.fault!);
      return true;
    }
    if (said.fault && said.back) {
      // The store puts the car back a little before the mistake.
      stopDriving();
      callbacks.onFault(said.fault);
      return false;
    }
    if (said.fault && newHere(said.fault)) callbacks.onSmall(said.fault);
    return true;
  }

  const result = isRouteTask(challenge)
    ? taskRoute
      ? routeRefStep(
          routeRef,
          taskWays.map((one) => one.route),
          taskParking,
          car,
          physics.contacts,
          STEP,
          judging.rules,
        )
      : { small: [] }
    : isTurnTask(challenge)
      ? refStep(ref, challenge, car, physics.contacts, STEP, judging.rules)
      : { small: [] };
  saySmall(result.small, physics.impact);
  if (
    result.fault &&
    judging.forgiveLanes &&
    LANE_FAULTS.has(result.fault.id)
  ) {
    callbacks.onSmall(result.fault);
  } else if (result.fault) {
    stopDriving();
    callbacks.onFault(result.fault);
    return false;
  }
  if (result.deviation) {
    // Against the frame of the board: a bump, and the drive goes on.
    if (result.deviation.id === "past_end") {
      view.jolt = Math.max(view.jolt, 0.6 * Math.max(0.5, physics.impact));
    }
    callbacks.onDeviation?.(result.deviation);
    // A no-fail drive may have put the car back: start the next step clean.
    return true;
  }
  if (isRouteTask(challenge) && taskWays.length > 0) {
    taskRoute = taskWays[routeRef.way]?.route ?? taskRoute;
  }
  if (result.goal) {
    reached = result.way != null ? (taskWays[result.way] ?? null) : null;
    stopDriving();
    callbacks.onGoal();
    return false;
  }
  return true;
}

/**
 * What is left of the frame is a share of the next step: draw the car that
 * far on from where it was a step ago, so it moves smoothly on a screen
 * faster or slower than the physics.
 */
function interpolate(): void {
  const part = Math.min(1, Math.max(0, carry / STEP));
  shown.x = before.x + (car.x - before.x) * part;
  shown.z = before.z + (car.z - before.z) * part;
  shown.heading = before.heading + wrapPi(car.heading - before.heading) * part;
}

/**
 * The scene's frame, after its physics stepped: the time this frame gave the
 * physics (as `<SteppedPhysics>` gave it, at most `MAX_FRAME`), so the car is
 * drawn between its last two steps.
 */
export function frame(frameSeconds: number): void {
  if (!stepping()) return;
  carry += Math.min(frameSeconds, MAX_FRAME);
  interpolate();
}

/**
 * Advance a drive with no scene (the tests) by one rendered frame: its own
 * world stepped at the fixed rate, `beforeStep` and `afterStep` round each
 * step. A scene's world is stepped by the scene.
 */
export function tick(frameSeconds: number): void {
  if (!stepping() || !physics?.own) return;
  carry += Math.min(frameSeconds, MAX_FRAME);
  while (carry >= STEP) {
    beforeStep();
    // A step begun on a world that has gone (a scene took over) is dropped.
    if (inStep === "none" || !physics?.own) return;
    physics.world.step();
    if (!afterStep()) return;
    if (!stepping()) return;
  }
  interpolate();
}

/** Every step's poses, while a recorder listens (`replay.ts`). */
let replayRecord:
  ((at: CarState, others: readonly OtherPose[]) => void) | null = null;

/** Listen to each step's poses (the replay's recorder). Returns the stop. */
export function recordSteps(
  listener: (at: CarState, others: readonly OtherPose[]) => void,
): () => void {
  replayRecord = listener;
  return () => {
    if (replayRecord === listener) replayRecord = null;
  };
}
