/**
 * How much of the board a piece takes up, and the rule that two things
 * never stand in the same place: a piece is not put down, moved or changed
 * onto another piece or onto the driven car (`inTheWay`, asked by `serve`
 * before an op is made). A screen asks `freeSpot` first, so a piece dropped
 * where something stands lands in the nearest room along the lane instead
 * of being refused.
 *
 * Footprints are boxes turned to the piece's heading (a compass bearing:
 * forward is (sin h, -cos h)), tested on their edge directions (separating
 * axes). A vehicle's is its model's real size (`@workspace/board-core/cars`):
 * a lorry takes up a lorry's room.
 */
import { CAR } from "@workspace/board-core/car";
import { type BoardCarId, sizeOf } from "@workspace/board-core/cars";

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

/** How far a dropped piece may be slid to find room, metres. */
const REACH = 14;
const STEP = 0.5;

/**
 * Where a piece asked for at `pose` can stand: there if there is room,
 * otherwise the nearest place along its lane (forward or back), then
 * beside it; null if there is no room within `REACH`.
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
  const fx = Math.sin(pose.heading);
  const fz = -Math.cos(pose.heading);
  const fits = (along: number, across: number): Pose2 | null => {
    const at = {
      x: pose.x + fx * along + -fz * across,
      z: pose.z + fz * along + fx * across,
      heading: pose.heading,
    };
    if (!onBoard(at.x, at.z)) return null;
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
    default:
      return false;
  }
}
