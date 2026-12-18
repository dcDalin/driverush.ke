/**
 * The one thing a driving task teaches, said back on its end card as "You
 * learned:", the way a theory lesson says back its idea. Worked out from
 * the task where the board can say it: a turn is its lane option ("Maintain
 * lane 2 to exit..."), a route is the route rule that picked it. The few
 * tasks whose point is not their lane or their rule say it in their own
 * words, taken from the course's own cards (`curriculum.ts`).
 */
import {
  type BoardChallenge,
  isRouteTask,
  isTurnTask,
} from "@workspace/board-core/challenges";
import {
  demoPlan,
  laneOptions,
  ROUTE_RULES,
  routeDemoById,
  TURN_LABEL,
} from "@workspace/board-core/route-demos";

const OWN_WORDS: Readonly<Record<string, string>> = {
  "turn-back":
    "To turn back through the gap, be in the lane beside the reserve before you reach it, and move across where the lines are broken.",
  "behind-red":
    "Stop behind a car in its own lane, with a gap, never alongside it.",
  "park-angle":
    "Angle bays are for saloons: park nose first by forward gear, in the farthest free bay.",
  "leave-angle":
    "Leave an angle bay by reverse, giving way to anything in the aisle.",
  "park-flush":
    "Flush parking is from the farthest end by reverse: drive just past the box, stop, and reverse into it.",
  "leave-flush": "Leave flush parking by driving forward.",
};

export function drivePoint(challenge: BoardChallenge): string | null {
  const own = OWN_WORDS[challenge.id];
  if (own) return own;
  if (isRouteTask(challenge)) {
    const demo = routeDemoById(challenge.demo);
    const plan = demo ? demoPlan(demo) : null;
    return plan ? ROUTE_RULES[plan.rule].says : null;
  }
  if (isTurnTask(challenge)) {
    // The start lane first; where it cannot make the turn, the nearest lane
    // that can (the learner moves across while the lines are broken).
    const { arm, lane: from } = challenge.start;
    const want = challenge.goal.lane;
    const lanes = [1, 2, 3, 4].sort(
      (a, b) => Math.abs(a - from) - Math.abs(b - from) || a - b,
    );
    for (const lane of lanes) {
      const option = laneOptions(arm, lane).find(
        (one) =>
          one.turn === challenge.turn &&
          (want == null || one.exitLane === want) &&
          (!challenge.option ||
            (one.ringLane === challenge.option.ring &&
              one.fullCircle === challenge.option.fullCircle)),
      );
      if (option) {
        return `${TURN_LABEL[challenge.turn]} from lane ${lane}: ${lowerFirst(option.steps)}`;
      }
    }
    return null;
  }
  return null;
}

const lowerFirst = (text: string) =>
  text.charAt(0).toLowerCase() + text.slice(1);
