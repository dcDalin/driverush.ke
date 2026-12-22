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
 * Vehicles keep the car park's rules (owner, 2026-12-19: "lorries not
 * allowed on the other parking, cars then get positioned inside the
 * bay"): a vehicle put in a painted bay stands squarely in it, nose in
 * (`bayAt`); an angle bay takes cars only, never a van or a lorry
 * (`isBig`), which park in the flush boxes on the two-way road; and on the
 * bay rows a vehicle stands in a bay or not at all, never on the bare
 * corners at the ends of a row or across the lines (`parkingFault`).
 *
 * Footprints are boxes turned to the piece's heading (a compass bearing:
 * forward is (sin h, -cos h)), tested on their edge directions (separating
 * axes). A vehicle's is its model's real size (`@workspace/board-core/cars`):
 * a lorry takes up a lorry's room.
 */
import { CAR } from "@workspace/board-core/car";
import { type BoardCarId, isBig, sizeOf } from "@workspace/board-core/cars";
import {
  bayAt,
  lanePoint,
  onBayRows,
  onTarmac,
  type ParkingBay,
  parkingBays,
  reserves,
} from "@workspace/board-core/full-board";
import {
  laneBearing,
  locate,
  RING_LANE_W,
  RING_OUTER_R,
} from "@workspace/board-core/geometry";
import { network } from "@workspace/board-core/network";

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

/** Why a piece cannot stand somewhere, as a refusal says it. */
export type PlaceFault = "off_road" | "not_a_bay" | "too_big";

const parks = (kind: PieceKind | "driven") =>
  kind === "driven" || isVehicle(kind);

/** The bays of `bay`'s kind within reach of `pose`, nearest first, `bay` first. */
function parkingBaysNear(bay: ParkingBay, pose: Pose2): ParkingBay[] {
  return parkingBays()
    .filter(
      (b) =>
        b.kind === bay.kind &&
        Math.hypot(b.pose.x - pose.x, b.pose.z - pose.z) <= BAY_REACH,
    )
    .sort(
      (a, b) =>
        Number(b === bay) - Number(a === bay) ||
        Math.hypot(a.pose.x - pose.x, a.pose.z - pose.z) -
          Math.hypot(b.pose.x - pose.x, b.pose.z - pose.z),
    );
}

/** How far a vehicle dropped in a taken bay may go to a free one, metres. */
const BAY_REACH = 12;

/** How near a bay's own pose a vehicle in it must stand. */
const SQUARE = { metres: 0.3, radians: 0.05 } as const;

function squareIn(bay: ParkingBay, pose: Pose2): boolean {
  const turn = Math.abs(
    Math.atan2(
      Math.sin(pose.heading - bay.pose.heading),
      Math.cos(pose.heading - bay.pose.heading),
    ),
  );
  return (
    Math.hypot(pose.x - bay.pose.x, pose.z - bay.pose.z) <= SQUARE.metres &&
    turn <= SQUARE.radians
  );
}

/**
 * The car park's rules for a vehicle standing at `box`: in a bay it stands
 * squarely, and an angle bay takes no van or lorry; out of a bay none of
 * it is on the bay rows. Null when it may stand there; anything that is
 * not a vehicle may.
 */
export function parkingFault(
  kind: PieceKind | "driven",
  model: BoardCarId | null | undefined,
  box: Box,
): Exclude<PlaceFault, "off_road"> | null {
  if (!parks(kind)) return null;
  const bay = bayAt(box.x, box.z);
  if (bay) {
    if (
      bay.kind === "angle" &&
      kind !== "driven" &&
      isBig(model ?? undefined)
    ) {
      return "too_big";
    }
    if (squareIn(bay, box)) return null;
    // Off its bay's pose: only a vehicle on the road beside a flush box
    // (a lane edge) may stand over one.
    if (bay.kind === "angle") return "not_a_bay";
  }
  return corners(box).some(([x, z]) => onBayRows(x, z)) ? "not_a_bay" : null;
}

/** Why a piece may not stand at `box`, if it may not (the road, the bays). */
export function placeFault(
  kind: PieceKind | "driven",
  model: BoardCarId | null | undefined,
  box: Box,
): PlaceFault | null {
  if (!onRoad(kind, box)) return "off_road";
  return parkingFault(kind, model, box);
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
  // Dropped in a bay: it parks in that bay, else the nearest free bay of
  // the same kind, squarely, nose in (the way it was held does not count).
  const bay = isVehicle(kind) ? bayAt(pose.x, pose.z) : null;
  if (!bay && !onRoad(kind, { ...pose, ...size })) return null;
  if (bay) {
    if (bay.kind === "angle" && isBig(model ?? undefined)) return null;
    const free = parkingBaysNear(bay, pose).find(
      (b) => inTheWay(board, { ...b.pose, ...size }, except, car) === null,
    );
    return free ? { ...free.pose } : null;
  }
  if (isVehicle(kind) && parkingFault(kind, model, { ...pose, ...size })) {
    return null;
  }
  const fx = Math.sin(pose.heading);
  const fz = -Math.cos(pose.heading);
  const vehicle = isVehicle(kind);
  const fits = (along: number, across: number): Pose2 | null => {
    const slid = {
      x: pose.x + fx * along + -fz * across,
      z: pose.z + fz * along + fx * across,
      heading: pose.heading,
    };
    // A vehicle slid for room stays in a lane, facing that lane's traffic:
    // slid into the next lane it is that lane's car, never one parked
    // against the traffic across the line.
    const at = vehicle && across !== 0 ? inLane(kind, slid) : slid;
    if (!onBoard(at.x, at.z) || placeFault(kind, model, { ...at, ...size })) {
      return null;
    }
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
 * Why `freeSpot` found no place for a piece asked for at `pose`: the road,
 * the car park's rules, or nothing free near it.
 */
export function whyNoSpot(
  kind: PieceKind | "driven",
  model: BoardCarId | null | undefined,
  pose: Pose2,
): PlaceFault | "in_the_way" {
  const size = kind === "driven" ? DRIVEN : footprint(kind, model);
  const bay = parks(kind) ? bayAt(pose.x, pose.z) : null;
  if (!bay && !onRoad(kind, { ...pose, ...size })) return "off_road";
  if (bay) {
    return bay.kind === "angle" &&
      kind !== "driven" &&
      isBig(model ?? undefined)
      ? "too_big"
      : "in_the_way";
  }
  return parkingFault(kind, model, { ...pose, ...size }) ?? "in_the_way";
}

/**
 * Why the op may not stand something where it asks (`placeFault`): off
 * the road, or against the car park's rules. A piece put down, moved or
 * changed into something bigger, or the start.
 */
export function opPlaceFault(board: BoardState, op: Op): PlaceFault | null {
  // Off the board altogether is `applyOp`'s to say.
  if ("pose" in op && op.pose && !onBoard(op.pose.x, op.pose.z)) return null;
  switch (op.type) {
    case "piece.add":
      return placeFault(op.kind, op.model, {
        ...op.pose,
        ...footprint(op.kind, op.model),
      });
    case "piece.move": {
      const piece = board.pieces.find((p) => p.id === op.id);
      return piece
        ? placeFault(piece.kind, piece.model, {
            ...op.pose,
            ...pieceSize(piece),
          })
        : null;
    }
    case "piece.set": {
      const piece = board.pieces.find((p) => p.id === op.id);
      if (!piece || (op.kind === undefined && op.model === undefined)) {
        return null;
      }
      const kind = op.kind ?? piece.kind;
      const model = op.model ?? piece.model;
      return placeFault(kind, model, {
        ...piece.pose,
        ...footprint(kind, model),
      });
    }
    case "start.set":
      return op.pose === null
        ? null
        : placeFault("driven", null, { ...op.pose, ...DRIVEN });
    case "finish.set":
      return op.point !== null && !pointOnRoad(op.point.x, op.point.z)
        ? "off_road"
        : null;
    default:
      return null;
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
  return laneAt(x, z)?.heading ?? 0;
}

/**
 * The lane a point is in, as the middle of that lane beside the point and
 * the way its traffic goes: an arm's lane, the roundabout's lane (round it
 * clockwise, Kenya keeping left), or a lane of the two-way road, the street
 * or the car park's aisle. Null off the road.
 */
export function laneAt(x: number, z: number): Pose2 | null {
  const where = locate(x, z);
  if (where.kind === "arm") {
    const middle = lanePoint(where.arm, where.side, where.lane, where.along);
    return { ...middle, heading: laneBearing(where.arm, where.side) };
  }
  if (where.kind === "ring") {
    const r = RING_OUTER_R - (where.lane - 0.5) * RING_LANE_W;
    return {
      x: Math.sin(where.bearing) * r,
      z: -Math.cos(where.bearing) * r,
      heading: where.bearing + Math.PI / 2,
    };
  }
  if (where.kind === "road") {
    // the nearest of the road's own lanes, its middle line beside the point
    let best: Pose2 | null = null;
    let gap = Infinity;
    for (const lane of network().roadLanes) {
      const fx = Math.sin(lane.heading);
      const fz = -Math.cos(lane.heading);
      const t = Math.max(
        0,
        Math.min(lane.length, (x - lane.a.x) * fx + (z - lane.a.z) * fz),
      );
      const px = lane.a.x + fx * t;
      const pz = lane.a.z + fz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < gap) {
        gap = d;
        best = { x: px, z: pz, heading: lane.heading };
      }
    }
    return best;
  }
  return null;
}

/**
 * Where a vehicle put down at `pose` stands by the road's rules: in the
 * middle of its lane and facing the way that lane's traffic goes, wherever
 * it was held (owner, 2026-12-21: a car moved to the other side of the
 * road turns round with it). A bay is left to `freeSpot`, which parks it
 * squarely; anything else stays where it was put, facing the lane.
 */
export function inLane(kind: PieceKind | "driven", pose: Pose2): Pose2 {
  const lane = laneAt(pose.x, pose.z);
  if (!lane) return pose;
  const vehicle = kind === "driven" || isVehicle(kind);
  if (!vehicle || bayAt(pose.x, pose.z) || onBayRows(pose.x, pose.z)) {
    return { ...pose, heading: lane.heading };
  }
  return lane;
}

/** What stands in a lane and blocks it: a wreck, a breakdown, roadworks. */
const BLOCKS: readonly PieceKind[] = [
  "flipped-car",
  "broken-down",
  "triangle",
  "cone",
];
/** How far ahead an obstruction is being passed, metres: pulling out for it. */
const PASS_AHEAD = 25;
/** How far past it the car may still be getting back in, metres. */
const PASS_BEHIND = 8;
/** Beside the car's way by no more than this, metres: about a lane and a half. */
const PASS_ACROSS = 6;
/** The obstruction's lane goes about the car's way: within this, radians. */
const PASS_TURN = Math.PI / 3;

/**
 * Is the driven car going round something that blocks its lane: an
 * upside-down car, a broken-down one, its triangle or cones, standing in a
 * lane that goes the car's way, from a little before it until the car is
 * back in past it? The referee then lets it cross a continuous line and
 * use the other side's lane (`RoadOptions.passing`, the Highway Code's
 * stationary obstruction). Something in the lane coming the other way is
 * not the car's to pass.
 */
export function passingObstruction(
  car: Pose2,
  pieces: readonly Piece[],
): boolean {
  const fx = Math.sin(car.heading);
  const fz = -Math.cos(car.heading);
  return pieces.some((piece) => {
    if (!BLOCKS.includes(piece.kind)) return false;
    const dx = piece.pose.x - car.x;
    const dz = piece.pose.z - car.z;
    const along = dx * fx + dz * fz;
    const across = Math.abs(dx * -fz + dz * fx);
    const half = pieceSize(piece).length / 2;
    if (along > PASS_AHEAD || along < -(PASS_BEHIND + half)) return false;
    if (across > PASS_ACROSS) return false;
    const lane = laneAt(piece.pose.x, piece.pose.z);
    if (!lane) return false;
    const turn = Math.abs(
      Math.atan2(
        Math.sin(lane.heading - car.heading),
        Math.cos(lane.heading - car.heading),
      ),
    );
    return turn < PASS_TURN;
  });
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
