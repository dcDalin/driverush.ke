import { describe, expect, it } from "vitest";

import {
  ACTORS,
  goodMoment,
  PERIOD,
  safeToGo,
  stillMoving,
} from "./dead-lights";

describe("the dead-lights task", () => {
  it("is not safe while anyone is still coming", () => {
    expect(safeToGo(0.5)).toBe(false);
    expect(stillMoving(0.5).map((a) => a.id)).toEqual(["matatu"]);
    expect(stillMoving(3).map((a) => a.id)).toEqual(["boda"]);
    expect(stillMoving(6.5).map((a) => a.id)).toEqual([
      "walker",
      "car",
      "lorry",
    ]);
  });

  it("counts a person on foot, not only vehicles", () => {
    expect(stillMoving(5).map((a) => a.id)).toContain("walker");
  });

  it("is safe once everyone has stopped, for about four seconds", () => {
    let safe = 0;
    for (let t = 0; t < PERIOD; t += 0.1) if (safeToGo(t)) safe += 1;
    expect(safe).toBeGreaterThanOrEqual(38);
    expect(safe).toBeLessThanOrEqual(46);
    expect(safeToGo(9)).toBe(true);
  });

  it("stops being safe when the others take their turn", () => {
    expect(safeToGo(12.6)).toBe(false);
    expect(safeToGo(13.5)).toBe(false);
  });

  it("shows a moment that is safe", () => {
    expect(safeToGo(goodMoment())).toBe(true);
  });

  it("gives every actor a track that covers the whole loop, in order", () => {
    for (const actor of ACTORS) {
      expect(actor.keys[0]?.t).toBe(0);
      expect(actor.keys.at(-1)?.t).toBe(PERIOD);
      actor.keys.forEach((k, i) => {
        if (i > 0) expect(k.t).toBeGreaterThan(actor.keys[i - 1]!.t);
      });
    }
  });
});
