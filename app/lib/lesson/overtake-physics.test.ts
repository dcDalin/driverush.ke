import { describe, expect, it } from "vitest";

import { LORRY, ONCOMING_SPEED } from "./overtake";
import { LANES, overtakeRun } from "./overtake-physics";

const LORRY_X = (LORRY.rear + LORRY.front) / 2;

describe("the overtaking choice, played by the physics", () => {
  it("passing into the matatu the lesson hides ends in a near miss or a crash", () => {
    // The lesson's hook: a continuous line, a matatu coming.
    const run = overtakeRun("overtake", { broken: false, oncoming: true });
    expect(["Near miss", "Crash"]).toContain(run.flag?.text);
  });

  it("staying behind on a continuous line: nobody is in danger", () => {
    const run = overtakeRun("wait", { broken: false, oncoming: true });
    expect(run.flag).toBeNull();
    for (const k of run.tracks.you) {
      expect(Math.abs(k.y - LANES.mine)).toBeLessThan(2);
    }
  });

  it("a clear pass on a broken line ends ahead of the lorry, back on its side", () => {
    const run = overtakeRun("overtake", { broken: true, oncoming: false });
    expect(run.flag).toBeNull();
    const end = run.tracks.you.at(-1)!;
    const lorry = run.tracks.lorry.at(-1)!;
    expect(end.x).toBeGreaterThan(lorry.x + 80);
    expect(Math.abs(end.y - LANES.mine)).toBeLessThan(12);
  });

  it("over a continuous line with nobody coming: flagged for the line", () => {
    const run = overtakeRun("overtake", { broken: false, oncoming: false });
    expect(run.flag?.text).toBe("Over a continuous line");
  });

  it("waiting on a broken line: out only once the matatu has gone by", () => {
    const run = overtakeRun("wait", { broken: true, oncoming: true });
    expect(run.flag).toBeNull();
    const you = run.tracks.you;
    const out = you.findIndex((k) => k.y > LANES.mine + 5);
    expect(out).toBeGreaterThan(0);
    expect(run.tracks.matatu[out]!.x).toBeLessThan(you[out]!.x - 40);
  });

  it("agrees with the judged road: the lorry holds its place, the matatu closes at the judged speed", () => {
    const run = overtakeRun("wait", { broken: false, oncoming: true });
    for (const k of run.tracks.lorry) {
      expect(Math.abs(k.x - LORRY_X)).toBeLessThan(8);
    }
    const m = run.tracks.matatu;
    const closing = (m[0]!.x - m[30]!.x) / (m[30]!.t - m[0]!.t);
    expect(closing).toBeGreaterThan(ONCOMING_SPEED - 5);
    expect(closing).toBeLessThan(ONCOMING_SPEED + 5);
  });

  it("is the same every time", () => {
    const a = overtakeRun("overtake", { broken: false, oncoming: true });
    expect(a).toBe(overtakeRun("overtake", { broken: false, oncoming: true }));
  });
});
