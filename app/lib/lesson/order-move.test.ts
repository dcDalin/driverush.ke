import { describe, expect, it } from "vitest";

import { moveTo } from "./order-move";

describe("moveTo", () => {
  it("puts a step from the pool in an empty place", () => {
    expect(moveTo([null, null, null], 2, 1)).toEqual([null, 2, null]);
  });

  it("makes room below when dropped on a step", () => {
    expect(moveTo([0, 1, null], 2, 0)).toEqual([2, 0, 1]);
  });

  it("makes room above when nothing is free below", () => {
    expect(moveTo([null, 0, 1], 2, 2)).toEqual([0, 1, 2]);
  });

  it("moves a placed step down, the others closing up", () => {
    expect(moveTo([0, 1, 2, 3], 0, 2)).toEqual([1, 2, 0, 3]);
  });

  it("moves a placed step up, the others moving down", () => {
    expect(moveTo([0, 1, 2, 3], 3, 1)).toEqual([0, 3, 1, 2]);
  });

  it("leaves the order as it is when dropped on its own place", () => {
    expect(moveTo([0, 1, 2], 1, 1)).toEqual([0, 1, 2]);
  });

  it("takes a step back to the pool, leaving its place empty", () => {
    expect(moveTo([0, 1, 2], 1, "pool")).toEqual([0, null, 2]);
  });

  it("changes nothing when dropped nowhere", () => {
    const seq = [0, null, 1];
    expect(moveTo(seq, 1, null)).toBe(seq);
  });
});
