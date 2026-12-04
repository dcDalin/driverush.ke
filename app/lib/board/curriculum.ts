/**
 * The Model Town Board as a course: units, and numbered levels inside them.
 * A learner is taught a thing before being asked to drive it, so each unit
 * opens with what to know (the parts of the board, the lanes, the rules) and
 * ends with the driving tasks that use it.
 *
 * This file is only names and order, with no geometry behind it, so the pages
 * that list the levels stay light. What a level shows on the table is worked
 * out in `curriculum-content.ts`, and `curriculum.test.ts` checks that every
 * id here is real and every title matches the lesson or task it names.
 *
 * The one exception is level 1, a short first drive with nothing to get wrong,
 * so the first thing a learner does on the board is move a car.
 *
 * Lessons teach and drives practise (owner, 2026-12-04): a `lesson` level is
 * an MDX lesson in the lesson player (`app/content/board/`, the flat board's
 * blocks), and it takes the place of the card decks, lane line-ups and
 * watch levels it lists in `replaces`, one unit at a time.
 *
 * Levels past the learner's progress look locked but open after "Skip
 * ahead?" (`levelState`); a link straight to a level always opens it.
 */

export type LevelKind =
  "warmup" | "slides" | "lanes" | "watch" | "lesson" | "drive" | "mock";
export type LevelDifficulty = "Easy" | "Medium" | "Hard";

/** One card of a "slides" level, and where on the board to look. */
export type SlideRef =
  /** A painted thing from `features.ts`, said in its own words. */
  | { feature: string }
  /** One of the handbook's route rules, from `route-demos.ts`. */
  | { rule: "shortest" | "longest" | "last_resort"; at: string }
  /**
   * A rule said here. `at` is the feature whose part of the board to show.
   * With `block`, an upside-down car stands on the board while the card is up
   * (`blocks.ts`), and the camera goes to it.
   */
  | { title: string; note: string; at: string; block?: string };

type LevelBase = {
  id: string;
  title: string;
  difficulty: LevelDifficulty;
  /**
   * The ids this level had before (renamed, or split from an older level).
   * Finishing an older one counts, a link to it opens this level, and the
   * database's course catalog keeps them as aliases, so no progress is lost
   * when the course changes (`npm run catalog:build`).
   */
  formerly?: string | readonly string[];
};

export type LevelDef =
  /** The first drive (`warmup.ts`): a short straight road, nothing graded. */
  | (LevelBase & { kind: "warmup" })
  | (LevelBase & { kind: "slides"; slides: readonly SlideRef[] })
  /**
   * The lanes of one road into the roundabout, and where each may go: every
   * lane, or only `lanes` (counted from the kerb).
   */
  | (LevelBase & {
      kind: "lanes";
      arm: "S" | "N" | "W" | "E";
      lanes?: readonly number[];
    })
  /** A route demo from `route-demos.ts`, driven by a car a step at a time. */
  | (LevelBase & { kind: "watch"; demo: string })
  /**
   * A lesson in the lesson player: its file is `content/board/lessons.ts`'s,
   * under the level's own id. `replaces`: the levels it took the place of
   * (owner, 2026-12-04). Finishing any of them before counts it done on the
   * phone, and a link to one opens the lesson. Unlike `formerly` they are not
   * the lesson's old ids: the catalog keeps them as levels of their own,
   * retired, with the progress they had.
   */
  | (LevelBase & { kind: "lesson"; replaces: readonly string[] })
  /** A task from `challenges.ts`, driven by the learner. */
  | (LevelBase & { kind: "drive"; challenge: string })
  /** A mixed round of tasks. Never "done": it is there to come back to. */
  | (LevelBase & { kind: "mock" });

export type Level = LevelDef & {
  /** The number said to the learner, from 1, counted straight through. */
  n: number;
  unit: string;
};

export type Unit = {
  id: string;
  title: string;
  /** One line under the unit's heading. */
  blurb: string;
  levels: readonly Level[];
};

const slides = (
  id: string,
  title: string,
  cards: readonly SlideRef[],
  difficulty: LevelDifficulty = "Easy",
): LevelDef => ({ kind: "slides", id, title, difficulty, slides: cards });

const watch = (
  demo: string,
  title: string,
  difficulty: LevelDifficulty,
): LevelDef => ({
  kind: "watch",
  id: `watch-${demo}`,
  title,
  difficulty,
  demo,
});

/**
 * A lesson, in place of the levels it lists: finishing one of those before
 * counts, and a link to one opens the lesson.
 */
const lesson = (
  id: string,
  title: string,
  difficulty: LevelDifficulty,
  replaces: readonly string[],
): LevelDef => ({ kind: "lesson", id, title, difficulty, replaces });

const drive = (
  challenge: string,
  title: string,
  difficulty: LevelDifficulty,
): LevelDef => ({
  kind: "drive",
  id: `drive-${challenge}`,
  title,
  difficulty,
  challenge,
});

const UNIT_DEFS: readonly {
  id: string;
  title: string;
  blurb: string;
  levels: readonly LevelDef[];
}[] = [
  {
    id: "board",
    title: "Know the board",
    blurb: "Name every road, line and marking before you drive on it.",
    levels: [
      {
        kind: "warmup",
        id: "first-drive",
        title: "Your first drive",
        difficulty: "Easy",
      },
      lesson("board-roads", "The roads, the roundabout and the lines", "Easy", [
        "roads",
        "roundabout-parts",
        "lines",
      ]),
      slides("kerbs", "Kerbs, the central reserve and the gap", [
        { feature: "yellow-kerb" },
        { feature: "central-reserve" },
        { feature: "u-turn-gap" },
      ]),
      slides("stops", "Stop lines, give way lines and crossings", [
        { feature: "stop-line" },
        { feature: "give-way-line" },
        { feature: "crossing" },
      ]),
      slides("parking-zone", "The parking zone", [
        { feature: "parking-aisle" },
        { feature: "angle-parking" },
        { feature: "flush-parking" },
      ]),
    ],
  },
  {
    id: "lanes",
    title: "Lanes",
    blurb:
      "Count your lanes from the kerb, and learn each lane's options: 2124 and 215.",
    levels: [
      lesson("lanes-and-angles-board", "Lanes and angles", "Easy", [
        "lane-numbers",
      ]),
      // Split like the three-lane road below (owner, 2026-11-24): the outer
      // lanes, then the innermost lane on its own, where the U-turn, the
      // Q-turn and the full circle are.
      {
        kind: "lanes",
        id: "four-lane-1-3",
        title: "The four-lane road: lanes 1 to 3",
        difficulty: "Easy",
        arm: "S",
        lanes: [1, 2, 3],
        formerly: "four-lane",
      },
      {
        kind: "lanes",
        id: "four-lane-4",
        title: "The four-lane road: lane 4",
        difficulty: "Medium",
        arm: "S",
        lanes: [4],
        formerly: "four-lane",
      },
      // One level of eight cars lost most of the learners who started it
      // (PostHog, 2026-11-24: 6 of 15 finished; those who stopped had driven
      // one or two). Two shorter ones, so a level is done sooner.
      {
        kind: "lanes",
        id: "three-lane-1-2",
        title: "The three-lane road: lanes 1 and 2",
        difficulty: "Easy",
        arm: "W",
        lanes: [1, 2],
        formerly: "three-lane",
      },
      {
        kind: "lanes",
        id: "three-lane-3",
        title: "The three-lane road: lane 3",
        difficulty: "Medium",
        arm: "W",
        lanes: [3],
        formerly: "three-lane",
      },
      slides("changing-lanes", "Changing lanes", [
        {
          title: "Only where the lines are broken",
          note: "A white broken line means you may change lanes or overtake if the road is clear and safe. Back from the roundabout the lines are broken, so that is where you get into the lane for your turn.",
          at: "broken-lines",
        },
        {
          title: "Mirrors, signal, then move",
          note: "Check your mirrors, signal for 3 seconds, then move across one lane at a time.",
          at: "broken-lines",
        },
        {
          title: "Too late at the continuous lines",
          note: "A white continuous line means no changing lanes and no overtaking: you stay in your lane. If it is the wrong lane for your turn, do not cut across: go where your lane goes and take the longest correct route.",
          at: "continuous-lines",
        },
      ]),
    ],
  },
  {
    id: "roundabout",
    title: "The roundabout",
    blurb:
      "Keep left, maintain your lane, mind the minus 1 rule, then every turn from both roads.",
    levels: [
      slides("roundabout-rules", "The roundabout rules", [
        {
          title: "Three parts",
          note: "The roundabout has three parts. The traffic island is the green part in the middle, which controls how vehicles move round it. The innermost lane, lane 4, runs beside it. The space is lanes 3, 2 and 1. Lanes are counted from the outermost to the innermost.",
          at: "island",
        },
        {
          title: "Only the innermost lane goes all the way round",
          note: "Lane 4 is the only lane that may make a full circle (360°) from the four-lane road, and the only one that may make a 270° turn from the three-lane road. Lanes 3, 2 and 1 may not make a full circle, and lane 4 goes round once only, never twice.",
          at: "island",
        },
        {
          title: "Keep left, go round clockwise",
          note: "You turn left onto the roundabout and go round the island clockwise. Traffic already on it comes from your right and goes first: join when there is a gap.",
          at: "roundabout",
        },
        {
          title: "Five things you never do on it",
          note: "No stopping, no changing lanes, no parking, no overtaking and no waiting. Once you are on it, keep moving in your lane until your exit. A brief pause is fine, but standing still for more than a few seconds costs a star.",
          at: "roundabout",
        },
        {
          title: "Maintain your lane to exit",
          note: "Keep your lane round the roundabout and out. From lane 3 or 4 of the four-lane road onto the three-lane road, use the minus 1 rule: lane 3 exits into lane 2, lane 4 into lane 3. Lane 3 of the three-lane road shifts to lane 4 for its last three options.",
          at: "roundabout",
        },
        {
          title: "The common mistakes",
          note: "Approaching the roundabout in the wrong lane, leaving it in the wrong lane, changing lanes on it, and getting the traffic lights wrong. Choose your lane before the continuous lines and you avoid the first three.",
          at: "roundabout",
        },
      ]),
      lesson(
        "roundabout-ways",
        "Straight on and left at the roundabout",
        "Easy",
        ["watch-straight-over", "watch-first-exit"],
      ),
      drive("straight", "Go straight", "Easy"),
      drive("left", "Turn left", "Easy"),
      drive("right", "Turn right", "Easy"),
      watch("wrong-lane", "In the wrong lane, with room to move", "Easy"),
      watch("come-back", "U-turn, right round and back", "Medium"),
      drive("back", "U-turn", "Medium"),
      drive("behind-red", "Behind the red car", "Medium"),
      drive("three-lane-right", "Right from the three-lane road", "Medium"),
      drive("three-lane-back", "U-turn on the three-lane road", "Hard"),
    ],
  },
  {
    id: "routes",
    title: "Routes",
    blurb:
      "Shortest without parking, longest if needed, parking last. Then routes across the board.",
    levels: [
      slides(
        "route-rules",
        "The three route rules",
        [
          { rule: "shortest", at: "dual-carriageway" },
          { rule: "longest", at: "continuous-lines" },
          { rule: "last_resort", at: "parking-aisle" },
        ],
        "Medium",
      ),
      slides(
        "the-gap",
        "Turning back through the gap",
        [
          {
            title: "Get beside the reserve first",
            note: "A gap in the central reserve is an exit from the main road, or a U-turn onto the other side. To turn back through it, be in the lane beside the reserve before you reach it. Move across where the lines are broken.",
            at: "u-turn-gap",
          },
          {
            title: "Give way, then join",
            note: "Traffic on the side you are joining goes first. Turn through the gap and carry on in the lane beside the reserve.",
            at: "u-turn-gap",
          },
        ],
        "Medium",
      ),
      drive("turn-back", "Turn back", "Medium"),
      watch("long-way-round", "Rule 2: the longest correct route", "Hard"),
      drive("long-way-round", "The longest correct route", "Hard"),
      watch("right-to-two-way", "Right, then onto the two-way road", "Medium"),
      drive("to-two-way", "Right, then the two-way road", "Medium"),
      watch("street", "Down the street to the two-way road", "Medium"),
      drive("down-the-street", "Down the street", "Medium"),
      watch(
        "two-way-to-dual",
        "From the two-way road to the dual carriageway",
        "Medium",
      ),
      drive("from-two-way", "Back to the dual carriageway", "Medium"),
      watch("across-town", "Across the board", "Hard"),
      watch("round-the-block", "Round the block and back north", "Hard"),
      slides(
        "blocked-roads",
        "When a road is blocked",
        [
          {
            title: "An upside-down car closes the way",
            note: "An instructor turns a toy car upside down to block a lane, an exit, a gap or a whole road. That way is closed for the task.",
            at: "dual-carriageway",
            block: "lane",
          },
          {
            title: "Never touch it or squeeze past",
            note: "Do not bump the upside-down car, and do not cross a continuous line to get round it. Changing lanes on the roundabout to pass one is still not allowed.",
            at: "roundabout",
            block: "ring",
          },
          {
            title: "Take the next correct route",
            note: "Look for the block before you set off. Then use the same three route rules on the roads that are still open: the shortest correct route without parking, the longest correct route if needed, and parking only as a last option.",
            at: "u-turn-gap",
            block: "gap",
          },
        ],
        "Medium",
      ),
      drive("blocked-lane", "A lane is blocked", "Medium"),
      drive("blocked-exit", "An exit is blocked", "Hard"),
      drive("blocked-ring", "A lane on the roundabout is blocked", "Hard"),
      drive("blocked-gap", "The gap is blocked", "Hard"),
      drive("blocked-street", "The street is blocked", "Hard"),
      drive("blocked-gaps", "Both gaps are blocked", "Hard"),
      drive("blocked-lane-exit", "Lane 4 and the exit are blocked", "Hard"),
    ],
  },
  {
    id: "parking",
    title: "Parking",
    blurb:
      "Angle bays for saloons, flush boxes on the left: in, and out again.",
    levels: [
      slides("parking-rules", "The parking rules", [
        {
          title: "Angle parking: saloons, from the far end",
          note: "Angle parking, also called ample or controlled parking, is strictly for small cars: saloons. Park from the farthest end, in the farthest free bay.",
          at: "angle-parking",
        },
        {
          title: "Angle parking: forward in, reverse out",
          note: "Park by forward gear, nose first, and leave by reverse, giving way to anything in the aisle. On our board the aisle is two-way, with a way in and out at each end.",
          at: "parking-aisle",
        },
        {
          title: "Flush parking: on the left, uncontrolled",
          note: "Flush parking, also called parallel parking, is on the left side of the road in the direction of traffic. It has no security, so it is uncontrolled. All vehicles may use it except tractors and trailers.",
          at: "flush-parking",
        },
        {
          title: "Flush parking: reverse in, drive out",
          note: "Park from the farthest end by reverse: drive just past the box, stop, and reverse into it. It has an entry, but leave space for the exit. Leave by driving forward.",
          at: "flush-parking",
        },
        {
          title: "Take the farthest free bay",
          note: "Parked cars fill a row from one end. Take the farthest bay that is free, and finish with the whole car inside the lines and straight.",
          at: "angle-parking",
        },
        { rule: "last_resort", at: "parking-aisle" },
      ]),
      watch("park-angle", "Drive into an angle bay", "Easy"),
      drive("park-angle", "Angle parking", "Easy"),
      watch("leave-angle-reverse", "Reverse out of an angle bay", "Medium"),
      drive("leave-angle", "Reverse out of the bay", "Medium"),
      watch("park-flush-reverse", "Reverse into flush parking", "Medium"),
      drive("park-flush", "Flush parking", "Medium"),
      watch("leave-flush", "Pull out of flush parking", "Easy"),
      drive("leave-flush", "Pull out of flush parking", "Easy"),
      drive("blocked-parking", "The way into the parking is blocked", "Hard"),
      slides(
        "parking-last-resort",
        "When the parking is the only way",
        [
          {
            title: "Every other way is closed",
            note: "Sometimes upside-down cars and continuous lines close every way but one, and that one goes through the parking area. Then, and only then, you drive through it. That is Rule 3: parking only as a last option.",
            at: "roundabout",
            block: "ring",
          },
          {
            title: "Pass through, don't park",
            note: "Drive along the aisle at its slow speed and out at the other end, giving way where it meets the road. You are only passing through: do not stop in a bay.",
            at: "parking-aisle",
          },
          { rule: "last_resort", at: "parking-aisle" },
        ],
        "Hard",
      ),
      drive("parking-only", "Only the parking is left", "Hard"),
      drive("parking-only-long", "The long way, through the parking", "Hard"),
    ],
  },
  {
    id: "mock",
    title: "Mock test",
    blurb: "Five tasks picked for you, mixed from everything above.",
    levels: [
      {
        kind: "mock",
        id: "mock-test",
        title: "Five tasks, mixed",
        difficulty: "Hard",
      },
    ],
  },
];

let count = 0;
export const UNITS: readonly Unit[] = UNIT_DEFS.map((unit) => ({
  ...unit,
  levels: unit.levels.map((level) => ({
    ...level,
    n: ++count,
    unit: unit.id,
  })),
}));

export const ALL_LEVELS: readonly Level[] = UNITS.flatMap((u) => u.levels);
/** The levels that can be finished. The mock test is not one of them. */
export const COURSE_LEVELS: readonly Level[] = ALL_LEVELS.filter(
  (l) => l.kind !== "mock",
);
export const MOCK_LEVEL_ID = "mock-test";

/** The ids a level had before (`formerly`), as a list. */
export function formerIds(
  level: Pick<LevelBase, "formerly">,
): readonly string[] {
  if (!level.formerly) return [];
  return typeof level.formerly === "string" ? [level.formerly] : level.formerly;
}

/** The levels a lesson took the place of (`replaces`); none for the rest. */
export function replacedIds(level: Level): readonly string[] {
  return level.kind === "lesson" ? level.replaces : [];
}

export function levelById(id: string | null | undefined): Level | undefined {
  if (!id) return undefined;
  return (
    ALL_LEVELS.find((l) => l.id === id) ??
    // An old link to a level since renamed or split: the first of its parts.
    ALL_LEVELS.find((l) => formerIds(l).includes(id)) ??
    // An old link to a level a lesson took the place of: the lesson.
    ALL_LEVELS.find((l) => replacedIds(l).includes(id))
  );
}

export function unitOf(level: Level): Unit {
  return UNITS.find((u) => u.id === level.unit) ?? UNITS[0]!;
}

/** What the saved progress needs to hold to say which levels are done. */
export type CourseProgress = {
  learned?: readonly string[];
  bestStars: Readonly<Record<string, number>>;
  /** Each task's best score, 0 to 1,000, where it was kept. */
  bestScores?: Readonly<Record<string, { score: number }>>;
  /** Levels finished on one calendar day (`YYYY-MM-DD`), for the day's goal. */
  daily?: { day: string; done: number };
  /** The best mock test so far: tasks driven clean, out of how many. */
  mockBest?: { clean: number; total: number; day: string };
};

/** A small goal for one sitting: this many levels in a day. */
export const DAILY_GOAL = 3;

/** How a finished "slides" or "lanes" level is written in `learned`. */
export const learnedKey = (level: Level) => `lv:${level.id}`;

/** Finished under its id or any id it had before. */
function learnedAny(level: Level, saved: CourseProgress): boolean {
  if (!saved.learned) return false;
  return [level.id, ...formerIds(level)].some((id) =>
    saved.learned!.includes(`lv:${id}`),
  );
}

/**
 * Done means: read to the last card, watched to the end, or driven to a pass.
 * Lessons watched and tasks passed before there were levels count too.
 */
export function levelDone(level: Level, saved: CourseProgress): boolean {
  switch (level.kind) {
    case "drive":
      return (saved.bestStars[level.challenge] ?? 0) > 0;
    case "watch":
      return Boolean(saved.learned?.includes(level.demo));
    case "lesson":
      // Finished as the lesson, or every level it took the place of was
      // finished before (a watch level is written by its demo's id).
      return (
        Boolean(saved.learned?.includes(`lv:${level.id}`)) ||
        (level.replaces.length > 0 &&
          level.replaces.every((id) =>
            id.startsWith("watch-")
              ? Boolean(saved.learned?.includes(id.slice("watch-".length)))
              : Boolean(saved.learned?.includes(`lv:${id}`)),
          ))
      );
    case "mock":
      return false;
    case "warmup":
      // Anyone who has passed a driving task has had their first drive.
      return (
        learnedAny(level, saved) ||
        Object.values(saved.bestStars).some((stars) => stars > 0)
      );
    default:
      return learnedAny(level, saved);
  }
}

export function doneCount(saved: CourseProgress): number {
  return COURSE_LEVELS.filter((l) => levelDone(l, saved)).length;
}

/**
 * How much of the course is in hand, 0 to 100. A level read or watched counts
 * in full. A driving level counts by its best stars, so a pass with mistakes
 * leaves something to come back for.
 */
export function readiness(saved: CourseProgress): number {
  let points = 0;
  for (const level of COURSE_LEVELS) {
    if (level.kind === "drive") {
      points += Math.min(3, saved.bestStars[level.challenge] ?? 0) / 3;
    } else if (levelDone(level, saved)) {
      points += 1;
    }
  }
  return Math.round((points / COURSE_LEVELS.length) * 100);
}

/**
 * The driving level to drive again: the fewest stars under three once
 * passed, and between equal stars the lowest best score. Stars come from the
 * score as a percentage, a lesson's way (`board/score.ts`), so a level on 2
 * stars at 71% is weaker than one at 88%.
 */
export function weakestDrive(saved: CourseProgress): Level | undefined {
  let worst: Level | undefined;
  let fewest = 3;
  let lowest = Number.POSITIVE_INFINITY;
  for (const level of COURSE_LEVELS) {
    if (level.kind !== "drive") continue;
    const stars = saved.bestStars[level.challenge] ?? 0;
    if (stars <= 0 || stars >= 3 || stars > fewest) continue;
    // A pass with no score kept (an older one) ranks after any that has one.
    const score = saved.bestScores?.[level.challenge]?.score ?? 1000;
    if (stars < fewest || score < lowest) {
      fewest = stars;
      lowest = score;
      worst = level;
    }
  }
  return worst;
}

/** Where Continue goes: the first level not done yet, then the mock test. */
export function nextLevel(saved: CourseProgress): Level {
  return (
    COURSE_LEVELS.find((l) => !levelDone(l, saved)) ??
    ALL_LEVELS[ALL_LEVELS.length - 1]!
  );
}

/**
 * Where a level stands for this learner, to show at a glance:
 * - `done`: finished.
 * - `next`: the first level not done, where Continue goes.
 * - `open`: not done, but at or before the frontier: the first level not done,
 *   or the one after the farthest done (a learner who skipped ahead and
 *   finished level 14 has 15 open, and 12 and 13 stay open behind them).
 * - `locked`: past the frontier. Locked levels can still be opened after a
 *   "Skip ahead?", and any link straight to a level opens it.
 * The mock test is never locked: it can be taken any time.
 */
export type LevelState = "done" | "next" | "open" | "locked";

/** The index in `ALL_LEVELS` of the last level that is not locked. */
function frontier(saved: CourseProgress): number {
  let farthest = -1;
  COURSE_LEVELS.forEach((l) => {
    if (levelDone(l, saved)) farthest = ALL_LEVELS.indexOf(l);
  });
  return Math.max(ALL_LEVELS.indexOf(nextLevel(saved)), farthest + 1);
}

export function levelState(level: Level, saved: CourseProgress): LevelState {
  if (levelDone(level, saved)) return "done";
  const next = nextLevel(saved);
  if (level.id === next.id && level.kind !== "mock") return "next";
  if (level.kind === "mock") return "open";
  return ALL_LEVELS.indexOf(level) <= frontier(saved) ? "open" : "locked";
}

/**
 * Where a unit stands: `done` when every level is, `current` when it holds the
 * next level, `locked` when every level in it is, `open` otherwise.
 */
export type UnitState = "done" | "current" | "open" | "locked";

export function unitState(unit: Unit, saved: CourseProgress): UnitState {
  if (unit.id === "mock") return "open";
  const states = unit.levels.map((l) => levelState(l, saved));
  if (states.every((s) => s === "done")) return "done";
  if (states.includes("next")) return "current";
  if (states.every((s) => s === "locked")) return "locked";
  return "open";
}

/** The level after this one in the list, whether or not it is done. */
export function levelAfter(level: Level): Level | undefined {
  return ALL_LEVELS[ALL_LEVELS.indexOf(level) + 1];
}

/** The level before this one in the list. The first level has none. */
export function levelBefore(level: Level): Level | undefined {
  const i = ALL_LEVELS.indexOf(level);
  return i > 0 ? ALL_LEVELS[i - 1] : undefined;
}

export const KIND_LABEL: Record<LevelKind, string> = {
  warmup: "Drive",
  slides: "Learn",
  lanes: "Learn",
  watch: "Watch",
  lesson: "Lesson",
  drive: "Drive",
  mock: "Drive",
};
