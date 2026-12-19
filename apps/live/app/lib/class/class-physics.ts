/**
 * A class's drive with real bodies: the driver's screen runs the board's
 * own physics (`@workspace/board-3d/physics`, Rapier, the main site's free
 * drive), so kerbs, the central reserve, the island and the frame are
 * solid, and so is every piece on the board. A car or a cone the driven car
 * hits is shoved, as heavy as it is (a lorry barely moves, a cone flies);
 * a person, a car on its roof and a locked piece stand fast.
 *
 * The board stays the class's: each step the world takes on pieces put
 * down, taken off or moved by someone else (`syncPieces`), and what the
 * car shoved is sent with its pose for everyone (`moved`), so every screen
 * ends with the same board.
 */
import {
  addStanding,
  boardCarStep,
  createDrive,
  freePhysics,
  headingOfBody,
  OTHER_DAMPING,
  type Physics,
  readStep,
  resetPhysics,
  setRapier,
  type Standing,
} from "@workspace/board-3d/physics";
import type { CarInput, CarState } from "@workspace/board-core/car";
import type { BoardCarId } from "@workspace/board-core/cars";
import type { Contact } from "@workspace/board-core/contact";
import type { Piece, Pose2 } from "@workspace/live-protocol/board";
import { DEFAULT_MODEL, pieceSize } from "@workspace/live-protocol/footprint";
import type { Pushed } from "@workspace/live-protocol/room";

/** One physics step, seconds: the board's (`physics.ts`). */
export const STEP = 1 / 60;

/** How heavy each vehicle is for its size, a car's being 1. */
const WEIGHT: Partial<Record<BoardCarId, number>> = {
  pickup: 1.3,
  van: 1.5,
  lorry: 3.5,
};

/** Small pieces: round, light, and quick to come to rest. */
const SMALL = {
  cone: { radius: 0.3, density: 0.06, damping: 3 },
  triangle: { radius: 0.4, density: 0.04, damping: 4 },
  pedestrian: { radius: 0.35, density: 1, damping: 0 },
} as const;

/** Slower than this a shoved piece has come to rest (m/s, rad/s). */
const AT_REST = 0.05;
/**
 * After a shove the piece is the driver's for this long: the board's copy
 * coming back (sent a moment ago) never pulls it back to an older place.
 */
const MINE_FOR = 1500;
/** Further than this from the board's copy, someone else moved the piece. */
const MOVED_BY_HAND = 0.3;

type Body = Physics["player"];

type Held = {
  body: Body;
  /** What it was built as: rebuilt when that changes. */
  key: string;
  index: number;
  /** When the car last shoved it. */
  pushedAt: number;
  /** The pose last sent for it. */
  sent: Pose2 | null;
  moving: boolean;
};

export type ClassDrive = {
  physics: Physics;
  held: Map<string, Held>;
  byIndex: Map<number, string>;
  next: number;
  /** The pieces this sync was made from: unchanged, nothing to do. */
  synced: readonly Piece[] | null;
};

let loading: Promise<void> | null = null;

/** Rapier's WebAssembly, fetched once, the first time someone drives. */
export function loadClassPhysics(): Promise<void> {
  loading ??= import("@dimforge/rapier3d-compat").then(async (rapier) => {
    await rapier.init();
    setRapier(rapier);
  });
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

const keyOf = (piece: Piece) =>
  `${piece.kind}:${piece.model ?? DEFAULT_MODEL}:${piece.locked}`;

/** A piece as a body: how big, how heavy, and whether a car can move it. */
export function standingOf(piece: Piece, index: number): Standing {
  const { x, z, heading } = piece.pose;
  const tag = { kind: "car" as const, index };
  if (
    piece.kind === "car" ||
    piece.kind === "broken-down" ||
    piece.kind === "flipped-car"
  ) {
    const fixed = piece.locked || piece.kind === "flipped-car";
    const size = pieceSize(piece);
    return {
      tag: fixed ? { kind: "block", index } : tag,
      x,
      z,
      heading,
      shape: { size: { ...size, wheelbase: size.length * 0.6, height: 1.5 } },
      fixed,
      damping: OTHER_DAMPING,
      density: WEIGHT[piece.model ?? DEFAULT_MODEL] ?? 1,
    };
  }
  const small = SMALL[piece.kind];
  const fixed = piece.locked || piece.kind === "pedestrian";
  return {
    tag: fixed ? { kind: "block", index } : tag,
    x,
    z,
    heading,
    shape: { radius: small.radius },
    fixed,
    damping: small.damping,
    density: small.density,
  };
}

/** The table, the car on `car`, and the board's pieces. */
export function startDrive(
  car: CarState,
  pieces: readonly Piece[],
): ClassDrive {
  const physics = createDrive(car, "saloon", []);
  // A car bumps and is called; the drive goes on (the class decides).
  physics.crashes = false;
  const drive: ClassDrive = {
    physics,
    held: new Map(),
    byIndex: new Map(),
    next: 0,
    synced: null,
  };
  syncPieces(drive, pieces, 0);
  return drive;
}

export function endDrive(drive: ClassDrive | null): void {
  if (drive) freePhysics(drive.physics);
}

/** Puts the car on `car`, at rest: the referee's "back" or "place". */
export function placeCar(drive: ClassDrive, car: CarState): void {
  resetPhysics(drive.physics, car, []);
}

function drop(drive: ClassDrive, id: string, held: Held) {
  drive.physics.world.removeRigidBody(held.body);
  drive.byIndex.delete(held.index);
  drive.held.delete(id);
}

/**
 * The world takes on the board: new pieces stand, gone ones go, a piece
 * someone else moved is put where they put it.
 */
export function syncPieces(
  drive: ClassDrive,
  pieces: readonly Piece[],
  now: number,
): void {
  const { world } = drive.physics;
  if (pieces !== drive.synced) {
    const ids = new Set(pieces.map((p) => p.id));
    for (const [id, held] of drive.held) {
      if (!ids.has(id)) drop(drive, id, held);
    }
  }
  for (const piece of pieces) {
    let held = drive.held.get(piece.id);
    if (held && held.key !== keyOf(piece)) {
      drop(drive, piece.id, held);
      held = undefined;
    }
    if (!held) {
      const index = (drive.next += 1);
      const body = addStanding(world, standingOf(piece, index));
      drive.held.set(piece.id, {
        body,
        key: keyOf(piece),
        index,
        pushedAt: -Infinity,
        sent: null,
        moving: false,
      });
      drive.byIndex.set(index, piece.id);
      continue;
    }
    if (held.moving || now - held.pushedAt < MINE_FOR) continue;
    const at = held.body.translation();
    const turned = Math.abs(
      Math.atan2(
        Math.sin(headingOfBody(held.body) - piece.pose.heading),
        Math.cos(headingOfBody(held.body) - piece.pose.heading),
      ),
    );
    if (
      Math.hypot(at.x - piece.pose.x, at.z - piece.pose.z) > MOVED_BY_HAND ||
      turned > 0.1
    ) {
      held.body.setTranslation(
        { x: piece.pose.x, y: at.y, z: piece.pose.z },
        true,
      );
      held.body.setRotation(
        {
          x: 0,
          y: Math.sin(-piece.pose.heading / 2),
          z: 0,
          w: Math.cos(-piece.pose.heading / 2),
        },
        true,
      );
      held.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      held.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }
  drive.synced = pieces;
}

export type Stepped = {
  /** Pieces the car newly touched. */
  hits: string[];
  /** The scenery it touched (kerbs and the like), for the referee. */
  contacts: Contact[];
  /** How hard the latest hit was, 0 to 1. */
  impact: number;
};

/** One step: the car's handling, the world, and what it touched. */
export function stepDrive(
  drive: ClassDrive,
  car: CarState,
  input: CarInput,
  now: number,
): Stepped {
  const { physics } = drive;
  boardCarStep(physics, input);
  physics.world.step();
  readStep(physics, car, input);
  const hits: string[] = [];
  for (const index of physics.hits) {
    const id = drive.byIndex.get(index);
    if (id) hits.push(id);
  }
  for (const held of drive.held.values()) {
    if (!held.body.isDynamic()) continue;
    const v = held.body.linvel();
    const spin = Math.abs(held.body.angvel().y);
    const moving = Math.hypot(v.x, v.z) > AT_REST || spin > AT_REST;
    if (moving) held.pushedAt = now;
    held.moving = moving;
  }
  return {
    hits,
    contacts: physics.contacts.filter((c) => c !== "car" && c !== "block"),
    impact: physics.impact,
  };
}

/**
 * Where the shoved pieces are now, those that moved since they were last
 * sent (and once more where they came to rest): sent with the car's pose.
 */
export function moved(drive: ClassDrive): Pushed[] {
  const out: Pushed[] = [];
  for (const [id, held] of drive.held) {
    if (!held.body.isDynamic()) continue;
    const at = held.body.translation();
    const pose = { x: at.x, z: at.z, heading: headingOfBody(held.body) };
    const last = held.sent;
    if (
      last &&
      Math.hypot(pose.x - last.x, pose.z - last.z) < 0.02 &&
      Math.abs(pose.heading - last.heading) < 0.01
    ) {
      continue;
    }
    // Never sent and never shoved: where it was put, nothing to say.
    if (!last && held.pushedAt === -Infinity) continue;
    held.sent = pose;
    out.push({ id, pose });
  }
  return out;
}

/** The shoved pieces' poses as they are this frame, for this screen to draw. */
export function shovedPoses(
  drive: ClassDrive,
  now: number,
): Record<string, Pose2> {
  const out: Record<string, Pose2> = {};
  for (const [id, held] of drive.held) {
    if (now - held.pushedAt > MINE_FOR) continue;
    const at = held.body.translation();
    out[id] = { x: at.x, z: at.z, heading: headingOfBody(held.body) };
  }
  return out;
}
