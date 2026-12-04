/**
 * The junction scene's traffic, played by the physics (`sim/drive.ts`):
 * for each thing the learner can choose, your car does that, and the
 * matatu and the boda boda on the main road drive as people do, braking
 * for what gets in their way a reaction time after they see it. What
 * happens (a crash, a near miss) comes out of the run, not a drawing.
 *
 * The flat is the scene's: the main road runs left to right (y 70 to 150,
 * centre line 110), and the side road comes up to it (x 130 to 210, its
 * line at y 154). Kenya keeps left, so the near lane (y 110 to 150) is
 * traffic going left, coming from your right.
 */
import type { Actor } from "./sim/drive";
import { firstCrash, nearMissAt } from "./sim/judge";
import type { RunPlan } from "./sim/live-run";

export type JunctionPlay =
  "roll" | "stop" | "slow" | "join" | "wait" | "still" | "lurch";

/** Your car's way: up the side road, then left into the near lane. */
const YOUR_WAY = [
  { x: 151, y: 300 },
  { x: 151, y: 146 },
  { x: 118, y: 130 },
  { x: -600, y: 130 },
];
/** Along YOUR_WAY: your middle at y 215 (home), 175 (at the line). */
const HOME_S = 85;
const LINE_S = 125;
/** Where your nose stops: the stop line, y 154. */
const LINE_AT = 146;
/**
 * Where a car that went too soon stamps on the brakes: its nose over the
 * line, on the near lane's edge line, as the traffic it pulled out in
 * front of goes by, close (the near miss) but never through it.
 */
const LURCH_AT = 154;

const MATATU: Actor = {
  id: "matatu",
  kind: "matatu",
  path: [
    { x: 900, y: 129 },
    { x: -900, y: 129 },
  ],
  // Its middle at x 327, as the picture always had it.
  from: 573,
  speed: 3,
  cruise: 3,
  reaction: 0.8,
};

/**
 * The boda boda hidden behind the matatu: it rides up the inside of the
 * centre line past it, as bodas do, and so past the junction's mouth,
 * where a car rolling out into the lane meets it.
 */
const BODA: Actor = {
  id: "boda",
  kind: "boda",
  path: [
    { x: 440, y: 113 },
    { x: -900, y: 113 },
  ],
  // Its middle at x 405, behind the matatu, closing on it.
  from: 15,
  speed: 9,
  cruise: 12,
  reaction: 0.8,
  // A rider watches the road they are about to take: a car waiting at
  // the line is not in it; one rolling out into the lane is.
  sees: "path",
};

function you(play: JunctionPlay): Actor {
  const base = {
    id: "you",
    kind: "car" as const,
    path: YOUR_WAY,
    reaction: 0.7,
  };
  switch (play) {
    case "roll":
      // Never stops: creeps over the line, eyes on the road ahead only.
      return { ...base, from: HOME_S, speed: 2.6, cruise: 2.8, looks: false };
    case "stop":
      // A full stop at the line, a good look both ways, then go.
      return {
        ...base,
        from: HOME_S,
        speed: 3,
        cruise: 4.5,
        stops: [{ at: LINE_AT, hold: 1.2 }],
      };
    case "slow":
      // Give way: slows to a crawl over the line, looks, and goes without
      // stopping, because the road is clear.
      return {
        ...base,
        from: HOME_S,
        speed: 3,
        cruise: 1.6,
        then: { t: 1.9, cruise: 5 },
      };
    case "join":
      return { ...base, from: LINE_S, cruise: 5, waitFor: 0.2 };
    case "wait":
      return { ...base, from: LINE_S, cruise: 0 };
    case "lurch":
      // Went too soon (the gap task): pulls out from the line, sees the
      // traffic and stamps on the brakes at the lane's edge.
      return {
        ...base,
        from: LINE_S,
        speed: 2.5,
        cruise: 4,
        looks: false,
        stops: [{ at: LURCH_AT, hold: Infinity, rate: 7 }],
      };
    case "still":
      return { ...base, from: HOME_S, cruise: 0 };
  }
}

/** How long each choice plays (seconds). */
export function junctionSeconds(play: JunctionPlay): number {
  return play === "still" || play === "wait"
    ? 0.5
    : play === "roll"
      ? 3.4
      : play === "lurch"
        ? 2
        : play === "join"
          ? 5
          : 6.5;
}

/**
 * The run for one choice, judged as it plays: a crash when you are hit; a
 * near miss when you roll out and someone comes within a metre of you, or
 * has to brake in an emergency (harder than 4.5 m/s²) because you were in
 * the way.
 */
export function junctionPlan(
  play: JunctionPlay,
  options: { boda: boolean; traffic: boolean },
): RunPlan {
  const moving = play !== "still" && play !== "wait";
  const actors: Actor[] = [you(play)];
  if (options.traffic) {
    actors.push(moving ? MATATU : { ...MATATU, speed: 0, cruise: 0 });
    if (options.boda) {
      actors.push(moving ? BODA : { ...BODA, speed: 0, cruise: 0 });
    }
  }
  return {
    input: {
      seconds: junctionSeconds(play),
      actors,
      watch: [
        ["you", "matatu"],
        ["you", "boda"],
      ],
    },
    judge: (run) => {
      const crash = firstCrash(run, "you");
      if (crash) return { text: "Crash", at: crash.t };
      if (play !== "roll") return null;
      const scare = nearMissAt(run, ["matatu", "boda"]);
      return scare === null ? null : { text: "Near miss", at: scare };
    },
  };
}

/** Your way's last stretch: the near lane, heading left (degrees). */
const LANE_HEADING = 180;

/**
 * Whether a car joining from the line is in its lane: its turn all but
 * done (within 12° of the lane). The gap task's verdict lands then, not
 * as it pulls away.
 */
export function joined(heading: number): boolean {
  const off = ((((heading - LANE_HEADING) % 360) + 540) % 360) - 180;
  return Math.abs(off) < 12;
}
