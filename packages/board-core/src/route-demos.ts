/**
 * What Learn mode teaches, worked out from the lane network: where each lane of
 * each road into the roundabout can take you, routes across the whole board,
 * parking, and the right way through each driving task.
 */
import { blockById, closedEdges } from "./blocks";
import { CAR } from "./car";
import { type BoardChallenge, isFreeDrive, isRouteTask } from "./challenges";
import { type Box, goalBox, startOnBoard } from "./full-board";
import {
  armForTurn,
  type ArmId,
  ARMS,
  laneBearing,
  lanePoint,
  type LaneRule,
  laneRules,
  lanesForTurn,
  rulesFor,
  type Turn,
} from "./geometry";
import {
  distanceNear,
  followFrom,
  laneNode,
  type Maneuver,
  type NetEdge,
  network,
  type Plan,
  planRoute,
  poseAt,
  roundaboutWay,
  type Route,
  routeOf,
  trimRoute,
} from "./network";
import { parkingLayout, targetBays } from "./parking-layouts";
import { accepted, findWays, type Way } from "./ways";

// ---- where each lane can take you ---------------------------------------------------

export const TURN_LABEL: Record<Turn, string> = {
  left: "Turn left",
  straight: "Go straight",
  right: "Turn right",
  back: "U-turn",
};

/** One colour per way out, the same everywhere a route is drawn. */
export const TURN_COLOR: Record<Turn, string> = {
  left: "#38bdf8",
  straight: "#fde047",
  right: "#fb923c",
  back: "#e879f9",
};
/**
 * The right way, drawn over the board: --amber as the dark theme has it
 * (`.dark` in `app/app.css`), bright on the game's dark ground.
 */
export const ROUTE_COLOR = "#ffcf4a";
export const REVERSE_COLOR = "#f87171";

export const APPROACHES: readonly {
  arm: ArmId;
  label: string;
  road: string;
}[] = [
  { arm: "S", label: "Bottom", road: "Dual carriageway" },
  { arm: "N", label: "Top", road: "Dual carriageway" },
  { arm: "W", label: "Left", road: "Three-lane road" },
  { arm: "E", label: "Right", road: "Three-lane road" },
];

/** The usual angle for each turn. Left and right are both 90°. */
export const TURN_DEGREES: Record<Turn, number> = {
  straight: 0,
  right: 90,
  back: 180,
  left: 90,
};

export type LaneOption = {
  /** One per way through, for a list key. */
  id: string;
  turn: Turn;
  /** The roundabout lane it goes round in. */
  ringLane: number;
  /** It goes once right round the island before it leaves. */
  fullCircle: boolean;
  /** The lane of the road out that this way through ends in. */
  exitLane: number;
  label: string;
  /** The angle schools count for it, such as "90°". */
  degrees: string;
  /**
   * How it goes through, as a driving school's rule sheet says it
   * ("Maintain lane 3 to exit, into lane 2 of the minor road (minus 1)."):
   * for the examiner-style guide page (`board-lane-options.tsx`).
   */
  how: string;
  /**
   * The same in a learner's words, for captions ("Lane 3: stay in lane 3
   * and turn right onto the minor road, leaving in its middle lane.").
   */
  words: string;
  /** `words` without the lane it starts from, for a list under that lane. */
  steps: string;
  color: string;
  route: Route;
  confirmed: boolean;
};

const ROAD_NAME: Record<number, string> = {
  4: "the major road",
  3: "the minor road",
};

/** The label for one option, in the owner's rule sheet's words. */
function optionLabel(rule: LaneRule, outs: number): string {
  if (rule.turn === "back") return "U-turn";
  if (rule.turn === "left" && rule.fullCircle) return "Q-turn";
  if (rule.turn === "straight" && rule.fullCircle) {
    return "Go straight, after a full loop";
  }
  const base = TURN_LABEL[rule.turn];
  return outs > 1 ? `${base}, into lane ${rule.exit}` : base;
}

/**
 * How one option goes through, the way the rule sheet says it: "Maintain lane
 * 3 to exit" or "Shift to lane 4 to exit into lane 4", and the lane it exits
 * into. Off the major road onto the minor road from lane 3 or 4, that is one
 * lane less (the "minus 1" rule).
 */
function optionHow(arm: ArmId, lane: number, rule: LaneRule): string {
  const lanes = ARMS[arm].lanes;
  const out = ARMS[armForTurn(arm, rule.turn)].lanes;
  const road = ROAD_NAME[out] ?? "the road";
  const keep =
    rule.ring === lane ? `Maintain lane ${lane}` : `Shift to lane ${rule.ring}`;
  const loop = rule.fullCircle ? " after a full loop" : "";
  const minus =
    lanes === 4 && out === 3 && rule.exit < lane ? " (minus 1)" : "";
  return `${keep} to exit${loop}, into lane ${rule.exit} of ${road}${minus}.`;
}

/**
 * One lane of a road, as a learner would say it: the left lane (lane 1, by
 * the kerb), the right lane (by the middle of the road), the middle lane of
 * three, and on four the second lane from the left or from the right.
 */
export function exitLaneWords(lanes: number, lane: number): string {
  if (lane <= 1) return "left lane";
  if (lane >= lanes) return "right lane";
  if (lanes === 3) return "middle lane";
  return lane === 2
    ? "second lane from the left"
    : "second lane from the right";
}

/**
 * How one option goes through, in plain words for a learner (owner,
 * 2026-12-04): the lane it goes round in ("keep left" from lane 1), the
 * turn, the road it turns onto and the lane it leaves in, named by where
 * that lane is rather than its number, with no "minus 1". `from: false`
 * leaves out the lane it starts from ("Lane 3: ").
 */
export function optionWords(
  arm: ArmId,
  lane: number,
  rule: LaneRule,
  { from = true }: { from?: boolean } = {},
): string {
  const out = ARMS[armForTurn(arm, rule.turn)].lanes;
  const round =
    rule.ring !== lane
      ? `move over to lane ${rule.ring}${rule.ring === 4 ? " by the island" : ""}`
      : lane === 1
        ? "keep left"
        : `stay in lane ${lane}`;
  const loop = rule.fullCircle ? "go once round, then " : "";
  const onto = ROAD_NAME[out] ?? "the road out";
  const move = {
    left: `turn left onto ${onto}`,
    straight: "go straight on",
    right: `turn right onto ${onto}`,
    back: "go all the way round, back the way you came",
  }[rule.turn];
  const whose = rule.turn === "left" || rule.turn === "right" ? "its" : "the";
  const words = `${round} and ${loop}${move}, leaving in ${whose} ${exitLaneWords(out, rule.exit)}.`;
  return from
    ? `Lane ${lane}: ${words}`
    : `${words[0]!.toUpperCase()}${words.slice(1)}`;
}

const optionCache = new Map<string, LaneOption[]>();

/** Every option of one approach lane, each with the line a car follows. */
export function laneOptions(arm: ArmId, lane: number): LaneOption[] {
  const key = `${arm}${lane}`;
  const cached = optionCache.get(key);
  if (cached) return cached;
  const net = network();
  const lead = followFrom(laneNode(arm, "approach", lane, "start"));
  const options: LaneOption[] = [];
  const lanes = ARMS[arm].lanes;
  for (const rule of laneRules(lanes, lane)) {
    const { turn, exit: exitLane } = rule;
    const name = roundaboutWay(arm, lane, turn, exitLane);
    const through = ["hold_lane", "ring", "exit"].map((maneuver) =>
      net.edges.find(
        (e) =>
          e.maneuver === maneuver &&
          (e.to === `${name}:on` ||
            e.from === `${name}:on` ||
            e.from === `${name}:off`) &&
          (maneuver !== "ring" || e.to === `${name}:off`),
      ),
    );
    if (through.some((e) => !e)) continue;
    const last = through[2];
    if (!last) continue;
    const route = routeOf([
      ...lead,
      ...(through as NonNullable<(typeof through)[number]>[]),
      ...followFrom(last.to, 26),
    ]);
    options.push({
      id: name,
      turn,
      ringLane: rule.ring,
      fullCircle: rule.fullCircle ?? false,
      exitLane,
      label: optionLabel(rule, rulesFor(lanes, lane, turn).length),
      degrees: `${rule.degrees}°`,
      how: optionHow(arm, lane, rule),
      words: optionWords(arm, lane, rule),
      steps: optionWords(arm, lane, rule, { from: false }),
      color: TURN_COLOR[turn],
      route,
      confirmed: route.confirmed,
    });
  }
  optionCache.set(key, options);
  return options;
}

// ---- routes across the board, and parking --------------------------------------------

export type DemoDifficulty = "Easy" | "Medium" | "Hard";

/**
 * A route demo: a drive across the board that Learn mode plays a step at a
 * time (a `watch` level) and a route task asks the learner to drive. Not a
 * theory lesson: those live in `app/content/`.
 */
export type RouteDemo = {
  id: string;
  group: "routes" | "parking";
  level: DemoDifficulty;
  title: string;
  /** What the examiner might say. */
  ask: string;
  from: string;
  to: string;
  /** How the route has to end, where there is more than one way. */
  arrive?: Maneuver;
  /** A way an upside-down car has closed (`blocks.ts`). */
  block?: string;
};

/**
 * A parking lesson ends or starts in the farthest free bay, which depends on
 * where the parked cars are standing.
 */
const ANGLE_BAY = "@angle";
const FLUSH_BAY = "@flush";

function placeLabel(label: string): string {
  if (label === ANGLE_BAY) return targetBays().angle;
  if (label === FLUSH_BAY) return targetBays().flush;
  return label;
}

/** Routes that depend on the parked cars are kept per layout. */
const layoutKey = (id: string, parking: boolean) =>
  parking ? `${id}|${parkingLayout().id}` : id;

const DUAL_BOTTOM = "the dual carriageway, bottom end";
const DUAL_TOP = "the dual carriageway, top end";
const THREE_LEFT = "the three-lane road, left end";
const TWO_WAY_TOP = "the two-way road, top end";
const TWO_WAY_BOTTOM = "the two-way road, bottom end";

export const ROUTE_DEMOS: readonly RouteDemo[] = [
  {
    id: "straight-over",
    group: "routes",
    level: "Easy",
    title: "Straight over the roundabout",
    ask: "From the bottom of the dual carriageway, go straight on.",
    from: `From ${DUAL_BOTTOM}, lane 2`,
    to: `To ${DUAL_TOP}, lane 2`,
  },
  {
    id: "first-exit",
    group: "routes",
    level: "Easy",
    title: "Left at the roundabout",
    ask: "From the bottom of the dual carriageway, turn left.",
    from: `From ${DUAL_BOTTOM}, lane 1`,
    to: `To ${THREE_LEFT}, lane 1`,
  },
  {
    id: "wrong-lane",
    group: "routes",
    level: "Easy",
    title: "In the wrong lane, with room to move",
    ask: "You are in lane 2, back where the lines are broken, and you are asked to turn left.",
    from: `From ${DUAL_BOTTOM}, lane 2`,
    to: `To ${THREE_LEFT}, lane 1`,
  },
  {
    id: "long-way-round",
    group: "routes",
    level: "Hard",
    title: "Rule 2: the longest correct route",
    ask: "You are in lane 2 at the continuous lines and you are asked to turn left. Lane 2 only goes straight, so the short way is blocked.",
    from: `At the continuous lines on ${DUAL_BOTTOM}, lane 2`,
    to: `To ${THREE_LEFT}, lane 1`,
  },
  {
    id: "come-back",
    group: "routes",
    level: "Medium",
    title: "U-turn, right round and back",
    ask: "From the bottom of the dual carriageway, come back the way you came.",
    from: `From ${DUAL_BOTTOM}, lane 3`,
    to: `To ${DUAL_BOTTOM}, lane 4`,
  },
  {
    id: "right-to-two-way",
    group: "routes",
    level: "Medium",
    title: "Right, then onto the two-way road",
    ask: "From the bottom of the dual carriageway, reach the bottom of the two-way road.",
    from: `From ${DUAL_BOTTOM}, lane 2`,
    to: `To ${TWO_WAY_BOTTOM}`,
  },
  {
    id: "street",
    group: "routes",
    level: "Medium",
    title: "Down the street to the two-way road",
    ask: "From the top of the dual carriageway, reach the top of the two-way road.",
    from: `From ${DUAL_TOP}, lane 3`,
    to: `To ${TWO_WAY_TOP}`,
  },
  {
    id: "two-way-to-dual",
    group: "routes",
    level: "Medium",
    title: "From the two-way road to the dual carriageway",
    ask: "From the bottom of the two-way road, reach the bottom of the dual carriageway.",
    from: `From ${TWO_WAY_BOTTOM}`,
    to: `To ${DUAL_BOTTOM}, lane 1`,
  },
  {
    id: "across-town",
    group: "routes",
    level: "Hard",
    title: "Across the board",
    ask: "From the left end of the three-lane road, reach the top of the two-way road.",
    from: `From ${THREE_LEFT}, lane 1`,
    to: `To ${TWO_WAY_TOP}`,
  },
  {
    id: "round-the-block",
    group: "routes",
    level: "Hard",
    title: "Round the block and back north",
    ask: "From the top of the two-way road, reach the top of the dual carriageway.",
    from: `From ${TWO_WAY_TOP}`,
    to: `To ${DUAL_TOP}, lane 1`,
  },
  {
    id: "park-angle",
    group: "parking",
    level: "Easy",
    title: "Drive into an angle bay",
    ask: "From the top of the dual carriageway, park in the angle parking, nose first, in the farthest free bay.",
    from: `From ${DUAL_TOP}, lane 1`,
    to: ANGLE_BAY,
  },
  {
    id: "leave-angle-reverse",
    group: "parking",
    level: "Medium",
    title: "Reverse out of an angle bay",
    ask: "You are parked nose in. Leave the parking area for the two-way road.",
    from: ANGLE_BAY,
    to: `To ${TWO_WAY_TOP}`,
  },
  {
    id: "park-flush-reverse",
    group: "parking",
    level: "Medium",
    title: "Reverse into flush parking",
    ask: "From the bottom of the two-way road, drive past the farthest free flush parking box and reverse into it.",
    from: `From ${TWO_WAY_BOTTOM}`,
    to: FLUSH_BAY,
  },
  {
    id: "leave-flush",
    group: "parking",
    level: "Easy",
    title: "Pull out of flush parking",
    ask: "You are in the flush parking. Carry on up the two-way road.",
    from: FLUSH_BAY,
    to: `To ${TWO_WAY_TOP}`,
  },
];

/**
 * Routes with a way closed by an upside-down car. The learner works these out,
 * so they are driven as tasks and never played as lessons: they are kept out
 * of `ROUTE_DEMOS`, and so out of Learn mode and the watch levels.
 */
export const BLOCKED_ROUTES: readonly RouteDemo[] = [
  {
    id: "blocked-lane",
    group: "routes",
    level: "Medium",
    title: "A lane is blocked",
    ask: "From lane 4, turn right at the roundabout and reach the bottom of the two-way road. Lane 4 is blocked.",
    from: `From ${DUAL_BOTTOM}, lane 4`,
    to: `To ${TWO_WAY_BOTTOM}`,
    block: "lane",
  },
  {
    id: "blocked-ring",
    group: "routes",
    level: "Hard",
    title: "A lane on the roundabout is blocked",
    ask: "From lane 4, come back the way you came. Lane 4 on the roundabout is blocked.",
    from: `From ${DUAL_BOTTOM}, lane 4`,
    to: `To ${DUAL_BOTTOM}, lane 3`,
    block: "ring",
  },
  {
    id: "blocked-exit",
    group: "routes",
    level: "Hard",
    title: "An exit is blocked",
    ask: "You are in lane 3 at the continuous lines and you are asked to come back down this road. The exit straight ahead is blocked.",
    from: `At the continuous lines on ${DUAL_BOTTOM}, lane 3`,
    to: `To ${DUAL_BOTTOM}, lane 1`,
    block: "exit",
  },
  {
    id: "blocked-gap",
    group: "routes",
    level: "Hard",
    title: "The gap is blocked",
    ask: "You are in lane 2 at the continuous lines and you are asked to turn left. The first gap in the central reserve is blocked.",
    from: `At the continuous lines on ${DUAL_BOTTOM}, lane 2`,
    to: `To ${THREE_LEFT}, lane 1`,
    block: "gap",
  },
  {
    id: "blocked-street",
    group: "routes",
    level: "Hard",
    title: "The street is blocked",
    ask: "From the top of the dual carriageway, reach the top of the two-way road. The street is blocked.",
    from: `From ${DUAL_TOP}, lane 1`,
    to: `To ${TWO_WAY_TOP}`,
    block: "street",
  },
  {
    id: "blocked-gaps",
    group: "routes",
    level: "Hard",
    title: "Both gaps are blocked",
    ask: "You are in lane 1 at the continuous lines on the three-lane road, and you are asked to come back down this road. Both gaps in the central reserve are blocked.",
    from: `At the continuous lines on ${THREE_LEFT}, lane 1`,
    to: `To ${THREE_LEFT}, lane 3`,
    block: "gaps",
  },
  {
    id: "blocked-lane-exit",
    group: "routes",
    level: "Hard",
    title: "Lane 4 and the exit are blocked",
    ask: "From lane 4, come back down this road. Lane 4 is blocked, and so is the exit straight ahead.",
    from: `From ${DUAL_BOTTOM}, lane 4`,
    to: `To ${DUAL_BOTTOM}, lane 1`,
    block: "lane-exit",
  },
  {
    id: "blocked-parking",
    group: "parking",
    level: "Hard",
    title: "The way into the parking is blocked",
    ask: "From the top of the dual carriageway, park in the angle parking, nose first, in the farthest free bay. The turn into the parking is blocked.",
    from: `From ${DUAL_TOP}, lane 1`,
    to: ANGLE_BAY,
    block: "parking",
  },
  {
    id: "parking-only",
    group: "routes",
    level: "Hard",
    title: "Only the parking is left",
    ask: "You are in lane 1 at the continuous lines on the top road, and you are asked to come back up this road. Lane 4 on the roundabout is blocked.",
    from: `At the continuous lines on ${DUAL_TOP}, lane 1`,
    to: `To ${DUAL_TOP}, lane 3`,
    block: "ring",
  },
  {
    id: "parking-only-long",
    group: "routes",
    level: "Hard",
    title: "The long way, through the parking",
    ask: "You are in lane 3 at the continuous lines on the three-lane road, and you are asked to turn left. Lane 4 on the roundabout is blocked.",
    from: `At the continuous lines on ${THREE_LEFT}, lane 3`,
    to: `To ${DUAL_TOP}, lane 3`,
    block: "ring",
  },
];

/** A lesson or a blocked route, by its id. */
export function routeDemoById(id: string): RouteDemo | undefined {
  return (
    ROUTE_DEMOS.find((l) => l.id === id) ??
    BLOCKED_ROUTES.find((l) => l.id === id)
  );
}

/**
 * What a blocked route may not use: the pieces the upside-down car closes, and
 * any connection a driving school still has to confirm. The learner is asked
 * to work the way out, so the answer must not rest on a rule schools differ on.
 */
function closedFor(id: string): ReadonlySet<NetEdge> {
  const block = blockById(id);
  const closed = new Set(block ? closedEdges(block) : []);
  for (const e of network().edges) if (!e.confirmed) closed.add(e);
  return closed;
}

const demoCache = new Map<string, Plan | null>();

/** Where a lesson starts and ends on the network, and what is closed. */
function demoEnds(lesson: RouteDemo) {
  const places = network().places;
  const from = places.find((p) => p.label === placeLabel(lesson.from));
  const to = places.find((p) => p.label === placeLabel(lesson.to));
  const block = lesson.block ? blockById(lesson.block) : undefined;
  return from && to
    ? {
        from: from.id,
        to: to.id,
        avoid: block ? closedFor(block.id) : undefined,
      }
    : null;
}

/** The route for a lesson, with the route rule that picked it. */
export function demoPlan(lesson: RouteDemo): Plan | null {
  const key = layoutKey(lesson.id, lesson.group === "parking");
  if (demoCache.has(key)) return demoCache.get(key) ?? null;
  const ends = demoEnds(lesson);
  const plan = ends
    ? planRoute(ends.from, ends.to, lesson.arrive, ends.avoid)
    : null;
  demoCache.set(key, plan);
  return plan;
}

const waysCache = new Map<string, Way[]>();

/**
 * Every way through a lesson: the answer first, then the other correct ways,
 * then the way through the parking area when that is the wrong one.
 */
export function demoWays(lesson: RouteDemo): Way[] {
  const key = layoutKey(lesson.id, lesson.group === "parking");
  const kept = waysCache.get(key);
  if (kept) return kept;
  const ends = demoEnds(lesson);
  const ways = ends
    ? findWays(ends.from, ends.to, lesson.arrive, ends.avoid).ways
    : [];
  waysCache.set(key, ways);
  return ways;
}

export function demoRoute(lesson: RouteDemo): Route | null {
  return demoPlan(lesson)?.route ?? null;
}

/** The three rules of the Model Town Board, in the order they are tried. */
export const ROUTE_RULES: Record<Plan["rule"], { name: string; says: string }> =
  {
    shortest: {
      name: "Rule 1",
      says: "Use the shortest correct route without parking.",
    },
    longest: {
      name: "Rule 2",
      says: "Use the longest correct route if needed. Here a continuous line or a block closes the short way, so you go the long way round, still without parking.",
    },
    last_resort: {
      name: "Rule 3",
      says: "Parking is only a last option: use the parking area only when there is no other route.",
    },
    parking: {
      name: "Parking",
      says: "This route starts or ends in the parking area, so it has to use it.",
    },
  };

// ---- the right way through a driving task ---------------------------------------------

const taskCache = new Map<string, Route | null>();
const START_IN = 6;
const STOP_SHORT = 8;
/** A route task that ends on a road is passed by stopping in its last stretch. */
export const ROAD_BOX = 12;

/** The line a task should be driven along, from its start line to its green box. */
export function challengeRoute(challenge: BoardChallenge): Route | null {
  if (isRouteTask(challenge)) {
    const lesson = routeDemoById(challenge.demo);
    const key = layoutKey(challenge.id, lesson?.group === "parking");
    if (taskCache.has(key)) return taskCache.get(key) ?? null;
    const whole = lesson ? demoRoute(lesson) : null;
    const route = lesson && whole ? trimForTask(lesson, whole) : null;
    taskCache.set(key, route);
    return route;
  }
  // Free drive has no route: the car goes where the learner takes it.
  if (isFreeDrive(challenge)) return null;
  if (taskCache.has(challenge.id)) return taskCache.get(challenge.id) ?? null;
  const { start, goal, turn } = challenge;
  const from = laneNode(start.arm, "approach", start.lane, "start");
  let to: string;
  if (goal.side === "approach") {
    // back through a gap in the reserve, into the lane beside it
    to = laneNode(goal.arm, "approach", ARMS[goal.arm].lanes, "end");
  } else {
    const exit = armForTurn(start.arm, turn);
    const lanes = lanesForTurn(ARMS[start.arm].lanes, turn);
    const best = lanes.reduce((a, b) =>
      Math.abs(b - start.lane) < Math.abs(a - start.lane) ? b : a,
    );
    to = laneNode(
      exit,
      "exit",
      goal.lane ?? Math.min(best, ARMS[exit].lanes),
      "end",
    );
  }
  const whole = planRoute(from, to).route;
  let route: Route | null = null;
  if (whole) {
    const box = goalBox(goal);
    const begin = distanceNear(
      whole,
      lanePoint(start.arm, "approach", start.lane, start.along),
    );
    const end = distanceNear(whole, {
      x: (box.x0 + box.x1) / 2,
      z: (box.z0 + box.z1) / 2,
    });
    route = trimRoute(whole, begin, end);
  }
  taskCache.set(challenge.id, route);
  return route;
}

/**
 * A road's end is the frame of the board: a task starts a car's length in
 * from it, and stops short of it.
 */
function trimForTask(lesson: RouteDemo, whole: Route): Route {
  return trimRoute(
    whole,
    lesson.from.startsWith("From ") ? START_IN : 0,
    lesson.to.startsWith("To ") ? whole.length - STOP_SHORT : whole.length,
  );
}

const taskWaysCache = new Map<string, Way[]>();

/**
 * The ways a task may be driven along and pass: its route first, then the
 * other correct ways, trimmed the same. A turn task has only its route.
 */
export function challengeWays(challenge: BoardChallenge): Way[] {
  const answer = challengeRoute(challenge);
  if (!answer) return [];
  const only: Way[] = [
    { route: answer, kind: "answer", signature: "", shape: "" },
  ];
  if (!isRouteTask(challenge)) return only;
  const lesson = routeDemoById(challenge.demo);
  if (!lesson) return only;
  const key = layoutKey(challenge.id, lesson.group === "parking");
  const kept = taskWaysCache.get(key);
  if (kept) return kept;
  const ways = accepted(demoWays(lesson)).map((one, i) =>
    i === 0
      ? { ...one, route: answer }
      : { ...one, route: trimForTask(lesson, one.route) },
  );
  taskWaysCache.set(key, ways.length > 0 ? ways : only);
  return taskWaysCache.get(key) as Way[];
}

/** True when a task ends in a parking bay and not on a road. */
export function taskParks(challenge: BoardChallenge): boolean {
  if (!isRouteTask(challenge)) return false;
  const lesson = routeDemoById(challenge.demo);
  return Boolean(lesson && !lesson.to.startsWith("To "));
}

/**
 * Does the task start or end in an angle parking bay? Those bays are for
 * small cars: a learner driving a lorry or a van is handed a car for it.
 */
export function taskUsesAngleBay(challenge: BoardChallenge): boolean {
  if (!isRouteTask(challenge)) return false;
  const lesson = routeDemoById(challenge.demo);
  return lesson?.from === ANGLE_BAY || lesson?.to === ANGLE_BAY;
}

/** Where a task's car starts, and the way it faces. */
export function taskStart(
  challenge: BoardChallenge,
  /** The vehicle's size: a long one is set further in, clear of the frame. */
  size: { length: number; width: number } = CAR,
): {
  x: number;
  z: number;
  heading: number;
} {
  return startOnBoard(placedStart(challenge), size.length, size.width);
}

/** Where a task starts, by the middle of a car. */
function placedStart(challenge: BoardChallenge): {
  x: number;
  z: number;
  heading: number;
} {
  if (isRouteTask(challenge)) {
    const route = challengeRoute(challenge);
    if (route) {
      const { x, z, heading } = poseAt(route, 0);
      return { x, z, heading };
    }
    return { x: 0, z: 40, heading: 0 };
  }
  const { arm, lane, along } = challenge.start;
  return {
    ...lanePoint(arm, "approach", lane, along),
    heading: laneBearing(arm, "approach"),
  };
}

/**
 * The green box a task ends in, for drawing flat or on the table. Free drive
 * has none.
 */
export function taskGoalBox(challenge: BoardChallenge): Box | null {
  if (isFreeDrive(challenge)) return null;
  if (!isRouteTask(challenge)) return goalBox(challenge.goal);
  const route = challengeRoute(challenge);
  if (!route) return { x0: -2, x1: 2, z0: -2, z1: 2 };
  const end = route.points[route.points.length - 1]!;
  if (taskParks(challenge)) {
    return {
      x0: end.x - 2.4,
      x1: end.x + 2.4,
      z0: end.z - 2.4,
      z1: end.z + 2.4,
    };
  }
  const tail = route.points.filter(
    (_, i) => route.at[i]! >= route.length - ROAD_BOX,
  );
  const xs = tail.map((p) => p.x);
  const zs = tail.map((p) => p.z);
  const pad = 1.7;
  return {
    x0: Math.min(...xs) - pad,
    x1: Math.max(...xs) + pad,
    z0: Math.min(...zs) - pad,
    z1: Math.max(...zs) + pad,
  };
}
