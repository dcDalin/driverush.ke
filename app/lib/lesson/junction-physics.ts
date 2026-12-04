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
import type { Track } from "~/lib/lesson/sim/track";

import { type Actor, simulate } from "./sim/drive";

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

export type JunctionRun = {
  seconds: number;
  tracks: { you: Track; matatu?: Track; boda?: Track };
  /** What to say over the picture, and when (seconds into the run). */
  flag: { text: "Crash" | "Near miss"; at: number } | null;
  /** Every collision in the run (for the tests). */
  crashes: readonly { t: number; a: string; b: string }[];
  /** The hardest each road user braked (for the tests). */
  hardest: Readonly<Record<string, { brake: number; t: number }>>;
  /** Each one's 3D pose, sample for sample (`SimResult.poses`). */
  poses?: Readonly<Record<string, readonly number[]>>;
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

const runs = new Map<string, JunctionRun>();

/** The run for one choice (worked out once, then remembered). */
export function junctionRun(
  play: JunctionPlay,
  options: { boda: boolean; traffic: boolean },
): JunctionRun {
  const key = `${play}:${options.boda}:${options.traffic}`;
  const known = runs.get(key);
  if (known) return known;
  const seconds =
    play === "still" || play === "wait"
      ? 0.5
      : play === "roll"
        ? 3.4
        : play === "lurch"
          ? 2
          : play === "join"
            ? 5
            : 6.5;
  const moving = play !== "still" && play !== "wait";
  const actors: Actor[] = [you(play)];
  if (options.traffic) {
    actors.push(moving ? MATATU : { ...MATATU, speed: 0, cruise: 0 });
    if (options.boda) {
      actors.push(moving ? BODA : { ...BODA, speed: 0, cruise: 0 });
    }
  }
  const sim = simulate({
    seconds,
    actors,
    watch: [
      ["you", "matatu"],
      ["you", "boda"],
    ],
  });
  const crash = sim.crashes.find((c) => c.a === "you" || c.b === "you");
  // A near miss: someone came within a metre of you, or had to brake in
  // an emergency (harder than 4.5 m/s²) because you were in the way.
  const close = sim.closest && sim.closest.gap < 1 ? sim.closest : null;
  const forced = (["matatu", "boda"] as const)
    .map((id) => sim.hardest[id])
    .filter((h) => h && h.brake > 4.5)
    .sort((p, q) => p!.t - q!.t)[0];
  const scare =
    play === "roll" ? (close?.t ?? (forced ? forced.t + 0.3 : null)) : null;
  const run: JunctionRun = {
    seconds,
    tracks: {
      you: sim.tracks.you!,
      matatu: sim.tracks.matatu,
      boda: sim.tracks.boda,
    },
    crashes: sim.crashes,
    hardest: sim.hardest,
    poses: sim.poses,
    flag: crash
      ? { text: "Crash", at: crash.t }
      : scare !== null
        ? { text: "Near miss", at: scare }
        : null,
  };
  runs.set(key, run);
  return run;
}

/**
 * When a car joining from the line is in its lane (seconds): its turn all
 * but done. The gap task's verdict lands then, not as it pulls away.
 */
export function joinedAt(): number {
  const you = junctionRun("join", { boda: false, traffic: false }).tracks.you;
  const end = you.at(-1)!;
  return you.find((k) => Math.abs((k.r ?? 0) - (end.r ?? 0)) < 12)?.t ?? 2;
}
