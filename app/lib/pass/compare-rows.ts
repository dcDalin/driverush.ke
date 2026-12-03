/**
 * What is free and what a pass opens, in words built from the real counts
 * (the board's units and levels, the theory course, the signs), so the
 * compare card can never promise more than the code gives. The card
 * (`components/pass/compare.tsx`) draws these; `compare-rows.test.ts`
 * checks the numbers.
 */
import { THEORY_COURSE } from "~/content/theory/course";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import {
  FREE_COURSE_LEVELS,
  FREE_MOCK_TRIES,
  FREE_UNITS,
} from "~/lib/board/paywall";
import { theoryOn } from "~/lib/lesson/theory-flag";
import { FREE_CHAPTERS } from "~/lib/lesson/theory-paywall";
import { SIGN_COUNT } from "~/lib/road-signs";
import { FREE_SIGN_ROUNDS } from "~/lib/signs/limits";

/** The theory course's size, given (it is behind `VITE_THEORY`). */
export type TheoryCounts = { chapters: number; freeChapters: number };

/** The days a pass runs, unless the plan says otherwise. */
export const PASS_DAYS = 60;

export type CompareRows = { free: string[]; pass: string[] };

export function compareRows({
  theory,
  signs,
  days = PASS_DAYS,
  price,
}: {
  /** Theory's counts, or null where theory is off. */
  theory: TheoryCounts | null;
  /** How many road signs there are (`SIGN_COUNT`). */
  signs: number;
  days?: number;
  /** The price as said, "KES 1,200", when the plan is known. */
  price?: string | null;
}): CompareRows {
  const free = [
    `Board: ${FREE_COURSE_LEVELS.length} of ${COURSE_LEVELS.length} levels (${FREE_UNITS === 2 ? "units 1 and 2" : `units 1 to ${FREE_UNITS}`}, a taste of the rest)`,
    FREE_MOCK_TRIES === 1 ? "One mock test" : `${FREE_MOCK_TRIES} mock tests`,
    ...(theory
      ? [
          `Theory: chapters 1 to ${theory.freeChapters}, and the first lesson of the rest`,
        ]
      : []),
    `Road signs: ${FREE_SIGN_ROUNDS} trainer rounds a day`,
  ];
  const pass = [
    `Board: all ${COURSE_LEVELS.length} levels and every mock test`,
    ...(theory
      ? [`Theory: all ${theory.chapters} chapters and road tests`]
      : []),
    `Road signs: all ${signs}, as many rounds as you like`,
    price
      ? `${days} days for ${price}, or your driving school's price`
      : `${days} days, on your own or through your driving school`,
  ];
  return { free, pass };
}

/** The rows for this build: theory's only where it is on. */
export function passCompareRows({
  price,
  days = PASS_DAYS,
}: {
  price?: string | null;
  days?: number;
} = {}) {
  return compareRows({
    theory: theoryOn()
      ? {
          chapters: THEORY_COURSE.chapters.length,
          freeChapters: FREE_CHAPTERS,
        }
      : null,
    signs: SIGN_COUNT,
    days,
    price,
  });
}
