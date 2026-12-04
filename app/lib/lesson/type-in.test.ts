import { describe, expect, it } from "vitest";

import {
  acceptedAnswers,
  fillBoxes,
  GAP,
  keptLetters,
  keyboardFor,
  letterMarks,
  numberHint,
  typedRight,
} from "./type-in";

describe("a typed answer", () => {
  it("ignores case and the spaces round it", () => {
    expect(typedRight(" Fifty ", "50", "fifty")).toBe(true);
    expect(typedRight("50", "50")).toBe(true);
    expect(typedRight("GIVE  way", "give way")).toBe(true);
    expect(typedRight("60", "50", "fifty")).toBe(false);
    expect(typedRight("", "50")).toBe(false);
  });

  it("takes every answer in also, comma separated", () => {
    expect(acceptedAnswers("50", "fifty, Fifty ,")).toEqual(["50", "fifty"]);
  });

  it("marks each letter against the answer's letter in its place", () => {
    expect(letterMarks("58", "50")).toEqual(["right", "wrong"]);
    expect(letterMarks("Stop", "stop")).toEqual([
      "right",
      "right",
      "right",
      "right",
    ]);
  });

  it("keeps the letters already right in their places", () => {
    expect(keptLetters(["60"], "50")).toEqual({ 1: "0" });
    expect(keptLetters(["sxop", "xtxx"], "Stop")).toEqual({
      0: "S",
      1: "t",
      2: "o",
      3: "p",
    });
    expect(fillBoxes("5", { 1: "0" }, 2)).toBe("50");
    expect(fillBoxes("", { 1: "0" }, 2)).toBe(`${GAP}0`);
    expect(fillBoxes("ab", {}, 4)).toBe("ab");
    expect(fillBoxes("fifty", {}, 2)).toBe("fifty");
  });

  it("brings up the number pad for a number", () => {
    expect(keyboardFor("50")).toBe("numeric");
    expect(keyboardFor("0.5")).toBe("decimal");
    expect(keyboardFor("stop")).toBe("text");
  });

  it("says too high or too low only for numbers", () => {
    expect(numberHint("60", "50")).toBe("too high");
    expect(numberHint("40", "50")).toBe("too low");
    expect(numberHint("fifty", "50")).toBeNull();
  });
});
