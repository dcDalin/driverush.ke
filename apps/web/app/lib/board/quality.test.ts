import { fullBoardSvg, laneNumbers } from "@workspace/board-core/full-board";
import { describe, expect, it } from "vitest";

import {
  antialiasFor,
  deviceClass,
  floorRung,
  fpsSummary,
  isStrongGpu,
  isWeakGpu,
  LADDER,
  MID_RUNG,
  parseRung,
  PIXEL_BUDGET,
  pixelRatio,
  rungAt,
  SCENE_LADDER,
  sceneRungAt,
  sceneRungFromBoard,
  sceneStartFrom,
  sceneStepDown,
  sceneStepUp,
  stepDown,
  stepUp,
  tierFor,
} from "./quality";

describe("the picture a device starts on", () => {
  it("is the full one on an ordinary phone", () => {
    // A mid-range Android: four cores were enough to be sent to "low" before.
    expect(tierFor("auto", { memory: 4, cores: 4 })).toBe("high");
    expect(tierFor("auto", { memory: 4, cores: 8 })).toBe("high");
    // Safari says nothing about memory, and little about the chip.
    expect(tierFor("auto", { cores: 6, renderer: "Apple GPU" })).toBe("high");
    expect(tierFor("auto", {})).toBe("high");
  });

  it("is the lighter one only where the device is plainly short", () => {
    expect(tierFor("auto", { memory: 2, cores: 8 })).toBe("low");
    expect(tierFor("auto", { memory: 8, cores: 2 })).toBe("low");
    expect(tierFor("auto", { maxTexture: 2048 })).toBe("low");
    expect(tierFor("auto", { renderer: "Mali-400 MP" })).toBe("low");
    expect(
      tierFor("auto", {
        renderer: "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))",
      }),
    ).toBe("low");
  });

  it("is whatever the learner asked for", () => {
    expect(tierFor("high", { memory: 1, cores: 1 })).toBe("high");
    expect(tierFor("low", { memory: 16, cores: 12 })).toBe("low");
  });

  it("does not mistake a current chip for an old one", () => {
    expect(isWeakGpu("Adreno (TM) 308")).toBe(true);
    expect(isWeakGpu("Adreno (TM) 610")).toBe(false);
    expect(isWeakGpu("Adreno (TM) 618")).toBe(false);
    expect(isWeakGpu("Mali-G52 MC2")).toBe(false);
    expect(isWeakGpu("Mali-G57 MC2")).toBe(false);
    expect(isWeakGpu("Mali-G76 MC4")).toBe(false);
    expect(isWeakGpu("Mali-T720")).toBe(true);
    expect(isWeakGpu("Mali-T880")).toBe(false);
    expect(isWeakGpu("PowerVR SGX 544MP")).toBe(true);
    expect(isWeakGpu("PowerVR B-Series BXM-8-256")).toBe(false);
    expect(isWeakGpu(undefined)).toBe(false);
  });

  it("knows the entry chips of the cheapest phones (Tecno, Infinix, itel)", () => {
    for (const chip of [
      "PowerVR Rogue GE8320",
      "PowerVR Rogue GE8322",
      "PowerVR Rogue GE8300",
      "Mali-G51",
      "Mali-G52 MC1",
      "Mali-G57 MC1",
      "Adreno (TM) 505",
      "Adreno (TM) 506",
      "Adreno (TM) 508",
      "Adreno (TM) 509",
      "Adreno (TM) 510",
      "Adreno (TM) 512",
      "ANGLE (Qualcomm, Adreno (TM) 506, OpenGL ES 3.2)",
    ]) {
      expect(isWeakGpu(chip), chip).toBe(true);
      expect(tierFor("auto", { memory: 4, cores: 8, renderer: chip })).toBe(
        "low",
      );
    }
    // Not their bigger brothers.
    expect(isWeakGpu("Adreno (TM) 530")).toBe(false);
    expect(isWeakGpu("Adreno (TM) 5100")).toBe(false);
  });

  it("starts a phone that is only just up to it a step down", () => {
    expect(deviceClass({ memory: 4, cores: 8 })).toBe("mid");
    expect(deviceClass({ memory: 8, renderer: "Mali-G52 MC2" })).toBe("mid");
    expect(deviceClass({ memory: 8, renderer: "Mali-G57 MC2" })).toBe("mid");
    expect(deviceClass({ memory: 8, renderer: "Adreno (TM) 610" })).toBe("mid");
    expect(deviceClass({ memory: 2 })).toBe("low");
    // The full picture, from its second step; never when asked for "Sharp".
    expect(tierFor("auto", { memory: 4 })).toBe("high");
    expect(floorRung("auto", { memory: 4 })).toBe(MID_RUNG);
    expect(floorRung("high", { memory: 4 })).toBe(0);
    expect(rungAt("high", MID_RUNG).shadow).toBeLessThan(2048);
  });

  it("starts a device it doesn't plainly know a step down", () => {
    for (const device of [
      {},
      { memory: 8, cores: 8 },
      // Safari hides the chip, and the browser may only say "WebKit WebGL".
      { cores: 6, renderer: "Apple GPU" },
      { memory: 8, renderer: "WebKit WebGL" },
      // A laptop's built-in graphics.
      {
        memory: 8,
        renderer:
          "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)",
      },
      { memory: 8, renderer: "ANGLE (AMD, AMD Radeon(TM) Graphics, D3D11)" },
    ]) {
      expect(deviceClass(device), JSON.stringify(device)).toBe("mid");
      expect(tierFor("auto", device)).toBe("high");
      expect(floorRung("auto", device)).toBe(MID_RUNG);
    }
  });

  it("starts a chip it knows to be strong at the top", () => {
    for (const chip of [
      "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)",
      "NVIDIA GeForce GTX 980, or similar",
      "ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)",
      "ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)",
      "Adreno (TM) 740",
      "Adreno (TM) 650",
      "Mali-G710 MC10",
      "Immortalis-G715",
      "Samsung Xclipse 920",
    ]) {
      expect(isStrongGpu(chip), chip).toBe(true);
      expect(deviceClass({ memory: 8, renderer: chip }), chip).toBe("high");
      expect(floorRung("auto", { memory: 8, renderer: chip })).toBe(0);
    }
    for (const chip of ["Adreno (TM) 618", "Mali-G76 MC4", "Apple GPU"]) {
      expect(isStrongGpu(chip), chip).toBe(false);
    }
    // Short of memory comes first, whatever the chip.
    expect(deviceClass({ memory: 4, renderer: "Adreno (TM) 740" })).toBe("mid");
  });
});

describe("how sharp the scene is drawn", () => {
  const phone = { native: 3, width: 390, height: 844 };

  it("draws a 3x phone at 2 pixels per pixel, never more", () => {
    expect(pixelRatio(rungAt("high", 0), phone)).toBe(2);
    expect(Math.max(...LADDER.high.map((s) => s.dpr))).toBeLessThanOrEqual(2);
  });

  it("smooths edges only on a screen where they show", () => {
    expect(antialiasFor(1)).toBe(true);
    expect(antialiasFor(1.5)).toBe(true);
    expect(antialiasFor(2)).toBe(false);
    expect(antialiasFor(3)).toBe(false);
  });

  it("never asks for more than the screen has", () => {
    expect(
      pixelRatio(rungAt("high", 0), { native: 2, width: 390, height: 844 }),
    ).toBe(2);
    expect(
      pixelRatio(rungAt("high", 0), { native: 1, width: 1280, height: 720 }),
    ).toBe(1);
  });

  it("holds a huge screen to the budget", () => {
    const big = { native: 2, width: 1920, height: 1080 };
    const ratio = pixelRatio(rungAt("high", 0), big);
    expect(ratio).toBeLessThan(2);
    expect(ratio).toBeGreaterThanOrEqual(1);
    expect(big.width * big.height * ratio * ratio).toBeLessThanOrEqual(
      PIXEL_BUDGET * 1.02,
    );
  });

  it("draws the lighter picture at most 1.25 pixels per pixel", () => {
    expect(pixelRatio(rungAt("low", 0), phone)).toBe(1.25);
    expect(Math.max(...LADDER.low.map((s) => s.dpr))).toBeLessThanOrEqual(1.25);
  });
});

describe("the ladder", () => {
  it("gives up shadows before any sharpness", () => {
    const steps = LADDER.high;
    const firstSofter = steps.findIndex((s) => s.dpr < steps[0]!.dpr);
    const lastShadow = steps.map((s) => s.shadow > 0).lastIndexOf(true);
    expect(lastShadow).toBeLessThan(firstSofter);
    for (let i = 1; i < steps.length; i += 1) {
      expect(steps[i]!.shadow).toBeLessThanOrEqual(steps[i - 1]!.shadow);
      expect(steps[i]!.dpr).toBeLessThanOrEqual(steps[i - 1]!.dpr);
    }
  });

  it("never blurs the full picture down to one pixel per pixel", () => {
    expect(Math.min(...LADDER.high.map((s) => s.dpr))).toBeGreaterThan(1);
  });

  it("passes over a step that changes nothing on this screen", () => {
    const twoX = { native: 2, width: 390, height: 844 };
    // 0 to 1 halves the shadow picture, 1 to 2 drops it.
    expect(stepDown("high", 0, twoX)).toBe(1);
    expect(stepDown("high", 1, twoX)).toBe(2);
    expect(stepDown("high", 2, twoX)).toBe(3);
    expect(stepDown("high", 4, twoX)).toBe(5);
    // On a 1.5x screen, capping at 1.75 changes nothing: straight to 1.25.
    const oneHalf = { native: 1.5, width: 390, height: 844 };
    expect(stepDown("high", 2, oneHalf)).toBe(5);
  });

  it("climbs back the way it came, passing over what changes nothing", () => {
    const twoX = { native: 2, width: 390, height: 844 };
    expect(stepUp("high", 5, twoX)).toBe(4);
    expect(stepUp("high", 3, twoX)).toBe(2);
    expect(stepUp("high", 2, twoX)).toBe(1);
    expect(stepUp("high", MID_RUNG, twoX)).toBe(0);
    expect(stepUp("high", 0, twoX)).toBe(0);
    const oneHalf = { native: 1.5, width: 390, height: 844 };
    // 1.75 and 2 draw no sharper than 1.5 here: up to the shadows.
    expect(stepUp("high", 4, oneHalf)).toBe(1);
    // A 1x screen has nothing to take back on the lighter picture.
    expect(stepUp("low", 1, { native: 1, width: 800, height: 600 })).toBe(1);
    expect(stepUp("low", 1, { native: 2, width: 390, height: 844 })).toBe(0);
    for (let rung = 0; rung < LADDER.high.length; rung += 1) {
      const up = stepUp("high", rung, twoX);
      if (up !== rung)
        expect(stepDown("high", up, twoX)).toBeLessThanOrEqual(rung);
    }
  });

  it("stops at the bottom", () => {
    const screen = { native: 3, width: 390, height: 844 };
    expect(stepDown("high", LADDER.high.length - 1, screen)).toBe(
      LADDER.high.length - 1,
    );
    expect(stepDown("low", LADDER.low.length - 1, screen)).toBe(
      LADDER.low.length - 1,
    );
    // A 1x screen has no sharpness left to give on the lighter picture.
    expect(stepDown("low", 0, { native: 1, width: 800, height: 600 })).toBe(0);
  });
});

describe("how smooth it ran", () => {
  it("says the median and the 10th percentile", () => {
    const samples = [60, 58, 59, 61, 30, 60, 57, 59, 60, 20, 60];
    const { p50, p10 } = fpsSummary(samples);
    expect(p50).toBe(59);
    expect(p10).toBe(30);
    expect(fpsSummary([40, 50])).toEqual({ p50: 45, p10: 41 });
    expect(fpsSummary([33.33])).toEqual({ p50: 33.3, p10: 33.3 });
  });

  it("says 0 for nothing measured, and leaves the samples alone", () => {
    expect(fpsSummary([])).toEqual({ p50: 0, p10: 0 });
    const samples = [3, 1, 2];
    fpsSummary(samples);
    expect(samples).toEqual([3, 1, 2]);
  });
});

describe("remembering where a device settled", () => {
  const now = 1_800_000_000_000;
  const saved = (over: object) =>
    JSON.stringify({ tier: "high", rung: 3, at: now - 1000, ...over });

  it("starts there next time", () => {
    expect(parseRung(saved({}), "high", now)).toBe(3);
  });

  it("starts from the top when there is nothing, or nonsense", () => {
    expect(parseRung(null, "high", now)).toBe(0);
    expect(parseRung("{", "high", now)).toBe(0);
    expect(parseRung(saved({ rung: "3" }), "high", now)).toBe(0);
  });

  it("forgets after two weeks, and across pictures", () => {
    const old = now - 15 * 24 * 60 * 60 * 1000;
    expect(parseRung(saved({ at: old }), "high", now)).toBe(0);
    expect(parseRung(saved({}), "low", now)).toBe(0);
  });

  it("never starts below the bottom step", () => {
    expect(parseRung(saved({ rung: 99 }), "high", now)).toBe(
      LADDER.high.length - 1,
    );
  });
});

describe("a lesson scene's ladder", () => {
  const now = 1_800_000_000_000;
  const at = (tier: string, rung: number) =>
    JSON.stringify({ tier, rung, at: now - 1000 });

  it("gives up shadows, then the sky's picture, then sharpness", () => {
    for (const steps of Object.values(SCENE_LADDER)) {
      for (let i = 1; i < steps.length; i += 1) {
        const was = steps[i - 1]!;
        const now = steps[i]!;
        expect(now.shadow).toBeLessThanOrEqual(was.shadow);
        expect(Number(now.sky)).toBeLessThanOrEqual(Number(was.sky));
        expect(now.dpr).toBeLessThanOrEqual(was.dpr);
        if (now.dpr < was.dpr) expect(was.shadow === 0 && !was.sky).toBe(true);
        if (now.sky !== was.sky) expect(was.shadow).toBe(0);
      }
    }
    expect(SCENE_LADDER.low[0]!.dpr).toBeLessThanOrEqual(1.25);
  });

  it("steps one at a time and stops at the bottom and the top", () => {
    expect(sceneStepDown("high", 0)).toBe(1);
    expect(sceneStepUp("high", MID_RUNG)).toBe(0);
    expect(sceneStepUp("high", 0)).toBe(0);
    expect(sceneStepUp("high", 99)).toBe(SCENE_LADDER.high.length - 2);
    expect(sceneStepUp("low", 1)).toBe(0);
    const last = SCENE_LADDER.high.length - 1;
    expect(sceneStepDown("high", last)).toBe(last);
    expect(sceneRungAt("high", 99)).toEqual(SCENE_LADDER.high[last]);
  });

  it("starts where the board settled", () => {
    expect(sceneRungFromBoard("high", 0)).toBe(0);
    expect(sceneRungAt("high", sceneRungFromBoard("high", 1)).shadow).toBe(
      1024,
    );
    expect(sceneRungAt("high", sceneRungFromBoard("high", 2)).shadow).toBe(0);
    const soft = sceneRungAt("high", sceneRungFromBoard("high", 4));
    expect(soft.sky).toBe(false);
    expect(soft.dpr).toBeLessThan(1.75);
    expect(sceneRungFromBoard("low", 1)).toBe(1);
  });

  it("starts at the lowest of the scenes', the board's and the floor", () => {
    const none = { board: null, scene: null };
    const strong = { memory: 8, renderer: "Adreno (TM) 740" };
    expect(sceneStartFrom("high", strong, none, now)).toBe(0);
    expect(sceneStartFrom("high", { memory: 8 }, none, now)).toBe(MID_RUNG);
    expect(sceneStartFrom("high", { memory: 4 }, none, now)).toBe(MID_RUNG);
    expect(
      sceneStartFrom(
        "high",
        { memory: 8 },
        { board: at("high", 2), scene: at("high", 1) },
        now,
      ),
    ).toBe(2);
    expect(
      sceneStartFrom(
        "high",
        { memory: 8 },
        { board: null, scene: at("high", 3) },
        now,
      ),
    ).toBe(3);
    expect(
      sceneStartFrom(
        "low",
        { memory: 2 },
        { board: null, scene: at("low", 7) },
        now,
      ),
    ).toBe(SCENE_LADDER.low.length - 1);
  });
});

describe("lane numbers", () => {
  it("are the ones the drawing letters, in the same places", () => {
    const numbers = laneNumbers();
    const svg = fullBoardSvg();
    const texts = [
      ...svg.matchAll(
        /<g transform="translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.]+)\)"><text[^>]*>(\d)<\/text>/g,
      ),
    ];
    expect(texts.length).toBe(numbers.length);
    expect(numbers.length).toBeGreaterThan(0);
    texts.forEach((match, i) => {
      const number = numbers[i]!;
      expect(Number(match[1])).toBeCloseTo(number.x, 1);
      expect(Number(match[2])).toBeCloseTo(number.z, 1);
      expect(Number(match[3])).toBeCloseTo((number.bearing * 180) / Math.PI, 1);
      expect(Number(match[4])).toBe(number.lane);
    });
  });
});
