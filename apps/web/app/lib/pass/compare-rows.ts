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
import { FREE_CHAPTERS } from "~/lib/lesson/theory-paywall";
import { SIGN_COUNT } from "~/lib/road-signs";
import { FREE_SIGN_ROUNDS } from "~/lib/signs/limits";

import { passLength } from "./months";

/** The theory course's size, given. */
export type TheoryCounts = { chapters: number; freeChapters: number };

export type CompareRows = { free: string[]; pass: string[] };

export function compareRows({
  theory,
  signs,
  months = 1,
  price,
}: {
  /** Theory's counts, or null to leave theory out. */
  theory: TheoryCounts | null;
  /** How many road signs there are (`SIGN_COUNT`). */
  signs: number;
  /** The pass's calendar months (owner, 2026-12-06: a month, or three). */
  months?: number;
  /** The price as said, "KES 1,200", when the plan is known. */
  price?: string | null;
}): CompareRows {
  const free = [
    `Board: ${FREE_COURSE_LEVELS.length} of ${COURSE_LEVELS.length} levels (${FREE_UNITS === 2 ? "units 1 and 2" : `units 1 to ${FREE_UNITS}`}, a taste of the rest)`,
    FREE_MOCK_TRIES === 1 ? "One mock test" : `${FREE_MOCK_TRIES} mock tests`,
    ...(theory
      ? [
          `Theory: chapters 1 to ${theory.freeChapters}, the first lesson of the rest, and ${FREE_SIGN_ROUNDS} drill rounds a day`,
        ]
      : []),
    `Road signs: ${FREE_SIGN_ROUNDS} trainer rounds a day`,
  ];
  const pass = [
    `Board: all ${COURSE_LEVELS.length} levels and every mock test`,
    ...(theory
      ? [
          `Theory: all ${theory.chapters} chapters and road tests, and as many drills as you like`,
        ]
      : []),
    `Road signs: all ${signs}, as many rounds as you like`,
    price
      ? `${capital(passLength(months))} for ${price}, or your driving school's price`
      : `${capital(passLength(months))} at a time, on your own or through your driving school`,
  ];
  return { free, pass };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The rows for this build: theory's only where it is on. */
export function passCompareRows({
  price,
  months = 1,
}: {
  price?: string | null;
  months?: number;
} = {}) {
  return compareRows({
    theory: {
      chapters: THEORY_COURSE.chapters.length,
      freeChapters: FREE_CHAPTERS,
    },
    signs: SIGN_COUNT,
    months,
    price,
  });
}
