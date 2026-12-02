import { describe, expect, it } from "vitest";

import { STREET_SCENES } from "./scenes";
import {
  cutAt,
  LEAD_IN,
  outcomesOf,
  predictScene,
  STREET,
  streetRun,
  type StreetScene,
  tapRun,
  tapScore,
  withLeadIn,
} from "./street";

const scenes: [string, StreetScene][] = Object.entries(STREET_SCENES);

describe("street scenes", () => {
  it.each(scenes)("%s: the story itself crashes into nobody", (name, scene) => {
    expect(streetRun(name, scene, null).flag?.text).not.toBe("Crash");
  });

  it.each(scenes.filter(([, s]) => "outcomes" in s && s.freeze))(
    "%s: every outcome is the story up to the freeze",
    (name, scene) => {
      const freeze = scene.freeze!;
      const story = streetRun(name, scene, null);
      for (const outcome of outcomesOf(scene)) {
        const run = streetRun(name, scene, outcome);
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
    (name, scene) => {
      const { actor, from, to } = scene.hazard!;
      const run = streetRun(name, scene, null);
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
    (_, scene) => {
      const tall = /^(shop|house-|block-)/;
      for (const prop of scene.props ?? []) {
        if (prop.y >= STREET.road.bottom) expect(prop.name).not.toMatch(tall);
      }
    },
  );

  it("teaches what each decision leads to", () => {
    const s = STREET_SCENES;
    expect(
      streetRun("matatu-stage", s["matatu-stage"], "pass").flag?.text,
    ).toBe("Near miss");
    expect(
      streetRun("matatu-stage", s["matatu-stage"], "slow").flag,
    ).toBeNull();
    expect(
      streetRun("boda-on-your-left", s["boda-on-your-left"], "turn").flag?.text,
    ).toBe("Crash");
    expect(
      streetRun("boda-on-your-left", s["boda-on-your-left"], "wait").flag,
    ).toBeNull();
    expect(
      streetRun("matatu-stops-anywhere", s["matatu-stops-anywhere"], "late")
        .flag?.text,
    ).toBe("Crash");
    expect(
      streetRun("matatu-stops-anywhere", s["matatu-stops-anywhere"], "brake")
        .flag,
    ).toBeNull();
  });
});

describe("tapScore", () => {
  const window = { from: 2, to: 4 };
  it("scores the first tap: the sooner in the window, the more", () => {
    expect(tapScore([2.1], window)).toMatchObject({ score: 100, kind: "hit" });
    expect(tapScore([2.5], window).score).toBe(80);
    expect(tapScore([3.9], window).score).toBe(20);
  });
  it("scores nothing for a tap too early, too late, or none", () => {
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
  it("scores nothing for tapping to catch the window", () => {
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

  it.each(hazards)("%s: a calm lead-in, then the window", (name, scene) => {
    const clip = tapRun(name, scene);
    expect(clip.window.from).toBeGreaterThanOrEqual(
      Math.max(LEAD_IN, scene.hazard!.from) - 1e-9,
    );
    expect(clip.window.to).toBeLessThanOrEqual(clip.run.seconds);
  });

  it.each(hazards)(
    "%s: your car does not slow down before the window closes",
    (name, scene) => {
      const { run, window } = tapRun(name, scene);
      const you = run.tracks.you;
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
    (name, scene) => {
      const led = withLeadIn(scene, LEAD_IN - scene.hazard!.from);
      expect(streetRun(`${name}:led`, led, null).flag?.text).not.toBe("Crash");
    },
  );
});

describe("a scene as a prediction plays it", () => {
  it.each(scenes.filter(([, s]) => s.freeze !== undefined))(
    "%s: calm motion before the freeze, and every outcome the story up to it",
    (name, scene) => {
      const led = predictScene(name, scene);
      const freeze = led.scene.freeze!;
      expect(freeze).toBeGreaterThanOrEqual(LEAD_IN - 1e-9);
      const story = streetRun(led.name, led.scene, null);
      expect(story.flag?.text).not.toBe("Crash");
      for (const outcome of outcomesOf(led.scene)) {
        const run = streetRun(led.name, led.scene, outcome);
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

  it("teaches the same lessons led in", () => {
    const { name, scene } = predictScene(
      "matatu-stage",
      STREET_SCENES["matatu-stage"],
    );
    expect(streetRun(name, scene, "pass").flag?.text).toBe("Near miss");
    expect(streetRun(name, scene, "slow").flag).toBeNull();
  });
});
