import { describe, expect, it } from "vitest";

import {
  judgeGo as deadLightsGo,
  PERIOD as DL_PERIOD,
  safeToGo,
} from "./dead-lights";
import {
  DANGER,
  ENTRY_X,
  gapIsSafe,
  judgeGo as gapGo,
  PERIOD as GAP_PERIOD,
} from "./junction-gap";
import { judgePass, passFault, PERIOD as PASS_PERIOD } from "./overtake";
import { judgedAt, REACTION } from "./reaction";

const step = 0.01;

/** The moments a good window closes: good at `t`, bad just after. */
function windowEnds(period: number, good: (t: number) => boolean) {
  const ends: number[] = [];
  for (let t = 0; t < period; t += step) {
    if (good(t) && !good(t + step)) ends.push(t + step);
  }
  return ends;
}

describe("judging a press on a timing task", () => {
  it("takes the moment pressed when it was good", () => {
    expect(judgedAt(3, () => true)).toEqual({ at: 3, good: true });
  });

  it("forgives a reaction time, and no more", () => {
    const good = (t: number) => t < 2;
    expect(judgedAt(2 + REACTION - 0.01, good).good).toBe(true);
    expect(judgedAt(2 + REACTION + 0.05, good).good).toBe(false);
  });

  it("forgives the gap task a press just after its gap closes", () => {
    for (const end of windowEnds(GAP_PERIOD, gapIsSafe)) {
      expect(gapGo(end + 0.1).good).toBe(true);
      expect(gapGo(end + REACTION + 0.3).good).toBe(
        gapIsSafe(end + REACTION + 0.3),
      );
    }
  });

  it("forgives the overtake a press just after its window closes", () => {
    const good = (t: number) => passFault(t) === null;
    const ends = windowEnds(PASS_PERIOD, good);
    expect(ends.length).toBeGreaterThan(0);
    for (const end of ends) {
      expect(judgePass(end + 0.1).fault).toBeNull();
    }
  });

  it("forgives the dead-lights Go a press just after someone sets off", () => {
    for (const end of windowEnds(DL_PERIOD, safeToGo)) {
      const judged = deadLightsGo(end + 0.1);
      expect(judged.safe).toBe(true);
      expect(judged.moving).toEqual([]);
    }
  });
});

describe("the gap task judges only what the picture shows", () => {
  it("counts danger only inside the 360-wide scene", () => {
    expect(DANGER.to).toBeLessThanOrEqual(345);
  });

  it("has a vehicle on screen and close from the first moment", () => {
    expect(ENTRY_X).toBeLessThan(DANGER.to);
    expect(gapIsSafe(0)).toBe(false);
  });
});

describe("the dead-lights Go task judges what is drawn", () => {
  /** The loop as the scene shows it, played once on the physics. */
  async function shownLoop() {
    const { runPlan } = await import("../../../test/support/run-plan");
    const { goLoopPlan, goLoopViews, LOOP_IDS } =
      await import("./dead-lights-physics");
    const views = goLoopViews(await runPlan(goLoopPlan()));
    return Object.fromEntries(LOOP_IDS.map((id) => [id, views[id].track])) as {
      [K in (typeof LOOP_IDS)[number]]: (typeof views)[K]["track"];
    };
  }

  it("shows nobody moving at Show me's moment", async () => {
    const { seenMoving } = await import("./dead-lights-physics");
    const { goodMoment } = await import("./dead-lights");
    expect(seenMoving(await shownLoop(), goodMoment())).toEqual([]);
  });

  it("gives at least a second each loop with nobody seen moving", async () => {
    const { seenMoving } = await import("./dead-lights-physics");
    const tracks = await shownLoop();
    let longest = 0;
    let run = 0;
    for (let t = 0; t < DL_PERIOD; t += 0.05) {
      run = seenMoving(tracks, t).length === 0 ? run + 0.05 : 0;
      longest = Math.max(longest, run);
    }
    expect(longest).toBeGreaterThan(1);
  });
});
