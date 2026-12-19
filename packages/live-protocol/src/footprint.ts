/**
 * How much of the board a piece takes up, and the rule that two things
 * never stand in the same place: a piece is not put down, moved or changed
 * onto another piece or onto the driven car (`inTheWay`, asked by `serve`
 * before an op is made). A screen asks `freeSpot` first, so a piece dropped
 * where something stands lands in the nearest room along the lane instead
 * of being refused.
 *
 * Pieces go on the road only (owner, 2026-12-19: "only allowed to drop
 * on the roads and not the green parts"): every corner of a piece's
 * footprint on tarmac and off the green strips down the middle
 * (`onRoad`); a pedestrian may also wait on the verge beside it. A piece
 * asked for off the road is refused, never slid onto it.
 *
 * Footprints are boxes turned to the piece's heading (a compass bearing:
 * forward is (sin h, -cos h)), tested on their edge directions (separating
 * axes). A vehicle's is its model's real size (`@workspace/board-core/cars`):
 * a lorry takes up a lorry's room.
 */
import { CAR } from "@workspace/board-core/car";
import { type BoardCarId, sizeOf } from "@workspace/board-core/cars";
import { onTarmac, reserves } from "@workspace/board-core/full-board";
import { laneBearing, locate } from "@workspace/board-core/geometry";

import {
  type BoardState,
  DEFAULT_MODEL,
  onBoard,
  type Op,
  type Piece,
  type PieceKind,
  type Pose2,
} from "./board";

export const VEHICLE_KINDS: readonly PieceKind[] = [
  "car",
  "flipped-car",
  "broken-down",
];

export const isVehicle = (kind: PieceKind) => VEHICLE_KINDS.includes(kind);

export { CAR_MODELS, DEFAULT_MODEL } from "./board";

export type Size = { length: number; width: number };

/** The small pieces' sizes, metres; a vehicle's comes from its model. */
const SMALL: Record<
  Exclude<PieceKind, "car" | "flipped-car" | "broken-down">,
  Size
> = {
  triangle: { length: 0.9, width: 0.9 },
  cone: { length: 0.7, width: 0.7 },
  pedestrian: { length: 0.8, width: 0.8 },
};

/** A piece's size on the board. */
export function footprint(kind: PieceKind, model?: BoardCarId | null): Size {
  if (kind === "car" || kind === "flipped-car" || kind === "broken-down") {
    const size = sizeOf(model ?? DEFAULT_MODEL);
    return { length: size.length, width: size.width };
  }
  return SMALL[kind];
}

export const pieceSize = (piece: Pick<Piece, "kind" | "model">) =>
  footprint(piece.kind, piece.model);

/** The driven car's room: a car's (the class drives the school's car). */
export const DRIVEN: Size = { length: CAR.length, width: CAR.width };

/**
 * The room kept round a piece put down: enough to see daylight between two
 * parked cars, as on a street.
 */
export const GAP = 0.3;

export type Box = Pose2 & Size;

function corners(b: Box): [number, number][] {
  const fx = Math.sin(b.heading);
  const fz = -Math.cos(b.heading);
  const sx = Math.cos(b.heading);
  const sz = Math.sin(b.heading);
  const l = b.length / 2;
  const w = b.width / 2;
  return [
    [b.x + fx * l + sx * w, b.z + fz * l + sz * w],
    [b.x + fx * l - sx * w, b.z + fz * l - sz * w],
    [b.x - fx * l - sx * w, b.z - fz * l - sz * w],
    [b.x - fx * l + sx * w, b.z - fz * l + sz * w],
  ];
}

function apart(
  a: [number, number][],
  b: [number, number][],
  ax: number,
  az: number,
) {
  let aMin = Infinity;
  let aMax = -Infinity;
  let bMin = Infinity;
  let bMax = -Infinity;
  for (const [x, z] of a) {
    const d = x * ax + z * az;
    aMin = Math.min(aMin, d);
    aMax = Math.max(aMax, d);
  }
  for (const [x, z] of b) {
    const d = x * ax + z * az;
    bMin = Math.min(bMin, d);
    bMax = Math.max(bMax, d);
  }
  return aMax < bMin || bMax < aMin;
}

/** Two turned boxes overlap, or come within `gap` of each other. */
export function boxesTouch(a: Box, b: Box, gap = 0): boolean {
  const ga = { ...a, length: a.length + gap, width: a.width + gap };
  const reach = (a.length + b.length + a.width + b.width) / 2 + gap;
  if (Math.abs(a.x - b.x) > reach || Math.abs(a.z - b.z) > reach) return false;
  const ca = corners(ga);
  const cb = corners(b);
  for (const h of [a.heading, b.heading]) {
    if (apart(ca, cb, Math.sin(h), -Math.cos(h))) return false;
    if (apart(ca, cb, Math.cos(h), Math.sin(h))) return false;
  }
  return true;
}

/**
 * What stands where `box` would go, if anything: a piece (not `except`,
 * the one being moved), or the driven car at `car`.
 */
export function inTheWay(
  board: Pick<BoardState, "pieces">,
  box: Box,
  except: string | null = null,
  car: Pose2 | null = null,
): Piece | "car" | null {
  for (const piece of board.pieces) {
    if (piece.id === except) continue;
    if (boxesTouch(box, { ...piece.pose, ...pieceSize(piece) }, GAP)) {
      return piece;
    }
  }
  if (car && boxesTouch(box, { ...car, ...DRIVEN }, GAP)) return "car";
  return null;
}

/** A corner may lie this far over the road's edge (a wheel on the kerb). */
const KERB_SLACK = 0.25;
/** How far from the road a pedestrian may wait, metres (the verge). */
const VERGE = 3;

const RESERVES = reserves();

function onReserve(x: number, z: number): boolean {
  return RESERVES.some(
    (r) =>
      x > r.x0 + KERB_SLACK &&
      x < r.x1 - KERB_SLACK &&
      z > r.z0 + KERB_SLACK &&
      z < r.z1 - KERB_SLACK,
  );
}

/** A point on the road: on tarmac, off the green strips. */
export function pointOnRoad(x: number, z: number): boolean {
  return onTarmac(x, z) && !onReserve(x, z);
}

/**
 * The piece would stand on the road: all of it on tarmac and none of it
 * on the green strips; a pedestrian anywhere within `VERGE` of the road.
 */
export function onRoad(kind: PieceKind | "driven", box: Box): boolean {
  if (kind === "pedestrian") return onTarmac(box.x, box.z, VERGE);
  return corners(box).every(
    ([x, z]) => onTarmac(x, z, KERB_SLACK) && !onReserve(x, z),
  );
}

/** How far a dropped piece may be slid to find room, metres. */
const REACH = 14;
const STEP = 0.5;

/**
 * Where a piece asked for at `pose` can stand: there if there is room,
 * otherwise the nearest place on the road along its lane (forward or
 * back), then beside it; null if there is no room within `REACH`, or if
 * `pose` itself is off the road (a drop on the grass is refused, not slid).
 */
export function freeSpot(
  board: Pick<BoardState, "pieces">,
  kind: PieceKind,
  model: BoardCarId | null | undefined,
  pose: Pose2,
  except: string | null = null,
  car: Pose2 | null = null,
): Pose2 | null {
  const size = footprint(kind, model);
  if (!onRoad(kind, { ...pose, ...size })) return null;
  const fx = Math.sin(pose.heading);
  const fz = -Math.cos(pose.heading);
  const fits = (along: number, across: number): Pose2 | null => {
    const at = {
      x: pose.x + fx * along + -fz * across,
      z: pose.z + fz * along + fx * across,
      heading: pose.heading,
    };
    if (!onBoard(at.x, at.z) || !onRoad(kind, { ...at, ...size })) return null;
    return inTheWay(board, { ...at, ...size }, except, car) ? null : at;
  };
  // Along the lane first: a car slid back behind the one in front of it.
  for (let d = 0; d <= REACH; d += STEP) {
    const spot = fits(d, 0) ?? (d > 0 ? fits(-d, 0) : null);
    if (spot) return spot;
  }
  for (let across = STEP; across <= REACH / 2; across += STEP) {
    for (let d = 0; d <= REACH; d += STEP * 2) {
      const spot =
        fits(d, across) ??
        fits(d, -across) ??
        (d > 0 ? (fits(-d, across) ?? fits(-d, -across)) : null);
      if (spot) return spot;
    }
  }
  return null;
}

/**
 * The op would put something off the road (`onRoad`): a piece put down,
 * moved or changed into something bigger, or the start.
 */
export function opOffRoad(board: BoardState, op: Op): boolean {
  // Off the board altogether is `applyOp`'s to say.
  if ("pose" in op && op.pose && !onBoard(op.pose.x, op.pose.z)) return false;
  switch (op.type) {
    case "piece.add":
      return !onRoad(op.kind, { ...op.pose, ...footprint(op.kind, op.model) });
    case "piece.move": {
      const piece = board.pieces.find((p) => p.id === op.id);
      return piece
        ? !onRoad(piece.kind, { ...op.pose, ...pieceSize(piece) })
        : false;
    }
    case "piece.set": {
      const piece = board.pieces.find((p) => p.id === op.id);
      if (!piece || (op.kind === undefined && op.model === undefined)) {
        return false;
      }
      const kind = op.kind ?? piece.kind;
      return !onRoad(kind, {
        ...piece.pose,
        ...footprint(kind, op.model ?? piece.model),
      });
    }
    case "start.set":
      return op.pose !== null && !onRoad("driven", { ...op.pose, ...DRIVEN });
    case "finish.set":
      return op.point !== null && !pointOnRoad(op.point.x, op.point.z);
    default:
      return false;
  }
}

/**
 * The op would stand something where something already is: a piece put
 * down, moved or made bigger (a car changed into a lorry) onto another, or
 * onto the driven car. Ops on things that are not there pass, for
 * `applyOp` to refuse as it does.
 */
export function opInTheWay(
  board: BoardState,
  op: Op,
  car: Pose2 | null,
): boolean {
  switch (op.type) {
    case "piece.add":
      return (
        inTheWay(
          board,
          { ...op.pose, ...footprint(op.kind, op.model) },
          null,
          car,
        ) !== null
      );
    case "piece.move": {
      const piece = board.pieces.find((p) => p.id === op.id);
      if (!piece) return false;
      return (
        inTheWay(board, { ...op.pose, ...pieceSize(piece) }, piece.id, car) !==
        null
      );
    }
    case "piece.set": {
      const piece = board.pieces.find((p) => p.id === op.id);
      if (!piece || (op.kind === undefined && op.model === undefined)) {
        return false;
      }
      const size = footprint(op.kind ?? piece.kind, op.model ?? piece.model);
      const was = pieceSize(piece);
      // No bigger than it was (turned over, broken down): it fits.
      if (size.length <= was.length && size.width <= was.width) return false;
      return (
        inTheWay(board, { ...piece.pose, ...size }, piece.id, car) !== null
      );
    }
    case "start.set":
      // The school car is parked on the start: room for a car there.
      return (
        op.pose !== null &&
        inTheWay(board, { ...op.pose, ...DRIVEN }, null, null) !== null
      );
    default:
      return false;
  }
}

/** The finish line across the road, metres: as long as two lanes. */
export const FINISH_LINE = { width: 7, depth: 1.1 } as const;

/** How near the finish a tap picks it, metres. */
export const FINISH_REACH = 2.5;

/** The way the road runs at a point (its lane, or round the ring). */
export function headingAt(x: number, z: number): number {
  const where = locate(x, z);
  if (where.kind === "arm") return laneBearing(where.arm, where.side);
  if (where.kind === "ring") return where.bearing + Math.PI / 2;
  return 0;
}

/**
 * The car is at the finish: its middle on the line, or within a car's
 * half width of its ends, and no more than 1.5 m before or past it (the
 * pose comes 20 times a second, so a car at speed is still seen there).
 */
export function atFinish(
  car: { x: number; z: number },
  finish: { x: number; z: number },
): boolean {
  return boxesTouch(
    {
      x: finish.x,
      z: finish.z,
      heading: headingAt(finish.x, finish.z),
      length: 3,
      width: FINISH_LINE.width + DRIVEN.width,
    },
    { x: car.x, z: car.z, heading: 0, length: 0.1, width: 0.1 },
  );
}
