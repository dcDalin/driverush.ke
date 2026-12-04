/**
 * Each demo learner's practice as the phone records it (owner, 2026-11-30):
 * level opens and completions, driving attempts with their mistakes, mock
 * tests, signs graded and time spent, over the last few weeks. Worked out
 * from the learner's ordinal so every run gives the same story, and shaped
 * by one of five kinds of learner the dashboards must tell apart:
 *
 *   steady    practises most days, about half way through the course
 *   inactive  made a start, then has not practised for over a week
 *   stuck     keeps failing the next driving task
 *   ready     through the course with good stars: ready for the test
 *   new       started a day or two ago
 *
 * The seed sends these through the same insert the phone uses
 * (`private.ingest_learner_events`), so the tables are built the real way.
 */
import { COURSE_LEVELS, learnedKey, type Level } from "~/lib/board/curriculum";
import {
  type BestScore,
  type FirstScore,
  SCORE_VERSION,
} from "~/lib/board/score";
import { kenyaDay } from "~/lib/daily-drive";
import { LEVEL_REVISIONS } from "~/lib/progress/catalog-revisions.gen";

import { hashFraction01 } from "./progress";

export type Practice = "steady" | "inactive" | "stuck" | "ready" | "new";

/** Learners the dashboards' screenshots and tests count on. */
const NAMED: Readonly<Record<string, Practice>> = {
  "baraka@learner.test": "ready",
  "cynthia@learner.test": "stuck",
  "joy@learner.test": "inactive",
  "kevin@learner.test": "steady",
  "lilian@learner.test": "steady",
  "samuel@learner.test": "new",
  "tabitha@learner.test": "ready",
  "victor@learner.test": "stuck",
  "winnie@learner.test": "inactive",
};
const POOL: readonly Practice[] = [
  "steady",
  "steady",
  "inactive",
  "stuck",
  "ready",
  "new",
];

export function practiceFor(email: string, ordinal: number): Practice {
  return (
    NAMED[email] ??
    POOL[Math.floor(hashFraction01(ordinal, "practice") * POOL.length)] ??
    "steady"
  );
}

/** One event as the phone sends it, before the seed picks its track. */
export type SeedEvent = {
  id: string;
  kind:
    | "level_started"
    | "level_completed"
    | "task_attempt"
    | "mock_finished"
    | "sign_graded"
    | "practice_time"
    | "block_answered";
  at: number;
  level?: string;
  challenge?: string;
  sign?: string;
  rev?: number;
  payload: Record<string, unknown>;
  app: string;
  device: string;
  session: string;
};

/** A theory lesson as the seed plays it (from the catalog). */
export type SeedLesson = {
  id: string;
  /** The chapter's road test, when this is the chapter's last lesson. */
  roadTest?: string;
  blocks: { id: string; hash: string; scored: boolean; skills: string[] }[];
};

export type PracticePlan = {
  practice: Practice;
  events: SeedEvent[];
  /** Each level finished, in course order, with when. */
  /** A passed drive's stars, score (0 to 1,000) and time (ms). */
  done: {
    level: Level;
    at: number;
    stars?: number;
    score?: number;
    ms?: number;
  }[];
  /** The Nairobi days practised, oldest first. */
  days: string[];
};

const MINUTE = 60_000;
const DAY = 86_400_000;
const NAIROBI_MS = 3 * 60 * MINUTE;
const FAULTS = [
  "solid_line",
  "kerb",
  "roundabout_lane_change",
  "wrong_lane",
  "stop_line",
  "exit_lane",
  "missed_exit",
  "wrong_exit",
] as const;

/** A uuid made from the learner and a counter, so reruns give the same ids. */
function seededId(ordinal: number, n: number) {
  const hex = (salt: string) =>
    Math.floor(hashFraction01(ordinal * 100_000 + n, salt) * 0xffffffff)
      .toString(16)
      .padStart(8, "0");
  const a = hex("a");
  const b = hex("b");
  const c = hex("c");
  const d = hex("d");
  return `${a}-${b.slice(0, 4)}-4${b.slice(5, 8)}-a${c.slice(1, 4)}-${c.slice(4)}${d}`;
}

/** Index of the first driving level at or after `from`. */
function nextDrive(from: number) {
  for (let i = from; i < COURSE_LEVELS.length; i += 1)
    if (COURSE_LEVELS[i]?.kind === "drive") return i;
  return COURSE_LEVELS.length;
}

function shape(practice: Practice, f: (salt: string) => number) {
  const n = COURSE_LEVELS.length;
  switch (practice) {
    case "steady":
      return {
        levels: Math.round(n * (0.45 + f("lv") * 0.2)),
        firstAgo: 24,
        lastAgo: 0,
        everyDay: 0.75,
      };
    case "inactive":
      return {
        levels: Math.round(n * (0.15 + f("lv") * 0.2)),
        firstAgo: 30,
        lastAgo: 9 + Math.floor(f("gap") * 10),
        everyDay: 0.6,
      };
    case "stuck":
      return {
        levels: nextDrive(Math.round(n * (0.3 + f("lv") * 0.2))),
        firstAgo: 20,
        lastAgo: 0,
        everyDay: 0.7,
      };
    case "ready":
      return { levels: n, firstAgo: 35, lastAgo: 0, everyDay: 0.85 };
    case "new":
      return {
        levels: 2 + Math.floor(f("lv") * 4),
        firstAgo: 1,
        lastAgo: 0,
        everyDay: 1,
      };
  }
}

/** The learner's practice, ending at `now`. */
export function practicePlan(
  email: string,
  ordinal: number,
  signCodes: readonly string[],
  lessons: readonly SeedLesson[] = [],
  now = Date.now(),
): PracticePlan {
  const practice = practiceFor(email, ordinal);
  const f = (salt: string) => hashFraction01(ordinal, salt);
  const { levels, firstAgo, lastAgo, everyDay } = shape(practice, f);
  const device = seededId(ordinal, 0);
  let counter = 1;
  const events: SeedEvent[] = [];
  const add = (
    e: Omit<SeedEvent, "id" | "app" | "device" | "session">,
    session: string,
  ) =>
    events.push({
      ...e,
      id: seededId(ordinal, counter++),
      app: "seed",
      device,
      session,
    });

  // The days practised: the first and last always, most in between.
  const ago: number[] = [];
  for (let d = firstAgo; d >= lastAgo; d -= 1)
    if (
      d === firstAgo ||
      d === lastAgo ||
      hashFraction01(ordinal * 1000 + d, "day") < everyDay
    )
      ago.push(d);

  const today = Date.parse(`${kenyaDay(now)}T00:00:00Z`) - NAIROBI_MS;
  const done: PracticePlan["done"] = [];
  const boxes = new Map<string, number>();
  const skillBoxes = new Map<string, number>();
  let nextLesson = 0;
  let next = 0;
  for (const [k, d] of ago.entries()) {
    const session = seededId(ordinal, 50_000 + d);
    // Evenings, 5 to 8 pm Nairobi; today, the last few hours.
    let t =
      d === 0
        ? now - 3 * 60 * MINUTE + Math.floor(f(`t${d}`) * 60) * MINUTE
        : today -
          d * DAY +
          (17 * 60 +
            Math.floor(hashFraction01(ordinal * 1000 + d, "t") * 120)) *
            MINUTE;
    const start = t;
    // Levels for this day, so the course is spread over the days practised.
    const until = Math.round((levels * (k + 1)) / ago.length);
    for (; next < until; next += 1) {
      const level = COURSE_LEVELS[next];
      if (!level) break;
      const rev = LEVEL_REVISIONS[level.id] ?? 1;
      add(
        { kind: "level_started", at: t, level: level.id, rev, payload: {} },
        session,
      );
      t += MINUTE;
      let stars: number | undefined;
      let score: number | undefined;
      let ms: number | undefined;
      if (level.kind === "drive") {
        const g = (salt: string) => hashFraction01(ordinal * 100 + next, salt);
        const fails = Math.floor(g("fails") * (practice === "ready" ? 2 : 3));
        for (let i = 0; i < fails; i += 1) {
          const rule =
            FAULTS[Math.floor(g(`rule${i}`) * FAULTS.length)] ?? "kerb";
          add(
            {
              kind: "task_attempt",
              at: t,
              level: level.id,
              challenge: level.challenge,
              rev,
              payload: {
                context: "level",
                outcome: g(`o${i}`) < 0.6 ? "stopped" : "missed",
                stars: 0,
                score: 0,
                ms: 20_000 + Math.floor(g(`m${i}`) * 40_000),
                clean: false,
                hinted: false,
                faults: [{ rule, sev: "serious" }],
              },
            },
            session,
          );
          t += 2 * MINUTE;
        }
        stars =
          practice === "ready"
            ? 2 + Math.round(g("stars"))
            : 1 + Math.floor(g("stars") * 3);
        const small = stars < 3 ? [{ rule: "wrong_lane", sev: "small" }] : [];
        score = 300 + stars * 200 + Math.floor(g("score") * 100);
        ms = 30_000 + Math.floor(g("ms") * 60_000);
        add(
          {
            kind: "task_attempt",
            at: t,
            level: level.id,
            challenge: level.challenge,
            rev,
            payload: {
              context: "level",
              outcome: "passed",
              stars,
              score,
              ms,
              clean: small.length === 0,
              hinted: false,
              faults: small,
            },
          },
          session,
        );
        t += 2 * MINUTE;
      } else {
        t += (level.kind === "watch" ? 4 : 2) * MINUTE;
      }
      add(
        {
          kind: "level_completed",
          at: t,
          level: level.id,
          rev,
          payload: { kind: level.kind },
        },
        session,
      );
      done.push({
        level,
        at: t,
        ...(stars === undefined ? {} : { stars }),
        ...(score === undefined || ms === undefined ? {} : { score, ms }),
      });
      t += MINUTE;
    }

    // Stuck: tries the next driving task, and fails, on the last few days.
    if (practice === "stuck" && k >= ago.length - 3) {
      const level = COURSE_LEVELS[levels];
      if (level?.kind === "drive") {
        for (let i = 0; i < 2; i += 1) {
          add(
            {
              kind: "task_attempt",
              at: t,
              level: level.id,
              challenge: level.challenge,
              rev: LEVEL_REVISIONS[level.id] ?? 1,
              payload: {
                context: "level",
                outcome: i === 0 ? "stopped" : "missed",
                stars: 0,
                score: 0,
                ms: 25_000,
                clean: false,
                hinted: false,
                faults: [
                  {
                    rule: FAULTS[(k + i) % FAULTS.length] ?? "kerb",
                    sev: "serious",
                  },
                ],
              },
            },
            session,
          );
          t += 3 * MINUTE;
        }
      }
    }

    // Ready: a mock test most days in the last week.
    if (
      practice === "ready" &&
      d <= 6 &&
      hashFraction01(ordinal * 1000 + d, "mock") < 0.6
    ) {
      const clean =
        3 + Math.floor(hashFraction01(ordinal * 1000 + d, "clean") * 3);
      add(
        {
          kind: "mock_finished",
          at: t,
          level: "mock-test",
          payload: { total: 5, clean },
        },
        session,
      );
      t += 8 * MINUTE;
    }

    add(
      {
        kind: "practice_time",
        at: t,
        payload: {
          surface: "board",
          seconds: Math.min(1800, Math.round((t - start) / 1000) + 60),
        },
      },
      session,
    );

    // Signs on about half the days: a few graded in the Pelican trainer.
    if (
      signCodes.length > 0 &&
      hashFraction01(ordinal * 1000 + d, "signs") < 0.5
    ) {
      const count =
        5 + Math.floor(hashFraction01(ordinal * 1000 + d, "count") * 8);
      const signStart = t;
      for (let i = 0; i < count; i += 1) {
        const code = signCodes[(ordinal * 7 + k * 5 + i) % signCodes.length];
        if (!code) continue;
        const knew = hashFraction01(ordinal * 1000 + d * 50 + i, "knew") < 0.7;
        const box = knew ? Math.min(5, (boxes.get(code) ?? 0) + 1) : 0;
        boxes.set(code, box);
        t += 20_000;
        add(
          {
            kind: "sign_graded",
            at: t,
            sign: code,
            payload: {
              trainer: "pelican",
              result: knew ? "knew" : "missed",
              box,
            },
          },
          session,
        );
      }
      add(
        {
          kind: "practice_time",
          at: t,
          payload: {
            surface: "pelican",
            seconds: Math.round((t - signStart) / 1000) + 30,
          },
        },
        session,
      );
    }

    // A theory lesson on some days: the next one, block by block.
    const lesson = lessons[nextLesson];
    if (lesson && hashFraction01(ordinal * 1000 + d, "theory") < 0.4) {
      nextLesson += 1;
      const lessonStart = t;
      // One go, or two: some learners redo a lesson at once for a better
      // score (owner, 2026-12-03), and do better the second time. Every go
      // has its attempt id, so schools see goes, first go and best.
      const goes = hashFraction01(ordinal * 1000 + d, "redo") < 0.35 ? 2 : 1;
      for (let go = 0; go < goes; go += 1) {
        const attempt = seededId(ordinal, 70_000 + d * 4 + go);
        if (go > 0) t += 2 * MINUTE;
        add(
          {
            kind: "level_started",
            at: t,
            level: lesson.id,
            rev: LEVEL_REVISIONS[lesson.id],
            payload: { kind: "lesson", attempt },
          },
          session,
        );
        const scores: number[] = [];
        for (const [i, block] of lesson.blocks.entries()) {
          t += 25_000;
          const right =
            hashFraction01(ordinal * 1000 + d * 50 + i + go * 7, "right") <
            (go === 0 ? 0.75 : 0.93);
          const score = !block.scored || right ? 100 : 50;
          if (block.scored) scores.push(score);
          const tries = score === 100 ? 1 : 2;
          const skills = block.skills.map((id) => {
            const box = right
              ? Math.min(5, (skillBoxes.get(id) ?? 0) + 1)
              : Math.max(0, (skillBoxes.get(id) ?? 0) - 1);
            skillBoxes.set(id, box);
            return { id, box };
          });
          add(
            {
              kind: "block_answered",
              at: t,
              level: lesson.id,
              rev: LEVEL_REVISIONS[lesson.id],
              payload: {
                attempt,
                block: block.id,
                hash: block.hash,
                score,
                tries,
                revealed: false,
                seconds: 25,
                skills: block.scored ? skills : [],
              },
            },
            session,
          );
        }
        // The lesson's score and stars, as the phone works them out.
        const lessonScore = scores.length
          ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
          : 100;
        const stars = lessonScore >= 90 ? 3 : lessonScore >= 70 ? 2 : 1;
        t += 10_000;
        add(
          {
            kind: "level_completed",
            at: t,
            level: lesson.id,
            rev: LEVEL_REVISIONS[lesson.id],
            payload: { kind: "lesson", attempt, score: lessonScore, stars },
          },
          session,
        );
        // Full marks the first time: nothing to redo.
        if (lessonScore >= 100) break;
      }
      // The chapter's road test, passed by most who finish its lessons.
      if (
        lesson.roadTest &&
        hashFraction01(ordinal * 1000 + d, "road-test") < 0.7
      ) {
        t += 4 * MINUTE;
        add(
          {
            kind: "level_completed",
            at: t,
            level: lesson.roadTest,
            rev: LEVEL_REVISIONS[lesson.roadTest],
            payload: { kind: "road_test", right: 7, total: 8 },
          },
          session,
        );
      }
      add(
        {
          kind: "practice_time",
          at: t,
          payload: {
            surface: "theory",
            seconds: Math.min(1800, Math.round((t - lessonStart) / 1000)),
          },
        },
        session,
      );
    }
  }

  return {
    practice,
    events,
    done,
    days: ago.map((d) => kenyaDay(today - d * DAY + 12 * 60 * MINUTE)),
  };
}

/** The board store as the phone saves it, with these levels done. */
export function boardBlob(done: PracticePlan["done"]) {
  const learned: string[] = [];
  const bestStars: Record<string, number> = {};
  // A passed drive's best, first and times, as the board saves them (the
  // levels list and a done level's cover show them): one pass each here.
  const bestScores: Record<string, BestScore> = {};
  const firstScores: Record<string, FirstScore> = {};
  const plays: Record<string, number> = {};
  for (const { level, stars, score, ms, at } of done) {
    if (level.kind === "drive") {
      bestStars[level.challenge] = stars ?? 1;
      if (score !== undefined && ms !== undefined) {
        bestScores[level.challenge] = {
          v: SCORE_VERSION,
          score,
          ms,
          par: 45_000,
          faults: (stars ?? 1) < 3 ? 1 : 0,
          hinted: false,
        };
        firstScores[level.challenge] = { score, at };
        plays[level.challenge] = 1;
      }
    } else if (level.kind === "watch") learned.push(level.demo);
    else learned.push(learnedKey(level));
  }
  return {
    state: {
      learned,
      bestStars,
      progress: {},
      bestScores,
      firstScores,
      plays,
      places: {},
      homes: {},
    },
    version: 1,
  };
}

/** The streak store as the phone saves it, from the days practised. */
export function streakBlob(days: readonly string[]) {
  let run = 0;
  let best = 0;
  let prev: number | undefined;
  for (const day of days) {
    const n = Math.round(Date.parse(`${day}T00:00:00Z`) / DAY);
    run = prev !== undefined && n === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = n;
  }
  return { days: run, best, lastDay: days.at(-1) ?? null };
}
