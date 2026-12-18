/**
 * Planning a route on the Model Town Board, move by move, for
 * `<RoutePlan demo="...">` (the board course's lessons, owner 2026-12-04).
 * The examiner names a start and an end; the learner picks the moves that
 * make the way: a lane option onto the roundabout, a turn into a road, a
 * gap in the central reserve, a bay. No React, so it can be tested.
 *
 * The moves offered at each point are the board's own (`network.ts`): every
 * decision the lane network lets a car make from there, before the next one.
 * Which lane the car is in is left to the lane lessons; a move here is the
 * way through the board (`shapeOf`), as the drive levels judge it.
 *
 * Judged as the drive levels judge (`ways.ts`): every correct way passes;
 * one clearly longer than the rules' answer passes a star down; through the
 * parking when another way is open is wrong (Rule 3); anything else never
 * reaches the green box by a correct way.
 */
import {
  armForTurn,
  type ArmId,
  ARMS,
  type Turn,
  type Vec,
} from "@workspace/board-core/geometry";
import {
  type Maneuver,
  type NetEdge,
  network,
  type Road,
  roadName,
  type RouteStep,
} from "@workspace/board-core/network";
import { demoWays, routeDemoById } from "@workspace/board-core/route-demos";
import { shapeOf, type WayKind } from "@workspace/board-core/ways";

/** The moves that make a way different (as `ways.ts`, less the exit). */
const DECISIONS: ReadonlySet<Maneuver> = new Set<Maneuver>([
  "hold_lane",
  "turn_left",
  "turn_right",
  "u_turn",
  "park_forward",
  "park_reverse",
  "leave_forward",
  "leave_reverse",
]);

const isDecision = (e: NetEdge) => DECISIONS.has(e.maneuver);

/** A move's key: its way through the board, whatever the lane. */
export const moveKey = (e: NetEdge): string => shapeOf([e]);

const RANK: Record<WayKind, number> = {
  answer: 0,
  also: 1,
  longer: 2,
  wrong_parking: 3,
};

/** One correct (or parking) way, as the moves that make it. */
export type PlanWay = {
  kind: WayKind;
  moves: string[];
  points: Vec[];
  /** Its edges, so a move picked along it is drawn where it really goes. */
  edges: NetEdge[];
};

export type BoardPlan = {
  demo: string;
  /** What the examiner says. */
  ask: string;
  from: string;
  to: string;
  /** The answer first, then the other ways, one per way through the board. */
  ways: PlanWay[];
};

/** The plan for a route demo, or null when the board has no way for it. */
export function planFor(demoId: string): BoardPlan | null {
  const demo = routeDemoById(demoId);
  if (!demo) return null;
  const ways = demoWays(demo);
  const answer = ways[0];
  if (!answer) return null;
  const byShape = new Map<string, PlanWay>();
  for (const way of ways) {
    const moves = way.route.edges.filter(isDecision).map(moveKey);
    const key = moves.join(" > ");
    const before = byShape.get(key);
    if (before && RANK[before.kind] <= RANK[way.kind]) continue;
    byShape.set(key, {
      kind: way.kind,
      moves,
      points: way.route.points,
      edges: way.route.edges,
    });
  }
  const first = answer.route.edges[0];
  const last = answer.route.edges.at(-1);
  if (!first || !last) return null;
  return {
    demo: demo.id,
    ask: demo.ask,
    from: first.from,
    to: last.to,
    ways: [...byShape.values()].sort((a, b) => RANK[a.kind] - RANK[b.kind]),
  };
}

/** The cheapest plain driving (no decision) from a node, by length. */
function plainReach(
  from: string,
): Map<string, { cost: number; via: NetEdge | null }> {
  const net = network();
  const best = new Map<string, { cost: number; via: NetEdge | null }>([
    [from, { cost: 0, via: null }],
  ]);
  const open = [from];
  while (open.length > 0) {
    open.sort((a, b) => (best.get(a)?.cost ?? 0) - (best.get(b)?.cost ?? 0));
    const here = open.shift()!;
    const cost = best.get(here)!.cost;
    for (const e of net.out.get(here) ?? []) {
      if (isDecision(e)) continue;
      const next = cost + e.length;
      const known = best.get(e.to);
      if (known && known.cost <= next) continue;
      best.set(e.to, { cost: next, via: e });
      open.push(e.to);
    }
  }
  return best;
}

/** The plain driving from `from` to `to`, as edges (empty if none). */
function plainPath(from: string, to: string): NetEdge[] {
  const reach = plainReach(from);
  if (!reach.has(to)) return [];
  const path: NetEdge[] = [];
  let at = to;
  while (at !== from) {
    const step = reach.get(at)?.via;
    if (!step) return [];
    path.unshift(step);
    at = step.from;
  }
  return path;
}

export type Move = {
  key: string;
  /** In full, as the feedback says it. */
  label: string;
  /** On a small tile, two to a row on a small phone. */
  short: string;
  /** The edge the move is made on, from where the car is. */
  edge: NetEdge;
  /** How far the car drives to it, metres (for the order they are said). */
  distance: number;
};

const TURN_WORDS: Record<string, string> = {
  straight: "Straight on at the roundabout",
  left: "Left at the roundabout",
  right: "Right at the roundabout",
  back: "Back the way you came, round the roundabout",
};

function labelOf(e: NetEdge): string {
  if (e.maneuver === "hold_lane") {
    const turn = /rb:[SWNE]\d+:([a-z]+)/.exec(e.id)?.[1] ?? "";
    return TURN_WORDS[turn] ?? e.title;
  }
  // Every bay's edge says "the farthest free bay": say which one it is.
  const angle = /bay:([LR])(\d+)/.exec(e.id);
  if (angle) {
    const verb = e.maneuver.startsWith("park") ? "Into" : "Out of";
    return `${verb} angle bay ${angle[2]}, ${angle[1] === "L" ? "left" : "right"} row`;
  }
  const flush = /flush:(\d+)/.exec(e.id);
  if (flush) {
    const verb = e.maneuver.startsWith("park") ? "Into" : "Out of";
    return `${verb} flush bay ${flush[1]}`;
  }
  return e.title;
}

/** A roundabout move on its own, when every move offered is one. */
export const TURN_BARE: Record<string, string> = {
  straight: "Straight on",
  left: "Left",
  right: "Right",
  back: "Back (180°)",
};

/** The tiles' words: bare turns when every move is at the roundabout. */
export function tileWords(moves: readonly Move[]): {
  atRoundabout: boolean;
  words: (move: Move) => string;
} {
  const atRoundabout =
    moves.length > 0 && moves.every((m) => m.edge.maneuver === "hold_lane");
  return {
    atRoundabout,
    words: (m) => {
      if (!atRoundabout) return m.short;
      const turn = /rb:[SWNE]\d+:([a-z]+)/.exec(m.edge.id)?.[1] ?? "";
      return TURN_BARE[turn] ?? m.short;
    },
  };
}

const TURN_SHORT: Record<string, string> = {
  straight: "Roundabout: straight on",
  left: "Roundabout: left",
  right: "Roundabout: right",
  back: "Roundabout: back (180°)",
};

function shortOf(e: NetEdge, label: string): string {
  if (e.maneuver === "hold_lane") {
    const turn = /rb:[SWNE]\d+:([a-z]+)/.exec(e.id)?.[1] ?? "";
    return TURN_SHORT[turn] ?? label;
  }
  if (e.maneuver === "u_turn") return "U-turn at the gap";
  // "Turn left into the street" reads as "Left into the street".
  const turn = /^Turn (left|right) into (.+)$/.exec(label);
  if (turn) return `${turn[1] === "left" ? "Left" : "Right"} into ${turn[2]}`;
  return label;
}

/**
 * Every move the board lets a car make next from a node, the nearest first:
 * each way through the board once, by the lane nearest the car.
 */
export function movesFrom(node: string): Move[] {
  const net = network();
  const reach = plainReach(node);
  const moves = new Map<string, Move>();
  for (const [id, { cost }] of reach) {
    for (const e of net.out.get(id) ?? []) {
      if (!isDecision(e) || !e.confirmed) continue;
      const key = moveKey(e);
      const known = moves.get(key);
      if (known && known.distance <= cost) continue;
      const label = labelOf(e);
      moves.set(key, {
        key,
        label,
        short: shortOf(e, label),
        edge: e,
        distance: cost,
      });
    }
  }
  const list = [...moves.values()].sort((a, b) => a.distance - b.distance);
  // Two gaps in the reserve read the same: say which.
  const gaps = list.filter((m) => m.edge.maneuver === "u_turn");
  if (gaps.length > 1) {
    gaps.forEach((m, i) => {
      const which = i === 0 ? "the first gap" : "the next gap";
      m.label = `${m.label} (${which})`;
      m.short = `U-turn at ${which}`;
    });
  }
  return list;
}

/** The ways still open after these moves (the picks are their start). */
export function waysAfter(
  plan: BoardPlan,
  picks: readonly string[],
): PlanWay[] {
  return plan.ways.filter(
    (w) =>
      w.moves.length >= picks.length && picks.every((p, i) => w.moves[i] === p),
  );
}

/** The way these picks make in full, if they make one. */
export function wayOf(
  plan: BoardPlan,
  picks: readonly string[],
): PlanWay | undefined {
  return plan.ways.find(
    (w) =>
      w.moves.length === picks.length &&
      picks.every((p, i) => w.moves[i] === p),
  );
}

/** Where the car is after these moves, and the line it has driven. */
export function driven(
  plan: BoardPlan,
  picks: readonly string[],
): { node: string; points: Vec[]; edges: NetEdge[] } {
  if (picks.length === 0) return { node: plan.from, points: [], edges: [] };
  // A whole way: all of it, to the green box.
  const whole = wayOf(plan, picks);
  if (whole) {
    return {
      node: whole.edges.at(-1)!.to,
      points: pointsOf(whole.edges),
      edges: [...whole.edges],
    };
  }
  // Along a way: its own line, up to the end of the last move picked.
  const along = waysAfter(plan, picks)[0];
  if (along) {
    let seen = 0;
    const edges: NetEdge[] = [];
    for (const e of along.edges) {
      if (seen === picks.length) break;
      edges.push(e);
      if (isDecision(e)) seen += 1;
    }
    return { node: edges.at(-1)!.to, points: pointsOf(edges), edges };
  }
  // Off every way: the board's nearest edge for each move, and on a little
  // from the last (round the roundabout and out), to see where it goes.
  let node = plan.from;
  const edges: NetEdge[] = [];
  for (const key of picks) {
    const move = movesFrom(node).find((m) => m.key === key);
    if (!move) break;
    edges.push(...plainPath(node, move.edge.from), move.edge);
    node = move.edge.to;
  }
  edges.push(...coast(node, 45));
  return { node, points: pointsOf(edges), edges };
}

/** Plain driving on from a node (round the roundabout, out, along), up to `reach` metres. */
function coast(node: string, reach: number): NetEdge[] {
  const net = network();
  const out: NetEdge[] = [];
  let here = node;
  let gone = 0;
  while (gone < reach) {
    const next = (net.out.get(here) ?? []).find(
      (e) =>
        e.maneuver === "ring" ||
        e.maneuver === "exit" ||
        e.maneuver === "follow",
    );
    if (!next) break;
    out.push(next);
    gone += next.length;
    here = next.to;
  }
  return out;
}

function pointsOf(edges: readonly NetEdge[]): Vec[] {
  const out: Vec[] = [];
  for (const e of edges) {
    for (const p of e.points) {
      const last = out.at(-1);
      if (!last || last.x !== p.x || last.z !== p.z) out.push(p);
    }
  }
  return out;
}

/** How many moves are offered at once: the right ones and the rest. */
export const MAX_MOVES = 4;

/**
 * The moves to offer after these picks: every one that keeps to a way,
 * then the board's other moves from there, the nearest first, up to four.
 * Empty when the picks are a whole way, or have left every way.
 */
export function choices(plan: BoardPlan, picks: readonly string[]): Move[] {
  if (wayOf(plan, picks)) return [];
  const open = waysAfter(plan, picks);
  if (open.length === 0) return [];
  const { node } = driven(plan, picks);
  const all = movesFrom(node);
  const keep = new Set(open.map((w) => w.moves[picks.length]!));
  const right = all.filter((m) => keep.has(m.key));
  const rest = all.filter((m) => !keep.has(m.key));
  const shown = [...right, ...rest].slice(0, Math.max(MAX_MOVES, right.length));
  // Said in the order the car meets them.
  return shown.sort((a, b) => a.distance - b.distance);
}

/** The picks are ready to check: a whole way, or off every way. */
export function planReady(plan: BoardPlan, picks: readonly string[]): boolean {
  if (picks.length === 0) return false;
  return Boolean(wayOf(plan, picks)) || waysAfter(plan, picks).length === 0;
}

export type PlanVerdict =
  | { kind: "answer" | "also"; right: true }
  | { kind: "longer"; right: true }
  | { kind: "wrong_parking"; right: false }
  | { kind: "off"; right: false; at: number };

/** How the picks went, as the drive levels would judge the drive. */
export function judgePlan(
  plan: BoardPlan,
  picks: readonly string[],
): PlanVerdict {
  const way = wayOf(plan, picks);
  if (way?.kind === "answer" || way?.kind === "also") {
    return { kind: way.kind, right: true };
  }
  if (way?.kind === "longer") return { kind: "longer", right: true };
  if (way?.kind === "wrong_parking") {
    return { kind: "wrong_parking", right: false };
  }
  let at = 0;
  while (at < picks.length && waysAfter(plan, picks.slice(0, at + 1)).length) {
    at += 1;
  }
  return { kind: "off", right: false, at };
}

/** A longer correct way passes, a star down (as a drive): its score's cap. */
export const LONGER_CAP = 70;

/** The end of the board a road into the roundabout runs to. */
const ARM_END: Record<ArmId, string> = {
  S: "the bottom of",
  N: "the top of",
  W: "the left end of",
  E: "the right end of",
};

const ARM_ROADS: ReadonlySet<Road> = new Set<Road>(["dual", "three_lane"]);

/** A road into the roundabout, by its end of the board. */
function armWords(arm: ArmId): string {
  return `${ARM_END[arm]} ${roadName(ARMS[arm].lanes === 4 ? "dual" : "three_lane")}`;
}

/** Where a run of driving comes out: its road, and which end of it. */
function landsOn(edges: readonly NetEdge[]): string | null {
  for (let i = edges.length - 1; i >= 0; i -= 1) {
    const e = edges[i]!;
    // Stopped short on the way round: the way taken says where it comes out.
    const onto = /rb:([SWNE])\d+:([a-z]+)/.exec(e.id);
    if (e.maneuver === "hold_lane" && onto) {
      return armWords(armForTurn(onto[1] as ArmId, onto[2] as Turn));
    }
    if (e.road === "roundabout") continue;
    const road = roadName(e.road);
    if (!ARM_ROADS.has(e.road)) return road;
    // A road into the roundabout: say which end of the board.
    const off = edges
      .slice(0, i + 1)
      .reverse()
      .find((x) => x.maneuver === "exit" || x.maneuver === "u_turn");
    const arm = off ? /^([SWNE]):/.exec(off.to)?.[1] : undefined;
    return arm ? armWords(arm as ArmId) : road;
  }
  return null;
}

const TURN_WHY: Record<string, string> = {
  straight: "Straight on at the roundabout",
  left: "Left at the roundabout",
  right: "Right at the roundabout",
  back: "Going back round the roundabout",
};

/** A move as a reason says it: short enough to read at a glance. */
function moveWords(move: Move | undefined): string {
  if (!move) return "That move";
  if (move.edge.maneuver === "u_turn") return move.short;
  if (move.edge.maneuver === "hold_lane") {
    const turn = /rb:[SWNE]\d+:([a-z]+)/.exec(move.edge.id)?.[1] ?? "";
    return TURN_WHY[turn] ?? move.label;
  }
  return move.label;
}

/**
 * Why a move that left every correct way is wrong, in the learner's words:
 * where it takes the car (the road and end it comes out on). Theory's
 * `because` for the move picked, so a miss teaches something.
 */
export function whyOff(
  plan: BoardPlan,
  picks: readonly string[],
  at: number,
): string {
  const before = driven(plan, picks.slice(0, at));
  const move = movesFrom(before.node).find((m) => m.key === picks[at]);
  const said = moveWords(move);
  if (move?.edge.maneuver.startsWith("park")) {
    return `${said} parks you short of the green box. Park only where the examiner asks.`;
  }
  const lands = landsOn(driven(plan, picks.slice(0, at + 1)).edges);
  const goal = landsOn(plan.ways[0]?.edges ?? []);
  if (!lands) return `${said} takes you away from the green box.`;
  if (lands === goal) {
    return `${said} puts you on ${lands}, facing away from the green box.`;
  }
  return `${said} takes you to ${lands}, away from the green box.`;
}

/** How long a caption over the table may be (as theory's scenes). */
export const MAX_CAPTION = 34;

const laneIn = (title: string, re = /lane (\d+)/): string | undefined =>
  re.exec(title)?.[1];

/**
 * One short line for a step of a route, said over the table as the car
 * makes it (theory's scene captions, at most 34 characters).
 */
export function captionFor(
  step: Pick<RouteStep, "title" | "maneuver" | "road" | "control">,
): string {
  if (step.control === "stop") return "Stop at the line, look";
  if (step.control === "crossing") return "Slow for the crossing";
  const lane = laneIn(step.title);
  switch (step.maneuver) {
    case "lane_change": {
      const to = laneIn(step.title, /to lane (\d+)/);
      return to ? `Signal, move to lane ${to}` : "Signal, check, move over";
    }
    case "hold_lane":
      return lane ? `Lane ${lane}, give way right` : "Give way to the right";
    case "ring":
      if (/right round/.test(step.title)) {
        return lane ? `Lane ${lane}, once right round` : "Once right round";
      }
      return lane ? `Hold lane ${lane} round` : "Hold your lane round";
    case "exit":
      return "Signal left, then out";
    case "turn_left":
      return "Signal left, turn in";
    case "turn_right":
      return "Signal right, wait, turn";
    case "u_turn":
      return "Give way, U-turn at the gap";
    case "park_forward":
      return "Nose first into the bay";
    case "park_reverse":
      return "Back into the bay";
    case "leave_forward":
      return "Drive out of the bay";
    case "leave_reverse":
      return "Reverse out, look round";
    case "follow":
      if (step.control === "give_way") return "Give way, then go";
      if (lane && (step.road === "dual" || step.road === "three_lane")) {
        return `Keep to lane ${lane}`;
      }
      return step.road === "aisle" ? "Slowly through the aisle" : "Keep left";
  }
}
