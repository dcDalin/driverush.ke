import { describe, expect, it } from "vitest";

import { runPlan } from "../../../test/support/run-plan";
import { LORRY, ONCOMING_SPEED } from "./overtake";
import { inPictureKey, LANES, overtakePlan } from "./overtake-physics";

const overtakeRun = (
  outcome: "overtake" | "wait",
  options: { broken: boolean; oncoming: boolean },
) => runPlan(overtakePlan(outcome, options));

const LORRY_X = (LORRY.rear + LORRY.front) / 2;

describe("the overtaking choice, played by the physics", () => {
  it("passing into the matatu the lesson hides ends in a near miss or a crash", async () => {
    // The lesson's hook: a continuous line, a matatu coming.
    const run = await overtakeRun("overtake", {
      broken: false,
      oncoming: true,
    });
    expect(["Near miss", "Crash"]).toContain(run.flag?.text);
  });

  it("staying behind on a continuous line: nobody is in danger", async () => {
    const run = await overtakeRun("wait", { broken: false, oncoming: true });
    expect(run.flag).toBeNull();
    for (const k of run.tracks.you!) {
      expect(Math.abs(k.y - LANES.mine)).toBeLessThan(2);
    }
  });

  it("a clear pass on a broken line ends ahead of the lorry, back on its side", async () => {
    const run = await overtakeRun("overtake", {
      broken: true,
      oncoming: false,
    });
    expect(run.flag).toBeNull();
    const end = run.tracks.you!.at(-1)!;
    const lorry = run.tracks.lorry!.at(-1)!;
    expect(end.x).toBeGreaterThan(lorry.x + 80);
    expect(Math.abs(end.y - LANES.mine)).toBeLessThan(12);
  });

  it("over a continuous line with nobody coming: flagged for the line", async () => {
    const run = await overtakeRun("overtake", {
      broken: false,
      oncoming: false,
    });
    expect(run.flag?.text).toBe("Over a continuous line");
  });

  it("waiting on a broken line: out only once the matatu has gone by", async () => {
    const run = await overtakeRun("wait", { broken: true, oncoming: true });
    expect(run.flag).toBeNull();
    const you = run.tracks.you!;
    const out = you.findIndex((k) => k.y > LANES.mine + 5);
    expect(out).toBeGreaterThan(0);
    expect(run.tracks.matatu![out]!.x).toBeLessThan(you[out]!.x - 40);
  });

  it("agrees with the judged road: the lorry holds its place, the matatu closes at the judged speed", async () => {
    const run = await overtakeRun("wait", { broken: false, oncoming: true });
    // Seen from the picture, which rides with the road.
    for (const k of run.tracks.lorry!.map(inPictureKey)) {
      expect(Math.abs(k.x - LORRY_X)).toBeLessThan(8);
    }
    const m = run.tracks.matatu!.map(inPictureKey);
    const second = m.findIndex((k) => k.t >= 1);
    const closing = (m[0]!.x - m[second]!.x) / (m[second]!.t - m[0]!.t);
    expect(closing).toBeGreaterThan(ONCOMING_SPEED - 5);
    expect(closing).toBeLessThan(ONCOMING_SPEED + 5);
  });

  it("says what it shows only once it has happened", async () => {
    const plan = overtakePlan("overtake", { broken: false, oncoming: true });
    const early = await runPlan(plan, 0.2);
    expect(early.flag).toBeNull();
  });
});
