/**
 * A school page's search title names a year only when the school published
 * the fees it shows that year (owner, 2026-12-17: learners search "<school>
 * fee structure 2026"), so a 2024 brochure's fees never read as this year's.
 */
import { describe, expect, it } from "vitest";

import { DRIVING_SCHOOL_PAGES } from "./driving-school-pages";

describe("a school page's year is its fees' year", () => {
  it.each(DRIVING_SCHOOL_PAGES.map((page) => [page.slug, page]))(
    "%s",
    (_, page) => {
      const years = [page.title, page.description].flatMap(
        (text) => text.match(/\b20\d\d\b/g) ?? [],
      );
      if (years.length === 0) return;
      const newest = page.prices
        .map((price) => price.asOf)
        .sort()
        .at(-1);
      // A year in the title or description needs fees dated that year.
      for (const year of years) {
        expect(newest?.slice(0, 4)).toBe(year);
      }
    },
  );
});
