/**
 * The theory drill (`/theory/drill`, owner 2026-12-13): theory practised
 * the way the sign chart is. One Zustand store owns the state and the
 * playback, as the Pelican trainer's does (`pelican-store.ts`): the one
 * timer and the voice live at module scope, driven by the store's actions,
 * so nothing in React's render cycle can restart a question.
 *
 * A question: it is shown and read aloud (`asking`), the timer runs while
 * the learner answers in their head (`thinking`), the answer is shown and
 * read (`revealed`), and they mark whether they knew it (`graded`: the
 * mark shows on that question's card while the instructor has their word,
 * then a pause, then the next card comes in and only then is it read;
 * owner, 2026-12-13: one thing at a time, never the mark over the next
 * question).
 *
 * It is drilled by an instructor, not read by a machine (owner,
 * 2026-12-13): each topic has one of four Kenyan instructors, who asks and
 * answers in English and talks between questions as instructors do
 * ("Okay, let's start.", "Quickly!", "Time is up.", "Very good!"), in
 * plain English (the Swahili was dropped: it came out sounding foreign).
 * Those lines are said now and then, never the same one twice running,
 * each straight into what it leads to; with the voice on, the instructor stands in
 * for the whoosh, the reveal chime and the clock's ticks (the phone still
 * ticks in the hand). A miss comes back
 * two questions later in the same run, so a run ends once every question
 * in it was known. Each question keeps a Leitner box (`pelican-progress`),
 * and a round of ten picks the due and the weakest first
 * (`trainer-rounds`).
 *
 * Persisted as `driverush:theory-drill` (settings, boxes, today's rounds),
 * synced to the account like the sign trainers (`progress/merge.ts`).
 * Client-side only.
 */
import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";

import {
  DRILL_QUESTIONS,
  drillAudio,
  type DrillQuestion,
  drillSoundSrc,
  type DrillTopicId,
} from "~/data/theory-drill";
import clips from "~/data/theory-drill-clips.gen.json";
import type { BanterMoment } from "~/data/theory-drill-instructor";

import { analytics } from "./analytics";
import {
  applyGrade,
  boxOf,
  type GradeResult,
  type SignProgress,
} from "./pelican-progress";
import { bumpPracticeStreak } from "./practice-streak";
import { emitEvent } from "./progress/events/emit";
import type { DayRounds } from "./signs/limits";
import {
  BUZZ,
  buzz,
  playSfx,
  playVoice,
  releaseVoices,
  stopAllSfx,
  stopVoice,
  warmSfx,
  warmVoice,
} from "./sounds";
import { pickRound, type RunScope, runTally } from "./trainer-rounds";

// ---------------------------------------------------------------------------
// settings
// ---------------------------------------------------------------------------
/** Seconds to answer in your head, before the answer shows. */
/** Short on purpose (owner, 2026-12-13): the drill trains quick recall. */
export const THINK_SECONDS = [3, 5, 8, 10] as const;

export type DrillSettings = {
  /** Topics to practise. Empty = every topic. */
  topics: DrillTopicId[];
  /** Seconds on the timer once the question has been read. */
  thinkSeconds: number;
  /** Read the question and the answer aloud, with the trainer's sounds. */
  playAudio: boolean;
  /** Shuffle each run, or keep the bank's order. */
  order: "shuffle" | "sequential";
};

export const DEFAULT_DRILL_SETTINGS: DrillSettings = {
  topics: [],
  thinkSeconds: 5,
  playAudio: true,
  order: "shuffle",
};

export function normalizeDrillSettings(raw: unknown): DrillSettings {
  if (!raw || typeof raw !== "object") return DEFAULT_DRILL_SETTINGS;
  const s = raw as Partial<DrillSettings>;
  return {
    topics: Array.isArray(s.topics) ? s.topics : [],
    thinkSeconds:
      typeof s.thinkSeconds === "number" &&
      (THINK_SECONDS as readonly number[]).includes(s.thinkSeconds)
        ? s.thinkSeconds
        : DEFAULT_DRILL_SETTINGS.thinkSeconds,
    playAudio:
      typeof s.playAudio === "boolean"
        ? s.playAudio
        : DEFAULT_DRILL_SETTINGS.playAudio,
    order: s.order === "sequential" ? "sequential" : "shuffle",
  };
}

// ---------------------------------------------------------------------------
// the questions and their clips
// ---------------------------------------------------------------------------
type ClipsFile = {
  clips: Record<string, { voice: string; v: number; marks?: number[] }>;
  /** Each instructor's lines between questions: each line's version. */
  banter: Record<string, Partial<Record<BanterMoment, number[]>>>;
};
const CLIPS = (clips as ClipsFile).clips;

/** When each of an answer's points starts in its clip (seconds), if marked. */
export function drillMarks(id: string): readonly number[] | undefined {
  return CLIPS[`${id}-a`]?.marks;
}

/** A question's clip, or none when it has not been recorded yet. */
export function drillClip(id: string, part: "q" | "a"): string | undefined {
  const clip = CLIPS[`${id}-${part}`];
  return clip ? drillAudio(id, part, clip.v) : undefined;
}

// ---------------------------------------------------------------------------
// the instructor's lines between questions
// ---------------------------------------------------------------------------
const BANTER = (clips as ClipsFile).banter;

/** Who asks a question: the instructor whose voice recorded it. */
export function drillVoiceOf(id: string): string | undefined {
  return CLIPS[`${id}-q`]?.voice;
}

function banterSrc(voice: string, moment: BanterMoment, n: number) {
  const v = BANTER[voice]?.[moment]?.[n];
  return v
    ? `/assets/theory-drill/sounds/banter/${voice}/${moment}-${n}.mp3?v=${v}`
    : undefined;
}

/** The line each instructor says next at each moment, picked (and fetched) ahead. */
const nextLine = new Map<string, number>();

function lineFor(voice: string, moment: BanterMoment): number | undefined {
  const count = BANTER[voice]?.[moment]?.length ?? 0;
  if (count === 0) return undefined;
  const key = `${voice}:${moment}`;
  const n = nextLine.get(key);
  if (n !== undefined && n < count) return n;
  const pick = Math.floor(Math.random() * count);
  nextLine.set(key, pick);
  return pick;
}

/**
 * A line for this moment in this instructor's voice, never the one they
 * said last time; the one after it is picked and fetched now.
 */
export function banterClip(
  voice: string | undefined,
  moment: BanterMoment,
): string | undefined {
  if (!voice) return undefined;
  const n = lineFor(voice, moment);
  if (n === undefined) return undefined;
  const count = BANTER[voice]![moment]!.length;
  if (count > 1) {
    let next = Math.floor(Math.random() * (count - 1));
    if (next >= n) next++;
    nextLine.set(`${voice}:${moment}`, next);
    warmVoice(banterSrc(voice, moment, next));
  }
  return banterSrc(voice, moment, n);
}

function warmBanter(voice: string | undefined) {
  if (!voice) return;
  for (const moment of Object.keys(BANTER[voice] ?? {}) as BanterMoment[]) {
    const n = lineFor(voice, moment);
    if (n !== undefined) warmVoice(banterSrc(voice, moment, n));
  }
}

const chance = (p: number) => Math.random() < p;
/** A person's pause after an aside, before what it leads into: short, never the same twice. */
const pauseMs = () => 120 + Math.random() * 220;

/** The sound a question plays before it is read, if it has one on disk. */
export function soundOf(question: DrillQuestion): string | undefined {
  const item = question.show?.find((s) => s.kind === "sound");
  return item?.kind === "sound" ? drillSoundSrc(item.clip) : undefined;
}

/** The questions a run may draw from. */
export function drillPool(topics: readonly DrillTopicId[]): DrillQuestion[] {
  return DRILL_QUESTIONS.filter(
    (q) => topics.length === 0 || topics.includes(q.topic),
  );
}

function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function buildQueue(
  settings: DrillSettings,
  scope: RunScope,
  progress: SignProgress,
): DrillQuestion[] {
  const order = (list: DrillQuestion[]) =>
    settings.order === "shuffle" ? shuffled(list) : list;
  if (scope.kind === "drill") {
    const ids = new Set(scope.ids);
    return order(DRILL_QUESTIONS.filter((q) => ids.has(q.id)));
  }
  const pool = drillPool(settings.topics);
  if (scope.kind === "chart") return order(pool);
  return order(pickRound(pool, progress));
}

// ---------------------------------------------------------------------------
// module-scope engine bits (one drill at a time)
// ---------------------------------------------------------------------------
let timer: ReturnType<typeof setTimeout> | null = null;
/** The answer's points as the voice reaches them, and the last seconds' ticks. */
let beats: ReturnType<typeof setTimeout>[] = [];

function clearTimer() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  for (const beat of beats) clearTimeout(beat);
  beats = [];
}

/** Seconds left when the countdown ticks (a sound and a buzz). */
export const TICK_AT = [3, 2, 1] as const;
/** Without the voice, the next point shows this long after the last. */
const POINT_GAP_MS = 450;

function silence() {
  clearTimer();
  stopVoice();
  stopAllSfx();
}

/** Buffer the next few questions' clips, so reading never waits on the network. */
function warmAhead(queue: DrillQuestion[], pos: number, on: boolean) {
  if (!on) return;
  for (const q of queue.slice(pos, pos + 3)) {
    warmVoice(soundOf(q));
    warmVoice(drillClip(q.id, "q"));
    warmVoice(drillClip(q.id, "a"));
    warmBanter(drillVoiceOf(q.id));
  }
}

/**
 * What the instructor says before the next question is read: "first" at
 * the start of a run, now and then "next" after one. Asking again (a
 * replay, a resume) says nothing.
 */
let opener: "first" | "next" | null = null;

/** The beats between things said, so nothing lands on anything else. */
const BEAT = {
  /** After the grade's sound, before the instructor's word on it. */
  afterGradeSound: 380,
  /** The mark alone on screen when nobody speaks over it. */
  markAlone: 950,
  /** The mark's way out, before the next card comes. */
  markOut: 260,
  /** The next card's way in, before anything is said over it. */
  cardIn: 420,
};

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

// ---------------------------------------------------------------------------
// store
// ---------------------------------------------------------------------------
export type DrillPhase =
  "ready" | "asking" | "thinking" | "revealed" | "graded" | "complete";

type DrillState = {
  // ---- persisted ----
  settings: DrillSettings;
  progress: SignProgress;
  /** When the boxes were last reset (ms): older boxes from another phone stay gone. */
  resetAt?: number;
  /** Rounds started today, Kenya's day: 3 a day without a pass (`signs/limits`). */
  rounds?: DayRounds;
  // ---- transient ----
  overlayOpen: boolean;
  running: boolean;
  settingsOpen: boolean;
  phase: DrillPhase;
  runScope: RunScope;
  queue: DrillQuestion[];
  pos: number;
  /** When the current timer started (ms), so the countdown can be drawn. */
  thinkStartedAt: number;
  /** How many of the answer's points are showing (one at a time as read). */
  shown: number;
  /** The last grade, `n` counting up so each one can be animated. */
  lastGrade: { result: GradeResult; n: number } | null;
  /** The mark is up (the graded beat), until it has gone again. */
  markShown: boolean;
  runRecalled: string[];
  runMissed: string[];
  runMissCount: number;
  runStreak: number;
  runBestStreak: number;
  // ---- actions ----
  start: (scope?: RunScope) => void;
  setSetting: (patch: Partial<DrillSettings>) => void;
  setSettingsOpen: (open: boolean) => void;
  resetProgress: () => void;
  revealNow: () => void;
  /** Show every point of the answer now, without waiting for the voice. */
  showAll: () => void;
  grade: (result: GradeResult) => void;
  /** Hear the question (from its sound), the answer, or the sound alone. */
  replay: (part: "q" | "a" | "sound") => void;
  pause: () => void;
  resume: () => void;
  exit: () => void;
  // ---- engine steps ----
  _ask: () => void;
  _think: () => void;
  /** `timeUp`: the timer ran out (the instructor calls time). */
  _reveal: (timeUp?: boolean) => void;
  /** After a grade's beat: the next question, or the end of the run. */
  _next: () => void;
};

const RUN_RESET = {
  runRecalled: [] as string[],
  runMissed: [] as string[],
  runMissCount: 0,
  runStreak: 0,
  runBestStreak: 0,
};

export const useDrillStore = create<DrillState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_DRILL_SETTINGS,
      progress: {},

      overlayOpen: false,
      running: false,
      settingsOpen: false,
      phase: "ready",
      runScope: { kind: "round" },
      queue: [],
      pos: 0,
      thinkStartedAt: 0,
      shown: 0,
      lastGrade: null,
      markShown: false,
      ...RUN_RESET,

      start: (requested) => {
        silence();
        const { settings, progress } = get();
        const scope = requested ?? { kind: "round" };
        const queue = buildQueue(settings, scope, progress);
        if (queue.length === 0) return;
        if (settings.playAudio) warmSfx();
        opener = "first";
        set({
          queue,
          pos: 0,
          runScope: scope,
          overlayOpen: true,
          running: true,
          settingsOpen: false,
          lastGrade: null,
          ...RUN_RESET,
        });
        analytics.drillStarted({
          questions: queue.length,
          topics: settings.topics,
          scope: scope.kind,
        });
        warmAhead(queue, 0, settings.playAudio);
        get()._ask();
      },

      setSetting: (patch) => {
        set({ settings: { ...get().settings, ...patch } });
        // Sound off mid-question: stop the voice now.
        if (patch.playAudio === false) stopVoice();
      },

      setSettingsOpen: (open) => {
        set({ settingsOpen: open });
        if (open) get().pause();
        else if (get().overlayOpen && get().phase !== "complete")
          get().resume();
      },

      resetProgress: () =>
        set({ progress: {}, resetAt: Date.now(), ...RUN_RESET }),

      revealNow: () => {
        const { phase } = get();
        if (phase === "asking" || phase === "thinking") get()._reveal();
      },

      showAll: () => {
        const { queue, pos, phase } = get();
        const question = queue[pos];
        if (phase !== "revealed" || !question) return;
        for (const beat of beats) clearTimeout(beat);
        beats = [];
        set({ shown: question.answers.length });
      },

      grade: (result) => {
        // The buttons stay tappable while they animate away: grade once.
        if (get().phase !== "revealed") return;
        const { queue, pos, settings } = get();
        const question = queue[pos];
        if (!question) return;
        silence();
        const voice = drillVoiceOf(question.id);
        if (settings.playAudio)
          playSfx(result === "knew" ? "correct" : "wrong");
        buzz(result === "knew" ? BUZZ.right : BUZZ.miss);
        set((s) => ({
          lastGrade: { result, n: (s.lastGrade?.n ?? 0) + 1 },
          markShown: true,
        }));
        const before = boxOf(get().progress, question.id);
        const progress = applyGrade(get().progress, question.id, result);
        bumpPracticeStreak();
        analytics.drillGraded({
          question: question.id,
          topic: question.topic,
          result,
          box_before: before,
          box_after: boxOf(progress, question.id),
          first_try: !get().runMissed.includes(question.id),
        });
        // Counted in the learner's practice (owner, 2026-12-13): schools,
        // staff and the practice leaderboard see questions answered.
        emitEvent("drill_graded", {
          payload: {
            question: question.id,
            result,
            box: Math.min(5, boxOf(progress, question.id)),
          },
        });
        set((s) => {
          const runStreak = result === "knew" ? s.runStreak + 1 : 0;
          if (result === "knew") {
            return {
              progress,
              runStreak,
              runBestStreak: Math.max(s.runBestStreak, runStreak),
              runRecalled: s.runRecalled.includes(question.id)
                ? s.runRecalled
                : [...s.runRecalled, question.id],
            };
          }
          // A miss comes back two questions on, in this run.
          const q = [...s.queue];
          q.splice(Math.min(s.pos + 3, q.length), 0, question);
          return {
            progress,
            runStreak,
            queue: q,
            runMissCount: s.runMissCount + 1,
            runMissed: s.runMissed.includes(question.id)
              ? s.runMissed
              : [...s.runMissed, question.id],
          };
        });

        set({ phase: "graded" });

        // The mark shows on this card; the instructor has a word on it (a
        // streak always, the rest now and then), after the grade's sound
        // and not over it; a pause; then the next question.
        const at = get().pos;
        const still = () => get().phase === "graded" && get().pos === at;
        // The mark goes first, and is gone before the next card comes.
        const next = () => {
          if (!still() || !get().running) return;
          set({ markShown: false });
          timer = setTimeout(() => {
            if (still() && get().running) get()._next();
          }, BEAT.markOut);
        };
        const streak = get().runStreak;
        const word = settings.playAudio
          ? result === "knew"
            ? streak >= 3 && streak % 3 === 0
              ? banterClip(voice, "streak")
              : chance(0.45)
                ? banterClip(voice, "right")
                : undefined
            : chance(0.6)
              ? banterClip(voice, "wrong")
              : undefined
          : undefined;
        if (word) {
          timer = setTimeout(() => {
            if (!still()) return;
            playVoice(word, () => {
              if (still()) timer = setTimeout(next, 350 + Math.random() * 250);
            });
          }, BEAT.afterGradeSound);
        } else timer = setTimeout(next, BEAT.markAlone);
      },

      _next: () => {
        clearTimer();
        set({ markShown: false });
        const { queue, pos, settings } = get();
        if (pos >= queue.length - 1) {
          const after = get();
          if (settings.playAudio) playSfx("complete");
          buzz(BUZZ.done);
          const tally = runTally(
            after.queue,
            after.runRecalled,
            after.runMissed,
          );
          analytics.drillCompleted({
            questions: tally.signsTotal,
            knew_first_try: tally.firstTry,
            miss_count: after.runMissCount,
            scope: after.runScope.kind,
          });
          set({ phase: "complete", running: false });
          // The instructor's last word, by how the run went.
          const last = queue[pos];
          const ratio = tally.signsTotal
            ? tally.firstTry / tally.signsTotal
            : 0;
          const end =
            settings.playAudio && last
              ? banterClip(
                  drillVoiceOf(last.id),
                  ratio >= 0.8
                    ? "endGood"
                    : ratio >= 0.5
                      ? "endOkay"
                      : "endLow",
                )
              : undefined;
          if (end) timer = setTimeout(() => playVoice(end), 900);
          return;
        }
        opener = "next";
        set({ pos: pos + 1 });
        warmAhead(queue, pos + 1, settings.playAudio);
        get()._ask();
      },

      replay: (part) => {
        const { queue, pos, phase } = get();
        const question = queue[pos];
        // Nothing over the mark and the instructor's word on it.
        if (!question || phase === "graded") return;
        // Hearing the question again restarts the timer once it ends.
        if (part === "q" && (phase === "asking" || phase === "thinking")) {
          get()._ask();
          return;
        }
        if (part === "sound") {
          // Mid-question, the sound comes again with the question after it.
          if (phase === "asking" || phase === "thinking") get()._ask();
          else playVoice(soundOf(question));
          return;
        }
        playVoice(drillClip(question.id, part));
      },

      pause: () => {
        silence();
        set({ running: false });
      },

      resume: () => {
        set({ running: true });
        const { phase } = get();
        // A question in progress starts again from its reading: a timer
        // half run out before the pause would be unfair. Paused on a
        // grade's mark, it goes on to the next question.
        if (phase === "asking" || phase === "thinking") get()._ask();
        else if (phase === "graded") get()._next();
      },

      exit: () => {
        silence();
        // Its clips are not held while the rest of the site runs.
        releaseVoices();
        set({
          overlayOpen: false,
          running: false,
          settingsOpen: false,
          phase: "ready",
          queue: [],
          pos: 0,
          ...RUN_RESET,
        });
      },

      _ask: () => {
        clearTimer();
        const { queue, pos, settings } = get();
        const question = queue[pos];
        if (!question) return;
        set({ phase: "asking", running: true, shown: 0 });
        const at = pos;
        const still = () => {
          const now = get();
          return now.pos === at && now.phase === "asking" && now.running;
        };
        const think = () => {
          if (still()) get()._think();
        };
        const intro = opener;
        opener = null;
        if (!settings.playAudio) {
          // Time to read it to yourself, then the timer.
          timer = setTimeout(think, 900);
          return;
        }
        const voice = drillVoiceOf(question.id);
        // A question's sound first (a siren, a horn), then its words.
        const sound = soundOf(question);
        const ask = () => {
          if (still()) playVoice(drillClip(question.id, "q"), think);
        };
        const read = () => {
          if (!still()) return;
          if (sound) playVoice(sound, ask);
          else ask();
        };
        const first =
          intro === "first"
            ? banterClip(voice, "first")
            : intro === "next" && chance(0.3)
              ? banterClip(voice, "next")
              : undefined;
        const begin = () => {
          if (!still()) return;
          if (!first) {
            read();
            return;
          }
          // Straight on from the aside into the question, as one breath.
          playVoice(first, () => {
            if (still()) timer = setTimeout(read, pauseMs());
          });
        };
        // A new card is let in before anything is said over it.
        if (intro) timer = setTimeout(begin, BEAT.cardIn);
        else begin();
      },

      _think: () => {
        clearTimer();
        set({ phase: "thinking", thinkStartedAt: Date.now() });
        const { queue, pos, settings } = get();
        const { thinkSeconds, playAudio } = settings;
        timer = setTimeout(() => get()._reveal(true), thinkSeconds * 1000);
        // Now and then the instructor hurries you, near the end.
        const question = queue[pos];
        const hurry =
          playAudio && question && thinkSeconds >= 5 && chance(0.55)
            ? banterClip(drillVoiceOf(question.id), "hurry")
            : undefined;
        if (hurry) {
          beats.push(
            setTimeout(
              () => {
                const now = get();
                if (now.pos === pos && now.phase === "thinking")
                  playVoice(hurry);
              },
              (thinkSeconds - 2.8) * 1000,
            ),
          );
        }
        // The last three seconds tick in the hand; without the voice, in
        // the ear too (with it, the instructor is the clock).
        for (const left of TICK_AT) {
          if (left >= thinkSeconds) continue;
          beats.push(
            setTimeout(
              () => {
                if (!playAudio) playSfx("tap", left === 1 ? 0.5 : 0.32);
                buzz(BUZZ.tap);
              },
              (thinkSeconds - left) * 1000,
            ),
          );
        }
      },

      _reveal: (timeUp) => {
        clearTimer();
        stopVoice();
        set({ phase: "revealed", shown: 1 });
        const { queue, pos, settings } = get();
        const question = queue[pos];
        if (!question) return;
        const clip = settings.playAudio
          ? drillClip(question.id, "a")
          : undefined;
        // Each point shows as the voice reaches it; read silently, one
        // after another.
        const points = () => {
          const marks = clip ? drillMarks(question.id) : undefined;
          for (let i = 1; i < question.answers.length; i++) {
            const ms =
              marks?.[i] !== undefined ? marks[i]! * 1000 : i * POINT_GAP_MS;
            beats.push(
              setTimeout(() => {
                const now = get();
                if (now.pos === pos && now.phase === "revealed")
                  set({ shown: Math.max(now.shown, i + 1) });
              }, ms),
            );
          }
        };
        if (!clip) {
          if (settings.playAudio) playSfx("reveal");
          points();
          return;
        }
        const still = () => {
          const now = get();
          return now.pos === pos && now.phase === "revealed";
        };
        const answer = () => {
          if (!still()) return;
          playVoice(clip);
          points();
        };
        // Out of time, the instructor often calls it first. Asked for the
        // answer, they just give it.
        const voice = drillVoiceOf(question.id);
        const call = timeUp
          ? chance(0.5)
            ? banterClip(voice, "time")
            : chance(0.4)
              ? banterClip(voice, "reveal")
              : undefined
          : undefined;
        if (call) {
          playVoice(call, () => {
            if (still()) timer = setTimeout(answer, pauseMs());
          });
        } else answer();
      },
    }),
    {
      name: "driverush:theory-drill",
      version: 1,
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? window.localStorage : noopStorage,
      ),
      partialize: (s) => ({
        settings: s.settings,
        progress: s.progress,
        resetAt: s.resetAt,
        rounds: s.rounds,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) state.settings = normalizeDrillSettings(state.settings);
      },
    },
  ),
);
