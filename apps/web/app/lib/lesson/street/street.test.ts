import { describe, expect, it } from "vitest";

import { runPlan } from "../../../../test/support/run-plan";
import { STREET_SCENES } from "./scenes";
import {
  cutAt,
  LEAD_IN,
  outcomesOf,
  predictScene,
  STREET,
  streetPlan,
  type StreetScene,
  tapRun,
  tapScore,
  withLeadIn,
} from "./street";

/** One run of a scene, played to its end on the physics. */
const streetRun = (_name: string, scene: StreetScene, outcome: string | null) =>
  runPlan(streetPlan(scene, outcome));

const scenes: [string, StreetScene][] = Object.entries(STREET_SCENES);

describe("street scenes", () => {
  it.each(scenes)(
    "%s: the story itself crashes into nobody",
    async (name, scene) => {
      expect((await streetRun(name, scene, null)).flag?.text).not.toBe("Crash");
    },
  );

  it.each(scenes.filter(([, s]) => "outcomes" in s && s.freeze))(
    "%s: every outcome is the story up to the freeze",
    async (name, scene) => {
      const freeze = scene.freeze!;
      const story = await streetRun(name, scene, null);
      for (const outcome of outcomesOf(scene)) {
        const run = await streetRun(name, scene, outcome);
        for (const [id, track] of Object.entries(story.tracks)) {
          const a = cutAt(track, freeze);
          const b = cutAt(run.tracks[id]!, freeze);
          expect(b.length).toBe(a.length);
          b.forEach((k, i) => {
            expect(Math.abs(k.x - a[i]!.x)).toBeLessThan(0.5);
            expect(Math.abs(k.y - a[i]!.y)).toBeLessThan(0.5);
          });
        }
      }
    },
  );

  it.each(scenes.filter(([, s]) => "hazard" in s))(
    "%s: the hazard moves within its window, inside the run",
    async (name, scene) => {
      const { actor, from, to } = scene.hazard!;
      const run = await streetRun(name, scene, null);
      const track = run.tracks[actor];
      expect(track).toBeDefined();
      expect(from).toBeLessThan(to);
      expect(to).toBeLessThanOrEqual(run.seconds);
      const start = cutAt(track!, 0).at(-1)!;
      const end = cutAt(track!, to).at(-1)!;
      expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeGreaterThan(3);
    },
  );

  it.each(scenes)(
    "%s: nothing tall stands on the near side, in front of the road",
    async (_, scene) => {
      const tall = /^(shop|house-|block-)/;
      for (const prop of scene.props ?? []) {
        if (prop.y >= STREET.road.bottom) expect(prop.name).not.toMatch(tall);
      }
    },
  );

  it("teaches what each decision leads to", async () => {
    const s = STREET_SCENES;
    const flag = async (name: keyof typeof s, outcome: string) =>
      (await streetRun(name, s[name], outcome)).flag;
    expect((await flag("matatu-stage", "pass"))?.text).toBe("Near miss");
    expect(await flag("matatu-stage", "slow")).toBeNull();
    expect((await flag("boda-on-your-left", "turn"))?.text).toBe("Crash");
    expect(await flag("boda-on-your-left", "wait")).toBeNull();
    expect((await flag("matatu-stops-anywhere", "late"))?.text).toBe("Crash");
    expect(await flag("matatu-stops-anywhere", "brake")).toBeNull();
  });
});

describe("tapScore", () => {
  const window = { from: 2, to: 4 };
  it("scores the first tap: the sooner in the window, the more", async () => {
    expect(tapScore([2.1], window)).toMatchObject({ score: 100, kind: "hit" });
    expect(tapScore([2.5], window).score).toBe(80);
    expect(tapScore([3.9], window).score).toBe(20);
  });
  it("scores nothing for a tap too early, too late, or none", async () => {
    // One tap at the clue, before the window, is forgiven.
    expect(tapScore([1, 2.5], window)).toMatchObject({
      score: 80,
      kind: "hit",
    });
    expect(tapScore([1], window)).toMatchObject({ score: 0, kind: "early" });
    expect(tapScore([0.2, 1.4, 3], window).kind).toBe("early");
    expect(tapScore([4.5], window)).toMatchObject({ score: 0, kind: "late" });
    expect(tapScore([], window)).toMatchObject({ score: 0, kind: "none" });
  });
  it("scores nothing for tapping to catch the window", async () => {
    // Six taps 0.8 s apart: the QA's way to win before.
    const spaced = Array.from({ length: 6 }, (_, i) => 0.4 + i * 0.8);
    expect(tapScore(spaced, window).score).toBe(0);
    expect(tapScore([2.1, 2.6, 3.0], window).kind).toBe("spam");
    // Two taps, well apart, are not spam: the first counts.
    expect(tapScore([2.1, 3.9], window).score).toBe(100);
  });
});

describe("the clip a learner taps on", () => {
  const hazards = scenes.filter(([, s]) => s.hazard);

  it.each(hazards)(
    "%s: a calm lead-in, then the window",
    async (name, scene) => {
      const clip = tapRun(name, scene);
      expect(clip.window.from).toBeGreaterThanOrEqual(
        Math.max(LEAD_IN, scene.hazard!.from) - 1e-9,
      );
      expect(clip.window.to).toBeLessThanOrEqual(clip.seconds);
    },
  );

  it.each(hazards)(
    "%s: your car does not slow down before the window closes",
    async (name, scene) => {
      const clip = tapRun(name, scene);
      const { window } = clip;
      const you = (await runPlan(clip.plan)).tracks.you;
      if (!you) return;
      const speedAt = (t: number) => {
        const i = you.findIndex((k) => k.t >= t);
        const a = you[Math.max(0, i - 3)]!;
        const b = you[Math.max(1, i)]!;
        return Math.hypot(b.x - a.x, b.y - a.y) / (b.t - a.t || 1);
      };
      const start = speedAt(0.3);
      // A car that sets off on its own (a junction) is not braking.
      if (start < 5) return;
      expect(speedAt(window.to)).toBeGreaterThan(start * 0.9);
    },
  );

  it.each(hazards)(
    "%s: the story, led in, still crashes into nobody",
    async (name, scene) => {
      const led = withLeadIn(scene, LEAD_IN - scene.hazard!.from);
      expect((await streetRun(`${name}:led`, led, null)).flag?.text).not.toBe(
        "Crash",
      );
    },
  );
});

describe("a scene as a prediction plays it", () => {
  it.each(scenes.filter(([, s]) => s.freeze !== undefined))(
    "%s: calm motion before the freeze, and every outcome the story up to it",
    async (name, scene) => {
      const led = predictScene(name, scene);
      const freeze = led.scene.freeze!;
      expect(freeze).toBeGreaterThanOrEqual(LEAD_IN - 1e-9);
      const story = await streetRun(led.name, led.scene, null);
      expect(story.flag?.text).not.toBe("Crash");
      for (const outcome of outcomesOf(led.scene)) {
        const run = await streetRun(led.name, led.scene, outcome);
        for (const [id, track] of Object.entries(story.tracks)) {
          const a = cutAt(track, freeze);
          const b = cutAt(run.tracks[id]!, freeze);
          b.forEach((k, i) => {
            expect(Math.abs(k.x - a[i]!.x)).toBeLessThan(0.5);
          });
        }
      }
    },
  );

  it("teaches the same lessons led in", async () => {
    const { name, scene } = predictScene(
      "matatu-stage",
      STREET_SCENES["matatu-stage"],
    );
    expect((await streetRun(name, scene, "pass")).flag?.text).toBe("Near miss");
    expect((await streetRun(name, scene, "slow")).flag).toBeNull();
  });
});
