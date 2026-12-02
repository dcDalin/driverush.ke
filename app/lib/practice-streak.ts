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
};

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

function yesterdayKey(now: number): string {
  const d = new Date(now);
  d.setDate(d.getDate() - 1);
  return dayKey(d.getTime());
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
  if (state) {
    const missed = daysFrom(state.lastDay, today) - 1;
    if (missed === 0) days = state.days + 1;
    else if (missed > 0 && missed <= freezes) {
      days = state.days + 1;
      freezes -= missed;
      frozen = missed;
    }
  }
  if (days % FREEZE_EVERY === 0) freezes = Math.min(MAX_FREEZES, freezes + 1);
  return {
    days,
    best: Math.max(days, state?.best ?? 0),
    lastDay: today,
    freezes,
    frozen,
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

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("focus", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("focus", onChange);
  };
}

// "" on the client when nothing is saved, so `null` only ever means "server".
const getSnapshot = () => readRaw() ?? "";
const getServerSnapshot = () => null;

/**
 * The live streak for pages outside the trainers. `null` on the server and
 * during hydration, so a saved streak can't cause a mismatch.
 */
export function usePracticeStreak(): ReturnType<typeof liveStreak> | null {
  const raw = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );
  return React.useMemo(
    () => (raw === null ? null : liveStreak(parseStreak(raw || null))),
    [raw],
  );
}
