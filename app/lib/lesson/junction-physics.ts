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
import type { Track } from "~/components/lesson/custom/use-tracks";

import { type Actor, simulate } from "./sim/drive";

export type JunctionPlay = "roll" | "stop" | "slow" | "join" | "wait" | "still";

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

/** The boda boda behind the matatu, pulling out to pass it. */
const BODA: Actor = {
  id: "boda",
  kind: "boda",
  path: [
    { x: 420, y: 128 },
    { x: 372, y: 127 },
    { x: 320, y: 112 },
    { x: 100, y: 112 },
    { x: -900, y: 124 },
  ],
  // Its middle at x 405, behind the matatu, closing on it.
  from: 15,
  speed: 7,
  cruise: 11,
  reaction: 0.6,
};

export type JunctionRun = {
  seconds: number;
  tracks: { you: Track; matatu?: Track; boda?: Track };
  /** What to say over the picture, and when (seconds into the run). */
  flag: { text: "Crash" | "Near miss"; at: number } | null;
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
      return {
        ...base,
        from: HOME_S,
        speed: 3,
        cruise: 4.5,
        stops: [{ at: LINE_AT, hold: 1 }],
      };
    case "slow":
      // Slows almost to a stop to look, and goes.
      return {
        ...base,
        from: HOME_S,
        speed: 3,
        cruise: 4.5,
        stops: [{ at: LINE_AT, hold: 0.1 }],
      };
    case "join":
      return { ...base, from: LINE_S, cruise: 5, waitFor: 0.2 };
    case "wait":
      return { ...base, from: LINE_S, cruise: 0 };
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
    flag: crash
      ? { text: "Crash", at: crash.t }
      : scare !== null
        ? { text: "Near miss", at: scare }
        : null,
  };
  runs.set(key, run);
  return run;
}
