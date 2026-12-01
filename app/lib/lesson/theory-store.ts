/**
 * The learner's theory progress on this phone: each lesson's blocks (score,
 * tries, whether the answer was shown, the block's last state for resume),
 * when it was finished, and its best stars. Plus the lessons' sound switch.
 *
 * Phone only for now: it is not one of `PROGRESS_KEYS` (the database names
 * those stores), so it is not saved to the account yet. Like every progress
 * store, a guest's copy goes at the start of a new visit (`guest-visit.ts`).
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { PHONE_PROGRESS_KEYS } from "~/lib/progress/keys";

import type { BlockInfo } from "./block-types";
import { lessonStars } from "./score";

export const THEORY_KEY = PHONE_PROGRESS_KEYS.theory;

export type BlockResult = { score: number; tries: number; revealed: boolean };

export type SavedBlock = BlockResult & {
  /** The block's revision when answered: a changed block is asked again. */
  hash: string;
  state?: unknown;
};

export type SavedLesson = {
  blocks: Record<string, SavedBlock>;
  /** Block states saved before the block was finished (resume mid-block). */
  drafts?: Record<string, unknown>;
  startedAt: number;
  doneAt?: number;
  /** Best stars over every finish, 1 to 3. */
  stars?: number;
  seconds?: number;
};

type TheoryState = {
  lessons: Record<string, SavedLesson>;
  sound: boolean;
  start: (lessonId: string, now?: number) => void;
  saveBlock: (lessonId: string, blockId: string, saved: SavedBlock) => void;
  saveDraft: (lessonId: string, blockId: string, state: unknown) => void;
  finish: (
    lessonId: string,
    blocks: readonly BlockInfo[],
    now?: number,
  ) => number;
  restart: (lessonId: string, now?: number) => void;
  setSound: (on: boolean) => void;
};

export const useTheoryStore = create<TheoryState>()(
  persist(
    (set, get) => ({
      lessons: {},
      sound: true,
      start: (lessonId, now = Date.now()) => {
        if (get().lessons[lessonId]) return;
        set((s) => ({
          lessons: { ...s.lessons, [lessonId]: { blocks: {}, startedAt: now } },
        }));
      },
      saveBlock: (lessonId, blockId, saved) =>
        set((s) => {
          const lesson = s.lessons[lessonId] ?? {
            blocks: {},
            startedAt: Date.now(),
          };
          const { [blockId]: _done, ...drafts } = lesson.drafts ?? {};
          return {
            lessons: {
              ...s.lessons,
              [lessonId]: {
                ...lesson,
                blocks: { ...lesson.blocks, [blockId]: saved },
                drafts,
              },
            },
          };
        }),
      saveDraft: (lessonId, blockId, state) =>
        set((s) => {
          const lesson = s.lessons[lessonId];
          if (!lesson) return s;
          return {
            lessons: {
              ...s.lessons,
              [lessonId]: {
                ...lesson,
                drafts: { ...lesson.drafts, [blockId]: state },
              },
            },
          };
        }),
      finish: (lessonId, blocks, now = Date.now()) => {
        const lesson = get().lessons[lessonId];
        if (!lesson) return 0;
        const stars = lessonStars(blocks, lesson.blocks);
        const seconds = Math.round((now - lesson.startedAt) / 1000);
        set((s) => ({
          lessons: {
            ...s.lessons,
            [lessonId]: {
              ...lesson,
              doneAt: now,
              seconds,
              stars: Math.max(stars, lesson.stars ?? 0),
            },
          },
        }));
        return stars;
      },
      restart: (lessonId, now = Date.now()) =>
        set((s) => {
          const before = s.lessons[lessonId];
          return {
            lessons: {
              ...s.lessons,
              [lessonId]: {
                blocks: {},
                startedAt: now,
                ...(before?.stars ? { stars: before.stars } : {}),
              },
            },
          };
        }),
      setSound: (on) => set({ sound: on }),
    }),
    {
      name: THEORY_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lessons: s.lessons, sound: s.sound }),
    },
  ),
);

/**
 * Where a lesson resumes: the first block not answered at its current
 * revision. Every block answered means the lesson can be finished.
 */
export function resumeAt(
  blocks: readonly BlockInfo[],
  saved: SavedLesson | undefined,
): number {
  const at = blocks.findIndex((b) => saved?.blocks[b.id]?.hash !== b.hash);
  return at === -1 ? blocks.length : at;
}
