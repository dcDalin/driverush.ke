/**
 * The gentle way to a pass (owner, 2026-12-03): an offer comes only after
 * the learner has got something out of DriveRush, and it leads with what
 * they did ("You've passed 14 levels. Routes and parking are next").
 *
 * - The moments: the free road of the board done (the next level needs a
 *   pass), the free theory chapters done (the next lesson needs one), a
 *   third day in a row. The walls (a locked level or lesson, the signs'
 *   daily limit) are not offers: they show whenever they are met.
 * - At most one offer card a session (`claimOffer`, sessionStorage), always
 *   dismissible, never over a task in play: it sits on calm pages (home,
 *   the course map).
 *
 * Pure, so tests can walk it; `components/pass/offer-card.tsx` draws it.
 */
import {
  type CourseProgress,
  doneCount,
  levelDone,
  nextLevel,
} from "~/lib/board/curriculum";
import { COURSE_UNITS, levelFree } from "~/lib/board/paywall";
import type { Stop } from "~/lib/lesson/course-progress";

/** Where an offer was shown or taken, for `offer_shown` / `offer_clicked`. */
export type OfferSurface =
  | "board_wall"
  | "lesson_wall"
  | "signs_limit"
  | "level_done"
  | "chapter_done"
  | "streak";

/** An offer card's words. */
export type OfferMoment = {
  surface: Extract<OfferSurface, "level_done" | "chapter_done" | "streak">;
  /** What they did, first. */
  title: string;
  /**
   * What a pass opens next, as a clause ("Routes and parking are next"):
   * the card ends it with ", with a pass." or names the school's pass.
   */
  next: string;
};

/** Days in a row that earn the streak's offer. */
export const OFFER_STREAK_DAYS = 3;

const SESSION_KEY = "driverush:offer-shown";

/** "Routes and parking", "The roundabout, routes and parking". */
export function sayList(titles: readonly string[]): string {
  const words = titles.map((t, i) =>
    i === 0 ? t : t.charAt(0).toLowerCase() + t.slice(1),
  );
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** The board's moment: the next level is the first one a pass opens. */
export function boardMoment(saved: CourseProgress): OfferMoment | null {
  const next = nextLevel(saved);
  if (next.kind === "mock" || levelFree(next)) return null;
  const done = doneCount(saved);
  if (done === 0) return null;
  // The units still ahead, from the one the next level is in.
  const from = COURSE_UNITS.findIndex((u) => u.id === next.unit);
  const ahead = COURSE_UNITS.slice(from).filter((u) =>
    u.levels.some((l) => !levelDone(l, saved)),
  );
  return {
    surface: "level_done",
    title: `You've passed ${done} ${done === 1 ? "level" : "levels"}.`,
    next: `${sayList(ahead.map((u) => u.title))} ${ahead.length === 1 ? "is" : "are"} next`,
  };
}

/** Theory's moment: the free lessons are done and the next needs a pass. */
export function theoryMoment(
  stops: readonly Stop[],
  free: (stop: Stop) => boolean,
): OfferMoment | null {
  const next = stops.find((s) => s.state === "next");
  if (!next || free(next)) return null;
  const done = stops.filter(
    (s) => s.kind === "lesson" && s.state === "done",
  ).length;
  if (done === 0) return null;
  return {
    surface: "chapter_done",
    title: `You've finished ${done} theory ${done === 1 ? "lesson" : "lessons"}.`,
    next: `Chapter ${next.chapter.n}, ${next.chapter.title}, is next`,
  };
}

/** The streak's moment: a third day in a row (or more). */
export function streakMoment(days: number): OfferMoment | null {
  if (days < OFFER_STREAK_DAYS) return null;
  return {
    surface: "streak",
    title: `${days} days in a row.`,
    next: "Keep it going on every level, lesson and sign",
  };
}

/** The first moment that applies, board first (the owner's order). */
export function pickMoment(input: {
  full: boolean;
  board: CourseProgress | null;
  theory: { stops: readonly Stop[]; free: (stop: Stop) => boolean } | null;
  streakDays: number;
}): OfferMoment | null {
  if (input.full) return null;
  return (
    (input.board ? boardMoment(input.board) : null) ??
    (input.theory
      ? theoryMoment(input.theory.stops, input.theory.free)
      : null) ??
    streakMoment(input.streakDays)
  );
}

/**
 * Whether an offer card may show now: none has this session. Taking it
 * marks the session, so the next page shows none. Storage blocked: no
 * offer (the quiet choice).
 */
export function claimOffer(
  storage: Pick<Storage, "getItem" | "setItem"> | null,
  surface: OfferSurface,
): boolean {
  if (!storage) return false;
  try {
    if (storage.getItem(SESSION_KEY)) return false;
    storage.setItem(SESSION_KEY, surface);
    return true;
  } catch {
    return false;
  }
}

/** The offer shown this session, if one was. */
export function offerShown(
  storage: Pick<Storage, "getItem"> | null,
): string | null {
  try {
    return storage?.getItem(SESSION_KEY) ?? null;
  } catch {
    return null;
  }
}
