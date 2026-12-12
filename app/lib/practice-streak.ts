/**
 * Days in a row a learner has practised, shared by both trainers. Any grade in
 * either trainer counts as practice for that day.
 *
 * Streak freezes (as Duolingo's): every 7 days in a row earns one, up to
 * `MAX_FREEZES`. A missed day is covered by a freeze, used up when the
 * learner next practises, so a busy day does not wipe a long streak.
 *
 * Kept under its own localStorage key rather than in a trainer store, so adding
 * it never bumps a store's persist version (which would wipe progress).
 */
import * as React from "react";

import { useStoreString } from "./progress/snapshot";

export const STREAK_KEY = "driverush:streak";

export type PracticeStreak = {
  /** Days in a row, ending on `lastDay`. */
  days: number;
  best: number;
  /** Local calendar day, `YYYY-MM-DD`. */
  lastDay: string;
  /** Freezes saved up, each covering one missed day. */
  freezes?: number;
  /** Freezes the last practice day used (to say so once). */
  frozen?: number;
  /** The last practice days (`YYYY-MM-DD`, oldest first), for the week strip. */
  recent?: string[];
  /** The last days a freeze covered, for the week strip. */
  frozenOn?: string[];
};

/** How many days `recent` and `frozenOn` keep: two weeks, so a week strip is whole. */
export const RECENT_DAYS = 14;

/** The streaks worth a moment (and a nudge the day before; `notify_nudges`). */
export const STREAK_MILESTONES = [3, 7, 14, 30] as const;

/** A freeze is earned every this many days in a row. */
export const FREEZE_EVERY = 7;
export const MAX_FREEZES = 2;

/** Whole calendar days from one `YYYY-MM-DD` to another. */
function daysFrom(from: string, to: string): number {
  const at = (d: string) => {
    const [y, m, day] = d.split("-").map(Number) as [number, number, number];
    return new Date(y, m - 1, day, 12).getTime();
  };
  return Math.round((at(to) - at(from)) / 86_400_000);
}

export function dayKey(time: number): string {
  const d = new Date(time);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** The calendar day `n` days after `day` (before, when negative). */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return dayKey(new Date(y, m - 1, d + n, 12).getTime());
}

function yesterdayKey(now: number): string {
  return addDays(dayKey(now), -1);
}

/** Add days to a kept list: no repeats, sorted, the last `RECENT_DAYS` only. */
function keep(list: readonly string[] | undefined, add: readonly string[]) {
  return [...new Set([...(list ?? []), ...add])].sort().slice(-RECENT_DAYS);
}

/** Count today as practised (pure). Same day twice changes nothing. */
export function recordPracticeDay(
  state: PracticeStreak | null,
  now = Date.now(),
): PracticeStreak {
  const today = dayKey(now);
  if (state?.lastDay === today) return state;
  let freezes = state?.freezes ?? 0;
  let frozen = 0;
  let days = 1;
  const covered: string[] = [];
  if (state) {
    const missed = daysFrom(state.lastDay, today) - 1;
    if (missed === 0) days = state.days + 1;
    else if (missed > 0 && missed <= freezes) {
      days = state.days + 1;
      freezes -= missed;
      frozen = missed;
      for (let i = 1; i <= missed; i++) covered.push(addDays(state.lastDay, i));
    }
  }
  if (days % FREEZE_EVERY === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
  return {
    days,
    best: Math.max(days, state?.best ?? 0),
    lastDay: today,
    freezes,
    frozen,
    recent: keep(state ? recentDays(state) : [], [today]),
    frozenOn: keep(state?.frozenOn, covered),
  };
}

/**
 * The streak as it stands now: still alive if the last practice was today or
 * yesterday, otherwise 0. `practisedToday` says whether today is already in.
 */
export function liveStreak(
  state: PracticeStreak | null,
  now = Date.now(),
): {
  days: number;
  practisedToday: boolean;
  /** Freezes saved up. */
  freezes: number;
  /** Freezes practising today would use (days missed since). */
  frozenDays: number;
} {
  if (!state)
    return { days: 0, practisedToday: false, freezes: 0, frozenDays: 0 };
  const freezes = state.freezes ?? 0;
  if (state.lastDay === dayKey(now)) {
    return { days: state.days, practisedToday: true, freezes, frozenDays: 0 };
  }
  if (state.lastDay === yesterdayKey(now)) {
    return { days: state.days, practisedToday: false, freezes, frozenDays: 0 };
  }
  const missed = daysFrom(state.lastDay, dayKey(now)) - 1;
  if (missed > 0 && missed <= freezes) {
    return {
      days: state.days,
      practisedToday: false,
      freezes,
      frozenDays: missed,
    };
  }
  return { days: 0, practisedToday: false, freezes, frozenDays: 0 };
}

/**
 * The days practised that are still worth drawing. A streak saved before
 * the store kept them is read back from its length: the last `days` days to
 * `lastDay` (freezes could have stretched it, so this is the best guess).
 */
export function recentDays(state: PracticeStreak): string[] {
  if (state.recent?.length) return state.recent;
  const n = Math.min(state.days, RECENT_DAYS);
  return Array.from({ length: n }, (_, i) => addDays(state.lastDay, i - n + 1));
}

export type StripDay = {
  /** `YYYY-MM-DD`. */
  day: string;
  /** One letter, Monday first. */
  letter: string;
  /**
   * done: practised. frozen: a freeze covered it. today: not yet (fills
   * when done). missed: neither. later: still to come this week.
   */
  state: "done" | "frozen" | "today" | "missed" | "later";
};

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"] as const;

/** This week, Monday to Sunday, day by day: the streak sheet's strip. */
export function weekStrip(
  state: PracticeStreak | null,
  now = Date.now(),
): StripDay[] {
  const today = dayKey(now);
  const monday = addDays(today, -((new Date(now).getDay() + 6) % 7));
  const done = new Set(state ? recentDays(state) : []);
  const frozen = new Set(state?.frozenOn ?? []);
  return LETTERS.map((letter, i) => {
    const day = addDays(monday, i);
    const at: StripDay["state"] = done.has(day)
      ? "done"
      : frozen.has(day)
        ? "frozen"
        : day === today
          ? "today"
          : day > today
            ? "later"
            : "missed";
    return { day, letter, state: at };
  });
}

/**
 * The next streak worth reaching from `days` (`null` past the last): the
 * sheet's bar, and how many days are left to it.
 */
export function nextMilestone(
  days: number,
): { target: number; left: number; from: number } | null {
  const at = STREAK_MILESTONES.findIndex((m) => m > days);
  if (at < 0) return null;
  const target = STREAK_MILESTONES[at]!;
  return {
    target,
    left: target - days,
    from: at === 0 ? 0 : STREAK_MILESTONES[at - 1]!,
  };
}

/** Days still to go to the next freeze (every `FREEZE_EVERY` days in a row). */
export function daysToFreeze(days: number): number {
  return FREEZE_EVERY - (days % FREEZE_EVERY);
}

const dayList = (v: unknown): string[] | undefined =>
  Array.isArray(v)
    ? v.filter(
        (d): d is string =>
          typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d),
      )
    : undefined;

export function parseStreak(raw: string | null): PracticeStreak | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<PracticeStreak>;
    if (typeof v.days !== "number" || typeof v.lastDay !== "string") {
      return null;
    }
    return {
      days: v.days,
      best: v.best ?? v.days,
      lastDay: v.lastDay,
      freezes: typeof v.freezes === "number" ? v.freezes : 0,
      frozen: typeof v.frozen === "number" ? v.frozen : 0,
      recent: dayList(v.recent),
      frozenOn: dayList(v.frozenOn),
    };
  } catch {
    return null;
  }
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STREAK_KEY);
  } catch {
    return null;
  }
}

/** Mark today as practised. Called on every grade; cheap after the first. */
export function bumpPracticeStreak(now = Date.now()): PracticeStreak | null {
  if (typeof window === "undefined") return null;
  const before = parseStreak(readRaw());
  const after = recordPracticeDay(before, now);
  if (after !== before) {
    try {
      window.localStorage.setItem(STREAK_KEY, JSON.stringify(after));
    } catch {
      // Private mode / storage full: the streak just won't stick.
    }
  }
  return after;
}

/** Read the saved streak outside React (e.g. in a store, at run end). */
export function readPracticeStreak(): PracticeStreak | null {
  if (typeof window === "undefined") return null;
  return parseStreak(readRaw());
}

/**
 * The live streak for pages outside the trainers. `null` on the server and
 * during hydration, so a saved streak can't cause a mismatch.
 */
export function usePracticeStreak(): ReturnType<typeof liveStreak> | null {
  return useStreakState()?.live ?? null;
}

/**
 * The saved streak and the live one, for the streak chip and sheet. `null`
 * on the server and during hydration, as `usePracticeStreak`.
 */
export function useStreakState(): {
  saved: PracticeStreak | null;
  live: ReturnType<typeof liveStreak>;
} | null {
  // The account's copy on a learner page until the phone holds it.
  const raw = useStoreString("streak");
  return React.useMemo(() => {
    if (raw === null) return null;
    const saved = parseStreak(raw || null);
    return { saved, live: liveStreak(saved) };
  }, [raw]);
}
