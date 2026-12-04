/**
 * The learner's theory progress, saved to the account as the `theory` store
 * (and merged across phones, `merge.ts`). Three parts:
 *
 * - `lessons`: each lesson's record, which only ever gets better: each
 *   block's best score for the words it had (`hash`), when the lesson was
 *   first and last finished, and its best stars. The database folds it in as
 *   a floor (`merge_progress_blob`).
 * - `play`: the attempt in progress, if any: each block answered so far (with
 *   its state, so a reload or a scroll back shows it) and the drafts of a
 *   block half done. Finishing a lesson ends its attempt; opening it again
 *   starts a new one. Across phones, the attempt started last wins.
 * - `skills`: each skill's review box, by the sign trainers' rule
 *   (`applyGrade`): right first time moves it up when due, a miss a step
 *   down.
 *
 * Like every progress store, a guest's copy goes at the start of a new visit
 * (`guest-visit.ts`).
 */
import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";

import {
  applyGrade,
  type GradeResult,
  type SignProgress,
} from "~/lib/pelican-progress";
import { dayKey } from "~/lib/practice-streak";
import { PROGRESS_KEYS, type ProgressStore } from "~/lib/progress/keys";
import { mergeStore } from "~/lib/progress/merge";

import type { BlockInfo } from "./block-types";
import { lessonScore, lessonStars } from "./score";

export const THEORY_KEY = PROGRESS_KEYS.theory;

export type BlockResult = { score: number; tries: number; revealed: boolean };

export type SavedBlock = BlockResult & {
  /** The block's words when answered (its content hash). */
  hash: string;
  state?: unknown;
};

/** The attempt in progress at one lesson. */
export type SavedLesson = {
  blocks: Record<string, SavedBlock>;
  /** Block states saved before the block was finished (resume mid-block). */
  drafts?: Record<string, unknown>;
  startedAt: number;
  /** This attempt's id, sent with its events (schools count attempts by it). */
  id?: string;
};

/** A new attempt's id (a uuid; a plain random one where crypto has none). */
export function newAttemptId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  const hex = (n: number) =>
    Array.from({ length: n }, () =>
      Math.floor(Math.random() * 16).toString(16),
    ).join("");
  return `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;
}

const freshAttempt = (now: number): SavedLesson => ({
  blocks: {},
  startedAt: now,
  id: newAttemptId(),
});

/** A lesson's record: only ever gets better. */
export type LessonRecord = {
  blocks: Record<string, { score: number; hash: string }>;
  /** First finished (ms). */
  doneAt?: number;
  /** Last finished (ms). */
  lastDoneAt?: number;
  /** Best stars, 1 to 3. */
  stars?: number;
  /** Times finished, and the scores: best, the first time, the last time. */
  finished?: number;
  best?: number;
  first?: number;
  last?: number;
};

/** A skill's review box, as a sign's (`pelican-progress.ts`). */
export type SkillBoxes = SignProgress;

/**
 * A question got wrong (`lesson/block`): when, and the days it has been
 * right first time since. Right on two different days clears it; a clear
 * is kept (with its time), so a copy from another phone saved before it
 * does not bring it back.
 */
export type Mistake = {
  since: number;
  at: number;
  right: string[];
  cleared?: boolean;
};
export type Mistakes = Record<string, Mistake>;

/**
 * A chapter's road test, by the chapter's id: the best share right first
 * time (0 to 100), how many tries, when first passed, when last taken.
 */
export type RoadTest = {
  best: number;
  tries: number;
  passedAt?: number;
  lastAt: number;
};

/** Right first time on this many different days takes a mistake away. */
export const MISTAKE_CLEAR_DAYS = 2;

/** A question's answer applied to the mistakes list (pure). */
export function noteMistake(
  mistakes: Mistakes,
  key: string,
  grade: GradeResult,
  now: number,
): Mistakes {
  const before = mistakes[key];
  if (grade === "missed") {
    return {
      ...mistakes,
      [key]: {
        since: before && !before.cleared ? before.since : now,
        at: now,
        right: [],
      },
    };
  }
  if (!before || before.cleared) return mistakes;
  const day = dayKey(now);
  const right = before.right.includes(day)
    ? before.right
    : [...before.right, day];
  return {
    ...mistakes,
    [key]: {
      ...before,
      at: now,
      right,
      ...(right.length >= MISTAKE_CLEAR_DAYS ? { cleared: true } : {}),
    },
  };
}

export type LessonState = {
  lessons: Record<string, LessonRecord>;
  play: Record<string, SavedLesson>;
  skills: SkillBoxes;
  mistakes: Mistakes;
  roadTests: Record<string, RoadTest>;
  sound: boolean;
  /** Opens an attempt (a new one if none is in progress). */
  start: (lessonId: string, now?: number) => void;
  /** Saves a block's answer to the attempt and the record; grades its skills. */
  saveBlock: (
    lessonId: string,
    block: Pick<BlockInfo, "id" | "hash" | "skills" | "scored">,
    saved: SavedBlock,
    now?: number,
  ) => void;
  /** A question answered in a Review or Mistakes session (no attempt). */
  saveReview: (
    lessonId: string,
    block: Pick<BlockInfo, "id" | "hash" | "skills">,
    result: BlockResult,
    now?: number,
  ) => void;
  saveDraft: (lessonId: string, blockId: string, state: unknown) => void;
  /** Ends the attempt, writes the record; returns its stars and seconds. */
  finish: (
    lessonId: string,
    blocks: readonly BlockInfo[],
    now?: number,
  ) => {
    stars: number;
    seconds: number;
    score: number;
    attempt?: string;
    bestBefore?: number;
  };
  /** Drops the attempt in progress, to play from the top. */
  restart: (lessonId: string, now?: number) => void;
  /** A road test taken: keeps the best, the first pass, the tries. */
  finishRoadTest: (
    chapterId: string,
    right: number,
    total: number,
    passed: boolean,
    now?: number,
  ) => RoadTest;
  setSound: (on: boolean) => void;
};

/** Right first time, without the answer shown: the skill was known. */
export function gradeOf(result: BlockResult): GradeResult {
  return result.score >= 100 && result.tries <= 1 && !result.revealed
    ? "knew"
    : "missed";
}

/**
 * What an answer changes outside the attempt: the lesson's record (the
 * block's best for its words), the skills' boxes and the mistakes list.
 */
function answered(
  s: Pick<LessonState, "lessons" | "skills" | "mistakes">,
  lessonId: string,
  block: Pick<BlockInfo, "id" | "hash" | "skills" | "scored">,
  saved: SavedBlock,
  now: number,
): Pick<LessonState, "lessons" | "skills" | "mistakes"> {
  const record = s.lessons[lessonId] ?? { blocks: {} };
  const before = record.blocks[block.id];
  const best =
    before && before.hash === saved.hash && before.score >= saved.score
      ? before
      : { score: saved.score, hash: saved.hash };
  let skills = s.skills;
  let mistakes = s.mistakes;
  if (block.scored) {
    const grade = gradeOf(saved);
    // An older lesson chunk (a cached build) may not name its skills.
    for (const skill of block.skills ?? []) {
      skills = applyGrade(skills, skill, grade, now);
    }
    mistakes = noteMistake(mistakes, `${lessonId}/${block.id}`, grade, now);
  }
  return {
    lessons: {
      ...s.lessons,
      [lessonId]: { ...record, blocks: { ...record.blocks, [block.id]: best } },
    },
    skills,
    mistakes,
  };
}

/**
 * The phone's copy, written so two tabs never undo each other: each write
 * folds in what is already saved (another tab may have written since this
 * one read), by the same rules as two phones (`mergeStore`), so a lesson
 * finished in one tab is never wiped by the other.
 */
const tabSafeStorage = (store: LessonStoreName): StateStorage => ({
  getItem: (name) => localStorage.getItem(name),
  setItem: (name, value) => {
    const saved = localStorage.getItem(name);
    localStorage.setItem(
      name,
      saved && saved !== value ? mergeStore(store, value, saved) : value,
    );
  },
  removeItem: (name) => localStorage.removeItem(name),
});

/** The progress stores a course of lessons keeps (`keys.ts`). */
export type LessonStoreName = Extract<
  ProgressStore,
  "theory" | "board-lessons"
>;

/**
 * A course's lesson progress: the theory course's (`useTheoryStore`, on the
 * own track) and the board course's lessons (`board-lesson-store.ts`, once
 * per track like the rest of the board). The same records, rules and merge.
 */
export function createLessonStore(store: LessonStoreName) {
  return create<LessonState>()(
    persist(
      (set, get) => ({
        lessons: {},
        play: {},
        skills: {},
        mistakes: {},
        roadTests: {},
        sound: true,
        start: (lessonId, now = Date.now()) => {
          if (activeAttempt(get(), lessonId)) return;
          set((s) => ({
            play: { ...s.play, [lessonId]: freshAttempt(now) },
          }));
        },
        saveBlock: (lessonId, block, saved, now = Date.now()) =>
          set((s) => {
            const attempt = s.play[lessonId] ?? freshAttempt(now);
            const { [block.id]: _done, ...drafts } = attempt.drafts ?? {};
            return {
              play: {
                ...s.play,
                [lessonId]: {
                  ...attempt,
                  blocks: { ...attempt.blocks, [block.id]: saved },
                  drafts,
                },
              },
              ...answered(s, lessonId, block, saved, now),
            };
          }),
        saveReview: (lessonId, block, result, now = Date.now()) =>
          set((s) =>
            answered(
              s,
              lessonId,
              { ...block, scored: true },
              { ...result, hash: block.hash },
              now,
            ),
          ),
        saveDraft: (lessonId, blockId, state) =>
          set((s) => {
            const attempt = s.play[lessonId];
            if (!attempt) return s;
            return {
              play: {
                ...s.play,
                [lessonId]: {
                  ...attempt,
                  drafts: { ...attempt.drafts, [blockId]: state },
                },
              },
            };
          }),
        finish: (lessonId, blocks, now = Date.now()) => {
          const attempt = get().play[lessonId];
          const answered = attempt?.blocks ?? {};
          const stars = lessonStars(blocks, answered);
          const score = Math.round(lessonScore(blocks, answered));
          const before = get().lessons[lessonId];
          const seconds = attempt
            ? Math.round((now - attempt.startedAt) / 1000)
            : 0;
          set((s) => {
            const { [lessonId]: _ended, ...play } = s.play;
            const record = s.lessons[lessonId] ?? { blocks: {} };
            return {
              play,
              lessons: {
                ...s.lessons,
                [lessonId]: {
                  ...record,
                  doneAt: record.doneAt ?? now,
                  lastDoneAt: now,
                  stars: Math.max(stars, record.stars ?? 0),
                  finished: (record.finished ?? 0) + 1,
                  best: Math.max(score, record.best ?? 0),
                  first: record.first ?? score,
                  last: score,
                },
              },
            };
          });
          return {
            stars,
            seconds,
            score,
            attempt: attempt?.id,
            /** The best before this run (none: the first finish). */
            bestBefore: before?.best,
          };
        },
        restart: (lessonId, now = Date.now()) =>
          set((s) => ({
            play: { ...s.play, [lessonId]: freshAttempt(now) },
          })),
        finishRoadTest: (chapterId, right, total, passed, now = Date.now()) => {
          const before = get().roadTests[chapterId];
          const share = total > 0 ? Math.round((right / total) * 100) : 0;
          const after: RoadTest = {
            best: Math.max(share, before?.best ?? 0),
            tries: (before?.tries ?? 0) + 1,
            lastAt: now,
            ...(before?.passedAt || passed
              ? { passedAt: before?.passedAt ?? now }
              : {}),
          };
          set((s) => ({ roadTests: { ...s.roadTests, [chapterId]: after } }));
          return after;
        },
        setSound: (on) => set({ sound: on }),
      }),
      {
        name: PROGRESS_KEYS[store],
        version: 2,
        // No storage (the server, a test): nothing is saved.
        storage: createJSONStorage(() => {
          if (typeof localStorage === "undefined") throw new Error("none");
          return tabSafeStorage(store);
        }),
        partialize: (s) => ({
          lessons: s.lessons,
          play: s.play,
          skills: s.skills,
          mistakes: s.mistakes,
          roadTests: s.roadTests,
          sound: s.sound,
        }),
        // Version 1 (built behind the switch, never released) kept the attempt
        // as the lesson: start clean.
        migrate: (persisted, version) =>
          version < 2
            ? {
                lessons: {},
                play: {},
                skills: {},
                mistakes: {},
                roadTests: {},
                sound: true,
              }
            : (persisted as Partial<LessonState>),
      },
    ),
  );
}

export type LessonStore = ReturnType<typeof createLessonStore>;

export const useTheoryStore = createLessonStore("theory");

/**
 * The attempt in progress at a lesson, if any: one started before the
 * lesson's last finish has ended (a copy from another phone saved it
 * mid-lesson) and does not count.
 */
export function activeAttempt(
  state: Pick<LessonState, "play" | "lessons">,
  lessonId: string,
): SavedLesson | undefined {
  const attempt = state.play[lessonId];
  const last = state.lessons[lessonId]?.lastDoneAt;
  if (!attempt || (last !== undefined && attempt.startedAt <= last)) {
    return undefined;
  }
  return attempt;
}

/**
 * Where an attempt resumes: the first block not answered with its current
 * words. Every block answered means the lesson can be finished.
 */
export function resumeAt(
  blocks: readonly BlockInfo[],
  saved: SavedLesson | undefined,
): number {
  const at = blocks.findIndex((b) => saved?.blocks[b.id]?.hash !== b.hash);
  return at === -1 ? blocks.length : at;
}

/**
 * While a lesson is open, a copy merged in from another phone waits: the
 * player re-reads the store when it closes (as the board waits for a drive
 * to end), so an answer never changes under the learner's finger.
 */
const open = new Map<LessonStore, number>();
const waiting = new Set<LessonStore>();

export function lessonOpened(store: LessonStore = useTheoryStore): () => void {
  open.set(store, (open.get(store) ?? 0) + 1);
  return () => {
    const left = (open.get(store) ?? 1) - 1;
    open.set(store, left);
    if (left === 0 && waiting.delete(store)) {
      void store.persist.rehydrate();
    }
  };
}

/** Re-reads a course's lesson store now, or once its open lesson closes. */
export function rehydrateLessons(store: LessonStore) {
  if ((open.get(store) ?? 0) > 0) waiting.add(store);
  else void store.persist.rehydrate();
}

/** Re-reads the theory store now, or once the open lesson closes. */
export function rehydrateTheory() {
  rehydrateLessons(useTheoryStore);
}

// Another tab wrote: read the merged copy (once the open lesson closes).
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === THEORY_KEY && event.newValue) rehydrateTheory();
  });
}
