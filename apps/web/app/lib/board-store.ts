/**
 * The Model Town Board trainer's store, built like `pelican-store.ts`: persisted
 * progress and settings, plus the run in flight. The car itself is not in here.
 * It moves sixty times a second in `board/runtime.ts`, and this store only hears
 * about it when the referee calls a mistake or a pass.
 */
import type { BoardCarSetting } from "@workspace/board-core/cars";
import {
  BOARD_CHALLENGES,
  BOARD_ROUND_SIZE,
  type BoardChallenge,
  FREE_DRIVE,
  hasParkedCars,
  isFreeDrive,
} from "@workspace/board-core/challenges";
import type { ArmId } from "@workspace/board-core/geometry";
import { shuffleParkingLayout } from "@workspace/board-core/parking-layouts";
import {
  type Fault,
  type FaultId,
  STOPS_ALWAYS,
} from "@workspace/board-core/referee";
import {
  challengeRoute,
  ROUTE_COLOR,
  taskParks,
} from "@workspace/board-core/route-demos";
import {
  ALL_RULES,
  type RuleSet,
  rulesFrom,
} from "@workspace/board-core/rules";
import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";

import { analytics } from "./analytics";
import {
  learnedKey,
  type Level,
  levelById,
  levelDone,
  unitOf,
} from "./board/curriculum";
import type { Seat } from "./board/joystick";
import {
  pickable,
  queueCars,
  queueChallenge,
  type QueuePose,
} from "./board/lane-queue";
import {
  beginChallenge,
  car,
  deviation,
  drivenMetres,
  elapsedSeconds,
  goalWay,
  hasMoved,
  judging,
  setBack,
  setRules,
  stopDriving,
  trail,
} from "./board/runtime";
import {
  beats,
  type BestScore,
  driveStars,
  type FirstScore,
  OFF_ROUTE_SCORE,
  parSeconds,
  SCORE_VERSION,
  scoreFor,
} from "./board/score";
import {
  fitTable,
  forgetDriveZoom,
  releaseCamera,
  useStage,
} from "./board/stage";
import { boardFeelWith, warmBoardSounds } from "./board/touch-feel";
import { FIRST_DRIVE } from "./board/warmup";
import { applyGrade, type SignProgress } from "./pelican-progress";
import { bumpPracticeStreak, dayKey } from "./practice-streak";
import { emitEvent } from "./progress/events/emit";
import { stopAllSfx } from "./sounds";
import { pickRound } from "./trainer-rounds";

export type BoardQuality = "auto" | "low" | "high";
export type BoardSettings = {
  sound: boolean;
  quality: BoardQuality;
  /**
   * Which side of the table the learner stands at. Left out until they choose:
   * the bottom on a tall screen, the right-hand side on a wide one.
   */
  seat?: Seat;
  /** Hold the lane the car is in. On unless switched off. */
  assist?: boolean;
  /** Which car to drive. Left out, or "random", is a different one each visit. */
  car?: BoardCarSetting;
  /** The first-drive tips have been read or skipped. */
  coached?: boolean;
  /**
   * The rules free drive judges (`@workspace/board-core/rules`), each group on unless
   * switched off. Tasks always judge every rule.
   */
  rules?: Partial<RuleSet>;
};
export const DEFAULT_BOARD_SETTINGS: BoardSettings = {
  sound: true,
  quality: "auto",
};

/** "watch" is the drive paused while the right way is played back. */
export type BoardPhase =
  "ready" | "driving" | "fault" | "watch" | "passed" | "complete";

/**
 * Driving the tasks, learning the board with no task on, or a level of the
 * course that is read or watched and not driven.
 */
export type BoardMode = "drive" | "learn" | "level";

/**
 * A lane options level in flight: every car of one road is on the table, and
 * the learner drives them home one at a time (`board/lane-queue.ts`).
 */
export type LanesRun = {
  arm: ArmId;
  /** The lanes this level covers, when it is not every lane of the road. */
  only?: readonly number[];
  /** Where each car that has been driven home stopped, by car id. */
  rest: Record<string, QueuePose>;
  /** The car being driven now. */
  picked: string | null;
};

/**
 * `back` means the car was put back a little. `route` means the car has left
 * the task's route: no rule broken, no star lost, but no pass either.
 */
export type BoardNotice = {
  fault: Fault;
  n: number;
  back?: boolean;
  route?: boolean;
  /** Free drive: the car was picked up at the frame and put back on the road. */
  turned?: boolean;
  /** Free drive: a rule was broken and the car drives on. */
  broken?: boolean;
};

/** One thing said in a free drive, for its count and its summary. */
export type FreeEntry = {
  id: FaultId;
  serious: boolean;
  /** The car was put back or turned round. */
  back: boolean;
  seconds: number;
};

/** Free drive keeps this many entries at most: a long drive is still a short list. */
const FREE_LOG_MAX = 300;

type BoardState = {
  // ---- persisted ----
  settings: BoardSettings;
  /** Same boxes as the sign trainers, keyed by challenge id. */
  progress: SignProgress;
  bestStars: Record<string, number>;
  /** The best score on each task, with what it was worked out from. */
  bestScores?: Record<string, BestScore>;
  /** Each task's first pass: its score and when, for "from X% to Y%". */
  firstScores?: Record<string, FirstScore>;
  /** Times each task was passed, for a done level's cover. */
  plays?: Record<string, number>;
  /** Lessons watched to the end. */
  learned?: string[];
  /** Levels finished today, for the day's goal on the Board page. */
  daily?: { day: string; done: number };
  /** The best mock test so far: tasks driven clean, out of how many. */
  mockBest?: { clean: number; total: number; day: string };
  /**
   * When this board was last reset (ms): another phone's older progress is
   * not brought back over it (`mergeStores`).
   */
  resetAt?: number;
  /** The whole course has been finished once, and that has been marked. */
  courseCheered?: boolean;
  /** The card a deck of slides was left at, by level id. */
  places?: Record<string, number>;
  /** The cars already home in a lane options level left part-way, by level id. */
  homes?: Record<string, Record<string, QueuePose>>;
  // ---- transient ----
  overlayOpen: boolean;
  /**
   * A done driving level opened on its cover (the best kept, how often
   * passed): the car on its start line, waiting for Redo or Watch it again.
   */
  cover: boolean;
  mode: BoardMode;
  /** The level of the course that is open, when the game was opened on one. */
  level: string | null;
  /** The line-up of a lane options level, while one is open. */
  lanes: LanesRun | null;
  /** A hint was used on the task in front of the learner. */
  hinted: boolean;
  /** The run is a mock test: a mixed round, not one task or a drill. */
  round: boolean;
  phase: BoardPhase;
  queue: BoardChallenge[];
  pos: number;
  /** Faults on this attempt at the task. The stars count these. */
  faults: number;
  /** Faults on the task over every attempt at it. */
  taskFaults: number;
  /** Which attempt at the task this is, from 1. */
  tries: number;
  fault: Fault | null;
  /**
   * How the car left the task's route on this attempt, once it has. It broke
   * no rule, so the drive goes on, but stopping in the box will not pass.
   */
  offRoute: Fault | null;
  /** The attempt ended in the box after leaving the route: not a pass. */
  missed: boolean;
  /** The score of the drive just finished, and how long it took. */
  lastScore: number | null;
  lastSeconds: number;
  lastPar: number;
  /** That score is the best yet on its task. */
  lastBest: boolean;
  /** The best score on the task before this drive (0 to 1,000); null at a first pass. */
  lastBestBefore: number | null;
  /**
   * A route task passed by another correct way than the answer: "also" as
   * good, "longer" a star down. Null when passed by the answer.
   */
  lastWay: "also" | "longer" | null;
  /**
   * The latest small mistake, shown as a toast. `n` restarts its animation.
   * `back` means the car was put back a little instead of the attempt ending.
   */
  notice: BoardNotice | null;
  noticeCount: number;
  lastStars: number;
  /** Bumped on every (re)start, so the scene knows to snap the camera. */
  attempt: number;
  /** What a free drive has said so far, oldest first. */
  freeLog: FreeEntry[];
  // ---- this run ----
  runClean: string[];
  runFaulted: string[];
  runFaultCount: number;
  runFaultRules: FaultId[];
  runStreak: number;
  runBestStreak: number;
  // ---- actions ----
  /**
   * Start a round, or the given tasks; `level` when they are a course level's.
   * With `cover`, the car waits on its start line under the level's cover.
   */
  start: (
    ids?: readonly string[],
    level?: string,
    opts?: { cover?: boolean },
  ) => void;
  /** From a done level's cover: drive it again, for a better score. */
  go: () => void;
  /** From a done level's cover: watch the right way played on the table. */
  watchAgain: () => void;
  /** After a fault: same challenge, from its start line. */
  retry: () => void;
  /** The learner's own restart while driving. Not a fault. */
  restart: () => void;
  next: () => void;
  exit: () => void;
  /** Open the board to learn it: no task, no clock. */
  learn: () => void;
  /** Drive anywhere on the board: no task, every rule judged and counted. */
  freeDrive: (surface?: string) => void;
  /**
   * Open one level of the course: its cards, its playback or its task. A
   * driving level already passed opens on its cover, unless `cover` is false.
   */
  startLevel: (id: string, opts?: { cover?: boolean }) => void;
  /** The level's cards were read to the end, or its lanes all looked at. */
  completeLevel: () => void;
  /**
   * A lesson level (played in the lesson player, not here) was opened, or
   * finished: said as any level is, and a finish marks it done.
   */
  lessonOpened: (id: string) => void;
  lessonFinished: (id: string) => void;
  /** Take one car of a lane options level and drive it to its place. */
  pickCar: (id: string) => void;
  /** Give up on the car being driven: it goes back to its place in the line. */
  putBack: () => void;
  /** A hint was shown. The task no longer counts as known without help. */
  hint: (kind: "next_step" | "show_me" | "after_fault") => void;
  /** Pause the task to watch the right way played back. */
  watch: () => void;
  /** Done watching: the task again, from its start line. */
  resume: () => void;
  markLearned: (id: string) => void;
  /** Remember the card a deck of slides is on. */
  keepPlace: (level: string, at: number) => void;
  setSetting: (patch: Partial<BoardSettings>) => void;
  resetProgress: () => void;
};

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

const FRESH_RUN = {
  queue: [] as BoardChallenge[],
  pos: 0,
  faults: 0,
  taskFaults: 0,
  tries: 1,
  fault: null,
  offRoute: null as Fault | null,
  missed: false,
  lastScore: null as number | null,
  lastSeconds: 0,
  lastPar: 0,
  lastBest: false,
  lastBestBefore: null as number | null,
  lastWay: null,
  notice: null as BoardNotice | null,
  noticeCount: 0,
  lastStars: 0,
  runClean: [] as string[],
  runFaulted: [] as string[],
  runFaultCount: 0,
  runFaultRules: [] as FaultId[],
  runStreak: 0,
  runBestStreak: 0,
  lanes: null as LanesRun | null,
  freeLog: [] as FreeEntry[],
  cover: false,
};

/** Is this run a free drive? */
export function isFreeRun(s: {
  queue: BoardChallenge[];
  pos: number;
}): boolean {
  const task = s.queue[s.pos];
  return task != null && isFreeDrive(task);
}

/**
 * The rules a free drive has broken so far. Reaching the frame of the board
 * breaks none: the road just runs off the board there.
 */
export function rulesBroken(log: readonly FreeEntry[]): FreeEntry[] {
  return log.filter((entry) => entry.id !== "board_edge");
}

/** This attempt's mistakes, sent with its practice event. */
let attemptFaults: { rule: string; sev: "small" | "serious" | "route" }[] = [];

/**
 * Whether an attempt counts as practice: not the free first drive, a lane
 * lesson's car or a free drive.
 */
function graded(s: {
  queue: BoardChallenge[];
  pos: number;
  lanes: unknown;
  level: string | null;
}) {
  return !isFreeRun(s) && !s.lanes && levelById(s.level)?.kind !== "warmup";
}

/** Records one attempt at a driving task as a practice event. */
function emitAttempt(
  s: {
    queue: BoardChallenge[];
    pos: number;
    lanes: unknown;
    level: string | null;
    round: boolean;
    hinted: boolean;
  },
  challengeId: string,
  outcome: "passed" | "stopped" | "missed" | "abandoned",
  result: { stars: number; score: number; seconds: number; clean: boolean },
) {
  if (!graded(s)) return;
  emitEvent("task_attempt", {
    challenge: challengeId,
    ...(s.level ? { level: s.level } : {}),
    payload: {
      context: s.level ? "level" : s.round ? "mock" : "drill",
      outcome,
      stars: Math.max(0, Math.min(3, result.stars)),
      score: Math.max(0, Math.min(1000, Math.round(result.score))),
      ms: Math.max(0, Math.min(3_600_000, Math.round(result.seconds * 1000))),
      clean: result.clean,
      hinted: s.hinted,
      faults: attemptFaults.slice(0, 30),
    },
  });
}

/** Passed by a correct way that is clearly longer than the answer. */
const LONGER_WAY: Fault = { id: "longer_way", serious: false };

/** This many small mistakes in one attempt and the examiner stops it. */
export const SMALL_FAULT_LIMIT = 3;
/** A gentle level puts the car back about this far before a mistake, metres. */
const SET_BACK = 12;
/** Driven past the box, it goes back far enough to come up to it again. */
const SET_BACK_PAST = 28;
/**
 * The line the car drove, painted on the table when the examiner stops it:
 * --game-wrong (`app/app.css`), as a value for the table to draw.
 */
const DRIVEN_COLOR = "#ff6b5e";

export const useBoardStore = create<BoardState>()(
  persist(
    (set, get) => {
      /** Count a mistake against the task. The first one sends it back a box. */
      const record = (fault: Fault) => {
        const { queue, pos, taskFaults } = get();
        const challenge = queue[pos];
        if (!challenge) return;
        const first = taskFaults === 0;
        set((s) => ({
          faults: s.faults + 1,
          taskFaults: s.taskFaults + 1,
          runFaultCount: s.runFaultCount + 1,
          runStreak: 0,
          runFaulted: first ? [...s.runFaulted, challenge.id] : s.runFaulted,
          runFaultRules: s.runFaultRules.includes(fault.id)
            ? s.runFaultRules
            : [...s.runFaultRules, fault.id],
          // A car of a lane options level is a lesson, not a graded task.
          progress:
            first && !s.lanes
              ? applyGrade(s.progress, challenge.id, "missed")
              : s.progress,
        }));
        analytics.boardFaulted({
          challenge_id: challenge.id,
          rule: fault.id,
          severity: fault.serious ? "serious" : "small",
          fault_number: taskFaults + 1,
        });
        attemptFaults.push({
          rule: fault.id,
          sev: fault.serious ? "serious" : "small",
        });
      };

      /**
       * How kindly this drive is judged. "free" is the first drive: nothing
       * ends it and nothing is counted. "soft" is a lesson car or an Easy
       * level: the first mistakes put the car back a little, and only the
       * third stops the attempt. Breaking a lane rule is never softened: on
       * every level but the first drive it ends the attempt.
       */
      const gentle = (): "free" | "soft" | null => {
        const s = get();
        if (isFreeRun(s)) return "free";
        const level = levelById(s.level);
        if (level?.kind === "warmup") return "free";
        if (s.lanes?.picked) return "soft";
        if (level?.kind === "drive" && level.difficulty === "Easy") {
          return "soft";
        }
        return null;
      };

      /** Free drive counts what it says: the chip and the summary read this. */
      const tally = (fault: Fault, back: boolean) => {
        if (!isFreeRun(get())) return;
        set((s) => ({
          freeLog: [
            ...s.freeLog,
            {
              id: fault.id,
              serious: fault.serious,
              back,
              seconds: elapsedSeconds(),
            },
          ].slice(-FREE_LOG_MAX),
        }));
      };

      /** A serious mistake: the examiner stops the attempt. */
      const onFault = (fault: Fault) => {
        boardFeelWith("wrong", get().settings.sound);
        const kind = gentle();
        const room =
          kind === "free" ||
          (kind === "soft" &&
            !STOPS_ALWAYS.has(fault.id) &&
            get().faults < SMALL_FAULT_LIMIT - 1);
        const far = fault.id === "board_edge" ? SET_BACK_PAST : SET_BACK;
        if (room && setBack(far)) {
          if (kind === "soft") record(fault);
          tally(fault, true);
          set((s) => ({
            notice: { fault, n: s.noticeCount + 1, back: true },
            noticeCount: s.noticeCount + 1,
            // The car may be back before the place it left its route.
            offRoute: deviation(),
          }));
          return;
        }
        if (kind !== "free") record(fault);
        stopped(fault);
      };

      /**
       * The car has left the task's route without breaking a rule. It may
       * drive on wherever it likes, but this attempt can no longer pass. The
       * first drive has no route to lose: the car is put back, as before.
       */
      const onDeviation = (fault: Fault) => {
        boardFeelWith("wrong", get().settings.sound);
        if (gentle() === "free") {
          const back = setBack(
            fault.id === "past_end" ? SET_BACK_PAST : SET_BACK,
          );
          set((s) => ({
            notice: { fault, n: s.noticeCount + 1, back },
            noticeCount: s.noticeCount + 1,
          }));
          return;
        }
        const { queue, pos, taskFaults } = get();
        const challenge = queue[pos];
        if (!challenge) return;
        const first = taskFaults === 0;
        // Counted against the task, so it is not a clean first try, but not
        // against the stars: no rule was broken.
        set((s) => ({
          offRoute: fault,
          taskFaults: s.taskFaults + 1,
          runStreak: 0,
          runFaulted: first ? [...s.runFaulted, challenge.id] : s.runFaulted,
          progress:
            first && !s.lanes
              ? applyGrade(s.progress, challenge.id, "missed")
              : s.progress,
          notice: { fault, n: s.noticeCount + 1, route: true },
          noticeCount: s.noticeCount + 1,
        }));
        analytics.boardFaulted({
          challenge_id: challenge.id,
          rule: fault.id,
          severity: "route",
          fault_number: taskFaults + 1,
        });
        attemptFaults.push({ rule: fault.id, sev: "route" });
      };

      /** In the box, but not by the task's route: the drive ends, not passed. */
      const missed = (challenge: BoardChallenge, fault: Fault) => {
        boardFeelWith("wrong", get().settings.sound);
        const seconds = elapsedSeconds();
        stopped(fault, "missed");
        set({ missed: true, lastScore: OFF_ROUTE_SCORE, lastSeconds: seconds });
        analytics.boardChallengeMissed({
          challenge_id: challenge.id,
          rule: fault.id,
          tries: get().tries,
          seconds: Math.round(seconds),
          score: OFF_ROUTE_SCORE,
          score_version: SCORE_VERSION,
        });
      };

      /** The attempt is over: the card, and the line the car drove. */
      const stopped = (
        fault: Fault,
        outcome: "stopped" | "missed" = "stopped",
      ) => {
        const before = get();
        const task = before.queue[before.pos];
        if (task) {
          emitAttempt(before, task.id, outcome, {
            stars: 0,
            score: 0,
            seconds: elapsedSeconds(),
            clean: false,
          });
        }
        set({ phase: "fault", fault, notice: null });
        if (trail.length > 1) {
          useStage.getState().show([
            {
              id: "driven",
              points: trail.map(({ x, z }) => ({ x, z })),
              color: DRIVEN_COLOR,
              width: 1.1,
              opacity: 0.9,
            },
          ]);
        }
      };

      /** A small mistake: a star is lost, and the drive goes on. */
      const onSmall = (fault: Fault) => {
        boardFeelWith("wrong", get().settings.sound);
        // The first drive only says the rule. Nothing is counted. Free drive
        // counts it for its own summary, and nothing else.
        if (gentle() === "free") {
          const turned = fault.id === "board_edge";
          tally(fault, turned);
          set((s) => ({
            notice: {
              fault,
              n: s.noticeCount + 1,
              ...(turned
                ? { turned: true }
                : fault.serious && isFreeRun(s)
                  ? { broken: true }
                  : {}),
            },
            noticeCount: s.noticeCount + 1,
          }));
          return;
        }
        record(fault);
        // Small mistakes add up. Leaning on kerbs all the way round is not a pass.
        if (get().faults >= SMALL_FAULT_LIMIT) {
          stopDriving();
          stopped({ ...fault, serious: true });
          return;
        }
        set((s) => ({
          notice: { fault, n: s.noticeCount + 1 },
          noticeCount: s.noticeCount + 1,
        }));
      };

      /** A car of a lane options level is home: it stays, and the line-up is back. */
      const carHome = (run: LanesRun, id: string) => {
        boardFeelWith("right", get().settings.sound);
        const rest = {
          ...run.rest,
          [id]: { x: car.x, z: car.z, heading: car.heading },
        };
        stopDriving();
        useStage.getState().clear();
        forgetDriveZoom();
        const all = queueCars(run.arm, run.only).every((one) => rest[one.id]);
        const levelId = get().level;
        set((s) => {
          // Kept so the line-up can be left and come back to. Once every car
          // is home there is nothing to keep: next time it starts afresh.
          const homes = { ...s.homes };
          if (levelId) {
            if (all) delete homes[levelId];
            else homes[levelId] = rest;
          }
          return {
            mode: "level",
            phase: "ready",
            queue: [],
            pos: 0,
            fault: null,
            notice: null,
            lanes: { ...run, rest, picked: null },
            homes,
          };
        });
        if (all) {
          boardFeelWith("done", get().settings.sound);
          get().completeLevel();
        }
      };

      const onGoal = () => {
        const { queue, pos, settings } = get();
        const challenge = queue[pos];
        if (!challenge) return;
        const off = get().offRoute;
        if (off && gentle() !== "free") {
          missed(challenge, off);
          return;
        }
        // Another correct way than the answer. A clearly longer one passes a
        // star down: Rule 1 wants the shortest. Said at the goal, it never
        // ends the attempt.
        const way = goalWay();
        const other =
          way && (way.kind === "also" || way.kind === "longer")
            ? way.kind
            : null;
        if (other === "longer") record(LONGER_WAY);
        set({ lastWay: other });
        // Side by side on the table: the way driven, and the answer.
        const answer = other ? challengeRoute(challenge) : null;
        if (answer) {
          useStage.getState().show([
            {
              id: "answer",
              points: answer.points,
              color: ROUTE_COLOR,
              width: 1.6,
              opacity: 0.85,
            },
            ...(trail.length > 1
              ? [
                  {
                    id: "driven",
                    points: trail.map(({ x, z }) => ({ x, z })),
                    color: DRIVEN_COLOR,
                    width: 1.1,
                    opacity: 0.9,
                  },
                ]
              : []),
          ]);
        }
        const { faults, taskFaults, tries, hinted } = get();
        const run = get().lanes;
        if (run?.picked) {
          carHome(run, run.picked);
          return;
        }
        boardFeelWith("right", settings.sound);
        // The first drive is not graded: it is done, and that is all.
        const here = levelById(get().level);
        if (here?.kind === "warmup") {
          set({ phase: "passed", lastStars: 3 });
          const key = learnedKey(here);
          const first = !get().learned?.includes(key);
          get().markLearned(key);
          get().setSetting({ coached: true });
          if (first) {
            bumpPracticeStreak();
            levelCompleted(here);
          }
          return;
        }
        // Clean means alone and first time: no mistake on any attempt, no hint.
        const clean = taskFaults === 0 && !hinted;
        // The score: how clean this attempt was, and its time against par.
        const seconds = elapsedSeconds();
        const route = challengeRoute(challenge);
        const par = route ? parSeconds(route, taskParks(challenge)) : 0;
        const scored: BestScore = {
          v: SCORE_VERSION,
          score: scoreFor({ faults, hinted, seconds, par }),
          ms: Math.round(seconds * 1000),
          par,
          faults,
          hinted,
        };
        // The stars are for this attempt, from its score as a percentage,
        // the way a lesson's are. Shown the way, it is two at most.
        const stars = driveStars(scored.score, hinted);
        const before = get().bestScores?.[challenge.id];
        const best = beats(scored, before);
        set((s) => {
          const runStreak = clean ? s.runStreak + 1 : 0;
          // Passed before there was a count: that pass counts as one.
          const plays =
            (s.plays?.[challenge.id] ??
              (before || s.bestStars[challenge.id] ? 1 : 0)) + 1;
          return {
            phase: "passed",
            lastStars: stars,
            lastScore: scored.score,
            lastSeconds: seconds,
            lastPar: par,
            lastBest: best,
            lastBestBefore:
              before && before.v === SCORE_VERSION ? before.score : null,
            bestScores: best
              ? { ...s.bestScores, [challenge.id]: scored }
              : s.bestScores,
            plays: { ...s.plays, [challenge.id]: plays },
            // Only a true first pass: one from before scores were kept is
            // not known, and is never made up.
            firstScores:
              before ||
              s.bestStars[challenge.id] ||
              s.firstScores?.[challenge.id]
                ? s.firstScores
                : {
                    ...s.firstScores,
                    [challenge.id]: { score: scored.score, at: Date.now() },
                  },
            runStreak,
            runBestStreak: Math.max(s.runBestStreak, runStreak),
            runClean: clean ? [...s.runClean, challenge.id] : s.runClean,
            // with a hint it was not known yet, so it comes round again
            progress: clean
              ? applyGrade(s.progress, challenge.id, "knew")
              : s.progress,
            bestStars: {
              ...s.bestStars,
              [challenge.id]: Math.max(s.bestStars[challenge.id] ?? 0, stars),
            },
          };
        });
        bumpPracticeStreak();
        analytics.boardChallengePassed({
          challenge_id: challenge.id,
          clean,
          faults: taskFaults,
          stars,
          tries,
          seconds: Math.round(seconds),
          score: scored.score,
          score_version: SCORE_VERSION,
          par_seconds: par,
          best,
        });
        emitAttempt(get(), challenge.id, "passed", {
          stars,
          score: scored.score,
          seconds,
          clean,
        });
        const level = levelById(get().level);
        if (level?.kind === "drive") levelCompleted(level);
      };

      /** A level is under way: said to analytics and as a practice event. */
      const levelOpened = (level: Level) => {
        if (level.kind === "mock") return;
        analytics.boardLevelStarted({
          level: level.id,
          number: level.n,
          kind: level.kind,
          unit: unitOf(level).id,
        });
        emitEvent("level_started", {
          level: level.id,
          // A lesson level is the board's, on its track (`emit.ts`).
          ...(level.kind === "lesson"
            ? { payload: { kind: "lesson", course: "board" } }
            : {}),
        });
      };

      const levelCompleted = (level: Level) => {
        if (level.kind === "mock") return;
        const today = dayKey(Date.now());
        set((s) => ({
          daily: {
            day: today,
            done: (s.daily?.day === today ? s.daily.done : 0) + 1,
          },
        }));
        analytics.boardLevelCompleted({
          level: level.id,
          number: level.n,
          kind: level.kind,
          unit: unitOf(level).id,
        });
        emitEvent("level_completed", {
          level: level.id,
          payload:
            level.kind === "lesson"
              ? { kind: "lesson", course: "board" }
              : { kind: level.kind },
        });
      };

      const begin = () => {
        attemptFaults = [];
        const { queue, pos } = get();
        const challenge = queue[pos];
        if (!challenge) return;
        useStage.getState().clear();
        releaseCamera();
        // The parked cars stand somewhere new each attempt, so the farthest
        // free bay has to be looked for.
        if (hasParkedCars(challenge)) shuffleParkingLayout();
        beginChallenge(challenge, { onFault, onSmall, onDeviation, onGoal });
        judging.forgiveLanes = gentle() === "free";
        // A pass means every rule was kept; free drive keeps the learner's own.
        setRules(
          isFreeDrive(challenge) ? rulesFrom(get().settings.rules) : ALL_RULES,
        );
        // A car from a line-up is told its option: its line is on the table.
        const run = get().lanes;
        const picked = run?.picked
          ? queueCars(run.arm, run.only).find((one) => one.id === run.picked)
          : undefined;
        if (picked) {
          const points = picked.option.route.points;
          let from = 0;
          for (let i = 1; i < points.length; i += 1) {
            const d = Math.hypot(points[i]!.x - car.x, points[i]!.z - car.z);
            const best = Math.hypot(
              points[from]!.x - car.x,
              points[from]!.z - car.z,
            );
            if (d < best) from = i;
            else if (d > best + 8) break;
          }
          useStage.getState().show([
            {
              id: picked.id,
              points: points.slice(from),
              color: picked.option.color,
              width: 2.2,
            },
          ]);
        }
        set((s) => ({
          phase: "driving",
          faults: 0,
          fault: null,
          offRoute: null,
          missed: false,
          lastScore: null,
          lastBest: false,
          lastBestBefore: null,
          lastWay: null,
          notice: null,
          cover: false,
          attempt: s.attempt + 1,
        }));
      };

      return {
        settings: DEFAULT_BOARD_SETTINGS,
        progress: {},
        bestStars: {},

        overlayOpen: false,
        mode: "drive",
        level: null,
        hinted: false,
        round: false,
        phase: "ready",
        attempt: 0,
        ...FRESH_RUN,

        start: (ids, level, opts) => {
          const wanted = ids ? new Set(ids) : null;
          const queue = wanted
            ? BOARD_CHALLENGES.filter((c) => wanted.has(c.id))
            : pickRound(BOARD_CHALLENGES, get().progress, BOARD_ROUND_SIZE);
          if (queue.length === 0) return;
          if (get().settings.sound) warmBoardSounds();
          set({
            ...FRESH_RUN,
            queue,
            overlayOpen: true,
            mode: "drive",
            // set before the drive begins: how kindly it is judged hangs on it
            level: level ?? null,
            hinted: false,
            round: !wanted,
          });
          if (opts?.cover && wanted) {
            // On its start line, still: nothing is driven until Redo.
            begin();
            stopDriving();
            set({ phase: "ready", cover: true });
            return;
          }
          analytics.boardStarted({
            challenges: queue.length,
            scope: wanted ? "drill" : "round",
            mock: !wanted,
          });
          begin();
        },

        go: () => {
          const s = get();
          if (!s.cover || s.phase === "driving") return;
          if (s.settings.sound) warmBoardSounds();
          analytics.boardStarted({
            challenges: s.queue.length,
            scope: "drill",
            mock: false,
          });
          const level = levelById(s.level);
          if (level) levelOpened(level);
          set({ faults: 0, taskFaults: 0, tries: 1, hinted: false });
          begin();
        },

        watchAgain: () => {
          const s = get();
          if (!s.cover || s.phase !== "ready") return;
          // Not a hint: nothing is being driven. Try it yourself is a fresh go.
          set({ phase: "watch", notice: null });
        },

        retry: () => {
          if (get().phase !== "fault") return;
          set((s) => ({ tries: s.tries + 1 }));
          begin();
        },

        restart: () => {
          if (get().phase === "driving") begin();
        },

        next: () => {
          const s = get();
          if (s.phase !== "passed") return;
          if (s.pos >= s.queue.length - 1) {
            boardFeelWith("done", s.settings.sound);
            const best = s.mockBest;
            const clean = s.runClean.length;
            analytics.boardCompleted({
              challenges: s.queue.length,
              clean,
              fault_count: s.runFaultCount,
              scope: s.round ? "round" : "drill",
              mock: s.round,
              ...(s.round
                ? {
                    best_before: best?.clean ?? 0,
                    new_best: !best || clean > best.clean,
                  }
                : {}),
            });
            if (s.round) {
              emitEvent("mock_finished", {
                level: "mock-test",
                payload: {
                  total: Math.min(10, s.queue.length),
                  clean: Math.min(clean, s.queue.length, 10),
                  challenges: s.queue.slice(0, 10).map((c) => c.id),
                },
              });
            }
            set({
              phase: "complete",
              mockBest:
                s.round && (!best || clean > best.clean)
                  ? {
                      clean,
                      total: s.queue.length,
                      day: dayKey(Date.now()),
                    }
                  : best,
            });
            return;
          }
          set({
            pos: s.pos + 1,
            faults: 0,
            taskFaults: 0,
            tries: 1,
            hinted: false,
          });
          begin();
        },

        exit: () => {
          const before = get();
          const task = before.queue[before.pos];
          if (task && isFreeDrive(task)) {
            const broken = rulesBroken(before.freeLog);
            analytics.boardFreeDriveEnded({
              seconds: Math.round(elapsedSeconds()),
              metres: Math.round(drivenMetres()),
              rules_broken: broken.length,
              set_backs: before.freeLog.filter((entry) => entry.back).length,
              rules: [...new Set(broken.map((entry) => entry.id))].join(","),
              moved: hasMoved(),
            });
          } else if (
            before.mode === "drive" &&
            task &&
            before.phase !== "complete" &&
            before.phase !== "ready" &&
            // Watching from a done level's cover is not a drive left.
            !before.cover &&
            // A level that was passed is finished, not walked away from.
            !(before.level && before.phase === "passed")
          ) {
            analytics.boardAbandoned({
              challenge_id: task.id,
              phase: before.phase,
              task: before.pos + 1,
              of: before.queue.length,
              tries: before.tries,
              moved: hasMoved(),
              off_route: before.offRoute != null,
            });
            // Walked away mid-drive: an attempt, if the car moved.
            if (before.phase === "driving" && hasMoved()) {
              emitAttempt(before, task.id, "abandoned", {
                stars: 0,
                score: 0,
                seconds: elapsedSeconds(),
                clean: false,
              });
            }
          }
          stopDriving();
          stopAllSfx();
          useStage.getState().clear();
          releaseCamera();
          forgetDriveZoom();
          set({
            ...FRESH_RUN,
            overlayOpen: false,
            phase: "ready",
            mode: "drive",
            level: null,
            hinted: false,
          });
        },

        learn: () => {
          stopDriving();
          useStage.getState().clear();
          forgetDriveZoom();
          fitTable();
          set({
            ...FRESH_RUN,
            overlayOpen: true,
            phase: "ready",
            mode: "learn",
            level: null,
            hinted: false,
          });
          analytics.boardLearnOpened();
        },

        freeDrive: (surface = "link") => {
          if (get().settings.sound) warmBoardSounds();
          set({
            ...FRESH_RUN,
            queue: [FREE_DRIVE],
            overlayOpen: true,
            mode: "drive",
            level: null,
            hinted: false,
            round: false,
          });
          analytics.boardFreeDriveStarted({ surface });
          begin();
        },

        startLevel: (id, opts) => {
          const level = levelById(id);
          // A level that doesn't exist (an old or mistyped link) is a round.
          if (!level || level.kind === "mock") {
            get().start();
            return;
          }
          if (level.kind === "drive") {
            // Passed before: its cover first. Started when Redo is pressed.
            if (opts?.cover !== false && levelDone(level, get())) {
              get().start([level.challenge], level.id, { cover: true });
              return;
            }
            levelOpened(level);
            get().start([level.challenge], level.id);
            return;
          }
          levelOpened(level);
          if (level.kind === "warmup") {
            if (get().settings.sound) warmBoardSounds();
            set({
              ...FRESH_RUN,
              queue: [FIRST_DRIVE],
              overlayOpen: true,
              mode: "drive",
              level: level.id,
              hinted: false,
            });
            begin();
            return;
          }
          stopDriving();
          useStage.getState().clear();
          forgetDriveZoom();
          fitTable();
          set({
            ...FRESH_RUN,
            overlayOpen: true,
            phase: "ready",
            mode: "level",
            level: level.id,
            hinted: false,
            lanes:
              level.kind === "lanes"
                ? {
                    arm: level.arm,
                    only: level.lanes,
                    rest: get().homes?.[level.id] ?? {},
                    picked: null,
                  }
                : null,
          });
        },

        pickCar: (id) => {
          const { lanes, phase, settings } = get();
          if (!lanes || lanes.picked || phase === "driving") return;
          const cars = queueCars(lanes.arm, lanes.only);
          const picked = pickable(cars, Object.keys(lanes.rest)).find(
            (one) => one.id === id,
          );
          if (!picked) return;
          if (settings.sound) warmBoardSounds();
          set({
            mode: "drive",
            queue: [queueChallenge(cars, picked, lanes.rest)],
            pos: 0,
            faults: 0,
            taskFaults: 0,
            tries: 1,
            hinted: false,
            fault: null,
            notice: null,
            lanes: { ...lanes, picked: id },
          });
          begin();
        },

        putBack: () => {
          const { lanes } = get();
          if (!lanes?.picked) return;
          stopDriving();
          useStage.getState().clear();
          forgetDriveZoom();
          set({
            mode: "level",
            phase: "ready",
            queue: [],
            pos: 0,
            fault: null,
            notice: null,
            lanes: { ...lanes, picked: null },
          });
        },

        completeLevel: () => {
          const level = levelById(get().level);
          if (
            !level ||
            level.kind === "drive" ||
            level.kind === "mock" ||
            level.kind === "warmup"
          ) {
            return;
          }
          const key = level.kind === "watch" ? level.demo : learnedKey(level);
          const first = !get().learned?.includes(key);
          get().markLearned(key);
          if (first) {
            bumpPracticeStreak();
            levelCompleted(level);
          }
        },

        lessonOpened: (id) => {
          const level = levelById(id);
          if (level?.kind === "lesson") levelOpened(level);
        },

        lessonFinished: (id) => {
          const level = levelById(id);
          if (level?.kind !== "lesson") return;
          const key = learnedKey(level);
          const first = !get().learned?.includes(key);
          get().markLearned(key);
          if (first) levelCompleted(level);
        },

        hint: (kind) => {
          const { queue, pos } = get();
          set({ hinted: true });
          analytics.boardHintUsed({
            challenge_id: queue[pos]?.id ?? "",
            kind,
          });
        },

        watch: () => {
          const { phase } = get();
          if (phase !== "driving" && phase !== "fault") return;
          stopDriving();
          set({ phase: "watch", hinted: true, notice: null });
        },

        resume: () => {
          if (get().phase !== "watch") return;
          // Watched from a done level's cover: a fresh go, as Redo.
          if (get().cover) {
            get().go();
            return;
          }
          // Watching after being stopped, then going again, is another try.
          if (get().fault) set((s) => ({ tries: s.tries + 1 }));
          begin();
        },

        markLearned: (id) =>
          set((s) =>
            s.learned?.includes(id)
              ? s
              : { learned: [...(s.learned ?? []), id] },
          ),

        keepPlace: (level, at) =>
          set((s) =>
            (s.places?.[level] ?? 0) === at
              ? s
              : { places: { ...s.places, [level]: at } },
          ),

        setSetting: (patch) => {
          const was = get().settings;
          set({ settings: { ...was, ...patch } });
          // A free drive under way takes the new rules from its next step.
          if (patch.rules && isFreeRun(get())) {
            setRules(rulesFrom(get().settings.rules));
          }
          for (const [key, value] of Object.entries(patch)) {
            // The first-drive tips closing is not a choice of setting.
            if (key === "coached" || value === undefined) continue;
            if (key === "rules") {
              analytics.boardSettingChanged({
                setting: key,
                value: JSON.stringify(rulesFrom(value)),
              });
              continue;
            }
            if (was[key as keyof BoardSettings] === value) continue;
            analytics.boardSettingChanged({
              setting: key,
              value: String(value),
            });
          }
        },
        resetProgress: () => {
          emitEvent("progress_reset", { payload: { store: "board" } });
          set({
            progress: {},
            bestStars: {},
            bestScores: {},
            firstScores: {},
            plays: {},
            learned: [],
            places: {},
            homes: {},
            resetAt: Date.now(),
          });
        },
      };
    },
    {
      name: "driverush:board",
      version: 1,
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? window.localStorage : noopStorage,
      ),
      partialize: (s) => ({
        settings: s.settings,
        progress: s.progress,
        bestStars: s.bestStars,
        bestScores: s.bestScores,
        firstScores: s.firstScores,
        plays: s.plays,
        learned: s.learned,
        places: s.places,
        homes: s.homes,
        daily: s.daily,
        mockBest: s.mockBest,
        courseCheered: s.courseCheered,
        resetAt: s.resetAt,
      }),
      // Here from day one, so a later version bump can keep progress instead
      // of wiping it. New optional fields don't need a bump at all.
      migrate: (persisted) => {
        const prev = persisted as Partial<BoardState> | null;
        return {
          settings: { ...DEFAULT_BOARD_SETTINGS, ...prev?.settings },
          progress: prev?.progress ?? {},
          bestStars: prev?.bestStars ?? {},
          bestScores: prev?.bestScores ?? {},
          firstScores: prev?.firstScores ?? {},
          plays: prev?.plays ?? {},
          learned: prev?.learned ?? [],
          places: prev?.places ?? {},
          homes: prev?.homes ?? {},
          daily: prev?.daily,
          mockBest: prev?.mockBest,
          courseCheered: prev?.courseCheered,
        };
      },
      merge: (persisted, current) => {
        const saved = persisted as Partial<BoardState> | undefined;
        return {
          ...current,
          ...saved,
          settings: { ...DEFAULT_BOARD_SETTINGS, ...saved?.settings },
        };
      },
    },
  ),
);

export const BOARD_CHALLENGE_IDS = BOARD_CHALLENGES.map((c) => c.id);
