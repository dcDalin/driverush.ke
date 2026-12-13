import { describe, expect, it } from "vitest";

import { THEORY_COURSE } from "~/content/theory/course";
import { COURSE_LEVELS } from "~/lib/board/curriculum";
import { FREE_CHAPTERS } from "~/lib/lesson/theory-paywall";
import { SIGN_COUNT } from "~/lib/road-signs";

import { compareRows } from "./compare-rows";

const theory = {
  chapters: THEORY_COURSE.chapters.length,
  freeChapters: FREE_CHAPTERS,
};

describe("the compare card's words", () => {
  it("say the real counts", () => {
    const { free, pass } = compareRows({ theory, signs: SIGN_COUNT });
    expect(COURSE_LEVELS).toHaveLength(56);
    expect(free).toEqual([
      "Board: 20 of 56 levels (units 1 and 2, a taste of the rest)",
      "One mock test",
      "Theory: chapters 1 to 3, the first lesson of the rest, and 3 drill rounds a day",
      "Road signs: 3 trainer rounds a day",
    ]);
    expect(pass).toEqual([
      "Board: all 56 levels and every mock test",
      `Theory: all ${THEORY_COURSE.chapters.length} chapters and road tests, and as many drills as you like`,
      `Road signs: all ${SIGN_COUNT}, as many rounds as you like`,
      "A month at a time, on your own or through your driving school",
    ]);
  });

  it("name the price when the plan is known", () => {
    const { pass } = compareRows({
      theory,
      signs: SIGN_COUNT,
      price: "KES 1,200",
    });
    expect(pass.at(-1)).toBe(
      "A month for KES 1,200, or your driving school's price",
    );
  });

  it("leave theory out where it is off", () => {
    const { free, pass } = compareRows({ theory: null, signs: SIGN_COUNT });
    expect([...free, ...pass].join(" ")).not.toMatch(/theory/i);
  });

  it("never use an em dash", () => {
    const { free, pass } = compareRows({ theory, signs: SIGN_COUNT });
    expect([...free, ...pass].join(" ")).not.toContain("—");
  });
});
