/**
 * A scene's traffic, live: the junction played inside `<SteppedPhysics>`
 * frame by frame, every actor a `<RigidBody>`, judged as it plays.
 */
import { useFrame } from "@react-three/fiber";
import { describe, expect, it } from "vitest";

import { junctionPlan } from "~/lib/lesson/junction-physics";
import { LiveRun, type RunPlan } from "~/lib/lesson/sim/live-run";

import { renderScene, settle, step } from "../../../../test/support/r3f";
import { LiveSim } from "./sim-world";

/** A scene's clock, ticked by the frames (as `ClockDriver` does). */
function testClock() {
  const clock = { t: 0, now: () => clock.t };
  return clock;
}

function Tick({ clock }: { clock: { t: number } }) {
  useFrame((_, dt) => {
    clock.t += dt;
  }, -110);
  return null;
}

/**
 * Your car pulls out of the side road as a matatu comes along the near
 * lane, nobody looking: they meet.
 */
function go(): RunPlan {
  const base = junctionPlan("join", { boda: false, traffic: true });
  return {
    ...base,
    input: {
      ...base.input,
      actors: base.input.actors.map((a) =>
        a.id === "matatu"
          ? { ...a, looks: false, from: 580, speed: 8, cruise: 8 }
          : { ...a, looks: false },
      ),
    },
  };
}

/** The same matatu going by, your car waiting at the line. */
function wait(): RunPlan {
  const base = junctionPlan("wait", { boda: false, traffic: true });
  return {
    ...base,
    input: {
      ...base.input,
      seconds: 4,
      actors: base.input.actors.map((a) =>
        a.id === "matatu"
          ? { ...a, looks: false, from: 580, speed: 8, cruise: 8 }
          : a,
      ),
    },
  };
}

async function play(plan: RunPlan | LiveRun, seconds: number) {
  const run = plan instanceof LiveRun ? plan : new LiveRun(plan);
  const clock = testClock();
  const take = run.take;
  const r = await renderScene(
    <>
      <Tick clock={clock} />
      <LiveSim run={run} clock={clock} />
    </>,
  );
  // Rapier loads its WebAssembly before the world (and the run's take) starts.
  await settle(() => run.take > take);
  await step(r, Math.round(seconds * 60));
  await r.unmount();
  return run;
}

describe("a scene's traffic on @react-three/rapier", () => {
  it("a junction pulled out into reports a crash through onCollisionEnter", async () => {
    const run = await play(go(), 3);
    const crash = run.crashes.find((c) => c.a === "you" || c.b === "you");
    expect(crash).toBeDefined();
    expect(crash!.t).toBeGreaterThan(1.5);
    expect(crash!.t).toBeLessThan(2.8);
    expect(run.flag?.text).toBe("Crash");
    expect(run.flag?.at).toBeCloseTo(crash!.t, 5);
  });

  it("waiting at the line reports none", async () => {
    const run = await play(wait(), 4);
    expect(run.crashes).toEqual([]);
    expect(run.flag).toBeNull();
    // The matatu drove by, close past the line: measured as it went.
    expect(run.closest).not.toBeNull();
    expect(run.closest!.gap).toBeGreaterThan(1);
  });

  it("lands the closest pass and the hardest braking in the judge", async () => {
    const run = await play(
      junctionPlan("roll", { boda: true, traffic: true }),
      3.5,
    );
    expect(run.done).toBe(true);
    expect(run.closest!.gap).toBeLessThan(1);
    expect(run.closestPassed).toBe(true);
    expect(run.flag).toEqual({ text: "Near miss", at: run.closest!.t });
    expect(run.hardest.you?.brake).toBeGreaterThan(0);
    // Written live: a sample a step, and the run's whole length.
    expect(run.tracks.you!.at(-1)!.t).toBeCloseTo(3.4, 1);
  });

  it("gives the same outcome again on a remount (Watch again)", async () => {
    const run = new LiveRun(go());
    await play(run, run.seconds + 0.1);
    expect(run.done).toBe(true);
    const first = { ...run.crashes[0]! };
    const firstEnd = { ...run.tracks.you!.at(-1)! };
    await play(run, run.seconds + 0.1);
    // A fresh world, the same run: the last take is remembered.
    expect(run.seen?.flag?.text).toBe("Crash");
    expect(run.crashes[0]!.t).toBeCloseTo(first.t, 2);
    expect(run.tracks.you!.at(-1)!.x).toBeCloseTo(firstEnd.x, 0);
  });

  it("steps no further than the clock it follows", async () => {
    const run = new LiveRun(go());
    const clock = testClock();
    const r = await renderScene(
      <>
        <Tick clock={clock} />
        <LiveSim run={run} clock={clock} />
      </>,
    );
    await settle(() => run.take > 0);
    await step(r, 30);
    // Half a second in: at most one step ahead of the clock, no flag yet.
    expect(run.t).toBeGreaterThanOrEqual(clock.t - 1e-6);
    expect(run.t).toBeLessThanOrEqual(clock.t + 1 / 60 + 1e-6);
    expect(run.flag).toBeNull();
    await r.unmount();
  });
});
