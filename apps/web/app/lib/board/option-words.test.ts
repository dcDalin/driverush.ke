/**
 * The lane options in a learner's words (`optionWords`): plain, with no
 * "minus 1" and no em dash, and always saying which lane the car leaves in.
 */
import {
  armForTurn,
  type ArmId,
  ARMS,
  laneRules,
} from "@workspace/board-core/geometry";
import {
  exitLaneWords,
  laneOptions,
  optionWords,
} from "@workspace/board-core/route-demos";
import { describe, expect, it } from "vitest";

const ALL: ArmId[] = ["S", "N", "W", "E"];

function everyOption() {
  return ALL.flatMap((arm) =>
    Array.from({ length: ARMS[arm].lanes }, (_, i) => i + 1).flatMap((lane) =>
      laneRules(ARMS[arm].lanes, lane).map((rule) => ({ arm, lane, rule })),
    ),
  );
}

describe("optionWords", () => {
  it("is plain over every lane option", () => {
    const options = everyOption();
    expect(options.length).toBeGreaterThan(30);
    for (const { arm, lane, rule } of options) {
      const words = optionWords(arm, lane, rule);
      const name = `${arm}${lane} ${rule.turn}`;
      expect(words, name).not.toMatch(/minus/i);
      expect(words, name).not.toMatch(/—/);
      expect(words, name).not.toMatch(/maintain|shift to/i);
      expect(words.startsWith(`Lane ${lane}: `), name).toBe(true);
      const out = ARMS[armForTurn(arm, rule.turn)].lanes;
      expect(words, name).toContain(exitLaneWords(out, rule.exit));
      expect(words.endsWith("."), name).toBe(true);
    }
  });

  it("says keep left from lane 1, and the road turned onto", () => {
    const [straight, left] = laneOptions("S", 1);
    expect(straight?.words).toBe(
      "Lane 1: keep left and go straight on, leaving in the left lane.",
    );
    expect(left?.words).toBe(
      "Lane 1: keep left and turn left onto the minor road, leaving in its left lane.",
    );
    expect(left?.steps).toBe(
      "Keep left and turn left onto the minor road, leaving in its left lane.",
    );
  });

  it("names the lane out by where it is, not by its number", () => {
    const right = laneOptions("S", 3).find((o) => o.turn === "right");
    expect(right?.words).toBe(
      "Lane 3: stay in lane 3 and turn right onto the minor road, leaving in its middle lane.",
    );
    // The rule sheet's words stay for the examiner-style guide page.
    expect(right?.how).toContain("(minus 1)");
    const q = laneOptions("W", 3).find((o) => o.label === "Q-turn");
    expect(q?.words).toBe(
      "Lane 3: move over to lane 4 by the island and go once round, then turn left onto the major road, leaving in its right lane.",
    );
  });

  it("tells every lane of a road apart", () => {
    expect([1, 2, 3].map((l) => exitLaneWords(3, l))).toEqual([
      "left lane",
      "middle lane",
      "right lane",
    ]);
    expect(new Set([1, 2, 3, 4].map((l) => exitLaneWords(4, l))).size).toBe(4);
  });
});
