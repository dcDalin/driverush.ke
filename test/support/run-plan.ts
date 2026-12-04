/**
 * A scene's run, played to its end on a headless Rapier world: what the
 * judges' and the drivers' tests check (`app/lib/lesson/sim/headless.ts`).
 *
 *   const run = await runPlan(junctionPlan("roll", { boda: true, traffic: true }));
 *   expect(run.flag?.text).toBe("Near miss");
 */
import { runHeadless } from "~/lib/lesson/sim/headless";
import type { LiveRun, RunPlan } from "~/lib/lesson/sim/live-run";

import { rapierWorld } from "./rapier-world";

export async function runPlan(
  plan: RunPlan | LiveRun,
  until?: number,
): Promise<LiveRun> {
  const { rapier, world } = await rapierWorld();
  try {
    return runHeadless(rapier, world, plan, until);
  } finally {
    world.free();
  }
}
