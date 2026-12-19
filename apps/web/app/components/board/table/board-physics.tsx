/**
 * `<BoardPhysics>`: the table as a Rapier world, inside `<SteppedPhysics>`
 * (fixed 1/60 s steps, at most six a frame: a slow frame plays slower, as the
 * drive's `MAX_FRAME` had it). The physics is held still whenever the drive
 * is (a sheet over the table, the opening turn round the car, no drive on).
 *
 * The bodies are declared from the same data the rules use (`@workspace/board-3d/physics`):
 * the kerbs, reserves, island and ends of the roads are fixed primitive
 * colliders; the learner's car is a dynamic body turning about the upright
 * only; the other cars are dynamic and can be shoved, unless turned upside
 * down to close a way. Each carries a typed `BodyTag`.
 *
 * Nothing here moves a car on the screen: `runtime.ts` reads the bodies
 * after each step (`afterStep`), and the scene draws the cars from it.
 * Before each step the keys are read (drei `KeyboardControls`, no window
 * listeners, no re-render) and the drive sets the car's velocity
 * (`beforeStep`, the pure `boardCarStep`).
 */
import { useKeyboardControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import {
  CoefficientCombineRule,
  CuboidCollider,
  CylinderCollider,
  type RapierRigidBody,
  RigidBody,
  RoundCuboidCollider,
  useAfterPhysicsStep,
  useBeforePhysicsStep,
  useRapier,
} from "@react-three/rapier";
import {
  BODY_Y,
  type BodyTag,
  CAR_COLLIDER,
  carShape,
  FIXED_COLLIDER,
  FIXED_HALF_HEIGHT,
  type FixedPiece,
  fixedPieces,
  OTHER_DAMPING,
  otherBodies,
  yawOf,
} from "@workspace/board-3d/physics";
import { type BoardCarId, sizeOf } from "@workspace/board-core/cars";
import type { BoardChallenge } from "@workspace/board-core/challenges";
import * as React from "react";

import { keyStick, STICK_DEADZONE } from "~/lib/board/joystick";
import {
  afterStep,
  attachScene,
  beforeStep,
  car,
  drive,
  frame,
  stepping,
  stick,
} from "~/lib/board/runtime";
import { markPushed, touch, useStickHud } from "~/lib/board/stick-hud";
import { SteppedPhysics, usePhysicsTime } from "~/lib/three/stepped-physics";

import type { BoardKey } from "./keys";

/** How far the keys push the knob with Shift held: a crawl, about 2 m/s, for a parking bay. */
const GENTLE = 0.4;

const FIXED_KINDS = ["kerb", "reserve", "island", "end"] as const;

/** The scenery: one fixed body per kind, its colliders from `fixedPieces`. */
function Scenery() {
  const byKind = React.useMemo(() => {
    const pieces = fixedPieces();
    return FIXED_KINDS.map((kind) => ({
      kind,
      // One object for good: a body's props must not change (`PLAYER_TAG`).
      tag: { kind } satisfies BodyTag,
      pieces: pieces.filter((piece) => piece.kind === kind),
    }));
  }, []);
  return (
    <>
      {byKind.map(({ kind, tag, pieces }) => (
        <RigidBody key={kind} type="fixed" colliders={false} userData={tag}>
          {pieces.map((piece, i) => (
            <Piece key={i} piece={piece} />
          ))}
        </RigidBody>
      ))}
    </>
  );
}

function Piece({ piece }: { piece: FixedPiece }) {
  const position: [number, number, number] = [piece.x, BODY_Y, piece.z];
  return piece.shape === "cuboid" ? (
    <CuboidCollider
      args={[piece.hx, FIXED_HALF_HEIGHT, piece.hz]}
      position={position}
      rotation={[0, piece.yaw, 0]}
      friction={FIXED_COLLIDER.friction}
      restitution={FIXED_COLLIDER.restitution}
    />
  ) : (
    <CylinderCollider
      args={[FIXED_HALF_HEIGHT, piece.radius]}
      position={position}
      friction={FIXED_COLLIDER.friction}
      restitution={FIXED_COLLIDER.restitution}
    />
  );
}

const carCollider = {
  density: CAR_COLLIDER.density,
  friction: CAR_COLLIDER.friction,
  restitution: CAR_COLLIDER.restitution,
  frictionCombineRule: CoefficientCombineRule[CAR_COLLIDER.frictionRule],
  restitutionCombineRule: CoefficientCombineRule[CAR_COLLIDER.restitutionRule],
};

/**
 * The learner's car's tag, one object for good. A body's props must not
 * change from render to render: react-three-rapier takes a changed prop
 * (a new `userData` object counts) as new options and puts the body back
 * where its mesh was last drawn, undoing `resetPhysics`. "Again" on a done
 * drive then left the car in the green box, and it passed at once.
 */
const PLAYER_TAG: BodyTag = { kind: "player" };

/** The cars as bodies, for one task; handed to the drive once they are in. */
function Cars({
  challenge,
  driven,
}: {
  challenge: BoardChallenge;
  driven: BoardCarId;
}) {
  const { world } = useRapier();
  const player = React.useRef<RapierRigidBody>(null!);
  const others = React.useRef<(RapierRigidBody | null)[]>([]);
  // Where they stand as the task starts; the drive puts them back there for
  // every attempt (`resetPhysics`), so these are read once.
  const [starts] = React.useState(() => ({
    player: { x: car.x, z: car.z, heading: car.heading },
    others: otherBodies(challenge, driven),
  }));
  const size = sizeOf(driven);
  React.useEffect(() => {
    const bodies = others.current.filter(
      (body): body is RapierRigidBody => body !== null,
    );
    if (bodies.length !== starts.others.length) return;
    return attachScene({
      world,
      player: player.current,
      others: bodies,
      challenge,
    });
  }, [world, challenge, starts]);
  return (
    <>
      <RigidBody
        ref={player}
        type="dynamic"
        colliders={false}
        position={[starts.player.x, BODY_Y, starts.player.z]}
        rotation={[0, yawOf(starts.player.heading), 0]}
        enabledRotations={[false, true, false]}
        enabledTranslations={[true, false, true]}
        canSleep={false}
        userData={PLAYER_TAG}
      >
        <RoundCuboidCollider args={carShape(size)} {...carCollider} />
      </RigidBody>
      {starts.others.map((one, i) => (
        <RigidBody
          key={i}
          ref={(body) => {
            others.current[i] = body;
          }}
          type={one.fixed ? "fixed" : "dynamic"}
          colliders={false}
          position={[one.x, BODY_Y, one.z]}
          rotation={[0, yawOf(one.heading), 0]}
          enabledRotations={[false, true, false]}
          enabledTranslations={[true, false, true]}
          linearDamping={OTHER_DAMPING}
          angularDamping={OTHER_DAMPING}
          userData={one.tag}
        >
          <RoundCuboidCollider args={carShape(one.size)} {...carCollider} />
        </RigidBody>
      ))}
    </>
  );
}

/**
 * Before every step, the keys: on a computer the arrow keys (and WASD) steer
 * the car itself, as in a game: up to drive on, left and right to turn, down
 * to brake and back up (`keyStick`). They move the resting knob, holding
 * Shift drives gently, for parking, and Space lets go of everything. A
 * thumb on the stick takes over from any key held.
 */
function useKeys() {
  const [subscribe, get] = useKeyboardControls<BoardKey>();
  const time = usePhysicsTime();
  const turnFrom = React.useRef(0);
  const turning = React.useRef(false);
  /**
   * The keys are not the car's: the window lost focus (keys let go there
   * never come up here), or the stick was not live when they went down (the
   * opening turn round the car, a sheet over the table, the board still
   * loading). A key held from then does nothing until it is pressed again,
   * as when the keys were heard only while the stick was live.
   */
  const lost = React.useRef(true);
  React.useEffect(() => {
    const blur = () => {
      lost.current = true;
    };
    window.addEventListener("blur", blur);
    // A key pressed or let go while the stick is live: the keys count.
    const stop = subscribe(() => {
      lost.current = !useStickHud.getState().active;
    });
    // The stick going live or not: keys already down are not its.
    const stopLive = useStickHud.subscribe((now, was) => {
      if (now.active !== was.active) lost.current = true;
    });
    return () => {
      window.removeEventListener("blur", blur);
      stop();
      stopLive();
    };
  }, [subscribe]);
  return React.useCallback(() => {
    if (touch.dragging) return;
    const k = get();
    const off = lost.current || k.release;
    const keys = {
      up: k.up && !off,
      down: k.down && !off,
      left: k.left && !off,
      right: k.right && !off,
    };
    const now = time.current.seconds;
    const turn = keys.left || keys.right;
    // When left or right went down: tapped is a lane change, held a turn.
    if (turn && !turning.current) turnFrom.current = now;
    turning.current = turn;
    const at = keyStick(
      keys,
      car,
      drive.seat,
      k.gentle ? GENTLE : 1,
      now - turnFrom.current,
    );
    const reach = Math.hypot(at.x, at.y);
    const scale = reach > 1 ? 1 / reach : 1;
    stick.x = at.x * scale;
    stick.y = at.y * scale;
    drive.follow = at.follow;
    drive.keyExit = at.exit;
    drive.keyChange = at.change;
    if (reach > STICK_DEADZONE) markPushed("keys");
  }, [get, time]);
}

/** The drive's two hooks round every step, and its frame. */
function Steps({ readKeys }: { readKeys?: () => void }) {
  useBeforePhysicsStep(() => {
    readKeys?.();
    beforeStep();
  });
  useAfterPhysicsStep(() => {
    afterStep();
  });
  // After the physics has stepped this frame: the car drawn between its
  // last two steps.
  useFrame((_, delta) => frame(delta), -4);
  // The arrow keys and Space are the car's while it drives: the page must
  // not scroll, nor a focused button be pressed, under them. (drei's
  // listeners are passive and cannot stop that.)
  React.useEffect(() => {
    // Only where there are keys to hold (not in a test with none).
    if (!readKeys) return;
    const hold = (event: KeyboardEvent) => {
      if (!useStickHud.getState().active) return;
      if (/^(Arrow(Up|Down|Left|Right)| )$/.test(event.key)) {
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", hold);
    return () => window.removeEventListener("keydown", hold);
  }, [readKeys]);
  return null;
}

/** The drive's steps with the keys read before each (in `<BoardKeys>`). */
function KeyedSteps() {
  return <Steps readKeys={useKeys()} />;
}

export function BoardPhysics({
  challenge,
  driven,
  bodiesKey,
  driving,
  keys = true,
}: {
  challenge: BoardChallenge | null;
  driven: BoardCarId;
  /** Read the keyboard (inside `<BoardKeys>`). Off, only the stick drives. */
  keys?: boolean;
  /** Changes when the task's cars change (a new task, a new parking layout). */
  bodiesKey: string;
  /** The table is the learner's to drive (painted, the drive on). */
  driving: React.RefObject<boolean>;
}) {
  // Held still whenever the drive is: no drive on, a sheet over the table,
  // the opening turn round the car, or the board not yet on screen.
  const speed = React.useCallback(
    () => (driving.current && stepping() ? 1 : 0),
    [driving],
  );
  return (
    <SteppedPhysics
      speed={speed}
      maxSteps={6}
      gravity={[0, 0, 0]}
      colliders={false}
    >
      <Scenery />
      {challenge && (
        <Cars key={bodiesKey} challenge={challenge} driven={driven} />
      )}
      {keys ? <KeyedSteps /> : <Steps />}
    </SteppedPhysics>
  );
}
