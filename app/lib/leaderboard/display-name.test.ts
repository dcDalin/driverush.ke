import { describe, expect, it } from "vitest";

import {
  displayNameProblem,
  normaliseDisplayName,
  shortName,
  shownName,
  validDisplayName,
} from "./display-name";

/**
 * The same examples as supabase/tests/database/leaderboards.test.sql
 * (`private.short_name`, `private.valid_display_name`): the rule lives in
 * both places.
 */
const SHORT_NAMES: [string | null, string | null][] = [
  ["Mark Kamau", "Mark K."],
  ["  wanjiru  ", "wanjiru"],
  ["Achieng Atieno Otieno", "Achieng O."],
  ["mary wambui", "mary W."],
  ["", null],
  [null, null],
  ["a@b.com", null],
  ["J", null],
];
const VALID = ["Mark K.", "Achieng the Ace", "Baraka M. (Kilimani)", "Jo"];
const INVALID = [
  "A",
  "ann@mail.com",
  "visit www.example",
  "Ann driverush.ke",
  "Call 0712 345 678",
  "https://x",
  "12",
  "  Mark",
  "Mark  K.",
  "a".repeat(41),
];

describe("leaderboard names", () => {
  it.each(SHORT_NAMES)("shows %j as %j", (full, shown) => {
    expect(shortName(full)).toBe(shown);
  });

  it.each(VALID)("allows %j", (name) => {
    expect(validDisplayName(name)).toBe(true);
  });

  it.each(INVALID)("refuses %j", (name) => {
    expect(validDisplayName(name)).toBe(false);
  });

  it("says why a name is refused", () => {
    expect(displayNameProblem("ann@mail.com")).toMatch(/email/);
    expect(displayNameProblem("www.example")).toMatch(/link/);
    expect(displayNameProblem("0712345678")).toMatch(/letter|phone/);
    expect(displayNameProblem("Call 0712345678")).toMatch(/phone/);
  });

  it("trims and makes spaces single, as the database keeps it", () => {
    expect(normaliseDisplayName("  Annie   the  Driver ")).toBe(
      "Annie the Driver",
    );
  });

  it("shows the written name, else the short name, else Learner", () => {
    expect(shownName("Ace", "Mark Kamau")).toBe("Ace");
    expect(shownName(null, "Mark Kamau")).toBe("Mark K.");
    expect(shownName(null, null)).toBe("Learner");
  });
});
