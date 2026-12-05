/**
 * The board game answers a touch as a lesson does: a sound when the board's
 * switch is on, a buzz always, and moving on arrives with a soft whoosh.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type * as SoundsModule from "~/lib/sounds";
import { BUZZ } from "~/lib/sounds";

import {
  ARRIVAL_MS,
  BOARD_HAPTIC,
  BOARD_SOUND,
  boardFeelWith,
  feelOf,
} from "./touch-feel";

type Sounds = typeof SoundsModule;

const played = vi.hoisted(() => ({
  sfx: [] as [string, number | undefined][],
  buzz: [] as (number | number[])[],
}));

vi.mock("~/lib/sounds", async (actual) => ({
  ...(await actual<Sounds>()),
  playSfx: (name: string, volume?: number) => played.sfx.push([name, volume]),
  buzz: (pattern: number | number[]) => played.buzz.push(pattern),
}));

beforeEach(() => {
  played.sfx.length = 0;
  played.buzz.length = 0;
  vi.useFakeTimers();
  vi.stubGlobal("window", globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("what a tapped control asks for", () => {
  it("is a plain tap with nothing said", () => {
    expect(feelOf(null)).toBe("tap");
    expect(feelOf(undefined)).toBe("tap");
    expect(feelOf("not-a-feel")).toBe("tap");
  });
  it("is the feel named, or nothing for none", () => {
    expect(feelOf("next")).toBe("next");
    expect(feelOf("retry")).toBe("retry");
    expect(feelOf("none")).toBeNull();
  });
});

describe("the feel", () => {
  it("sounds the lesson player's sounds and buzzes its patterns", () => {
    expect(BOARD_SOUND.tap).toBe("tap");
    expect(BOARD_SOUND.right).toBe("correct");
    expect(BOARD_SOUND.done).toBe("complete");
    expect(BOARD_HAPTIC.right).toBe(BUZZ.right);
    expect(BOARD_HAPTIC.wrong).toBe(BUZZ.miss);
    expect(BOARD_HAPTIC.done).toBe(BUZZ.done);
  });

  it("moves on with a click, then a soft whoosh as the next thing arrives", () => {
    boardFeelWith("next", true);
    expect(played.sfx).toEqual([["next", undefined]]);
    vi.advanceTimersByTime(ARRIVAL_MS);
    expect(played.sfx.at(-1)?.[0]).toBe("whoosh");
    expect(played.buzz).toEqual([BUZZ.tap]);
  });

  it("buzzes with the sound off: a silent phone is when a buzz is wanted", () => {
    boardFeelWith("wrong", false);
    vi.advanceTimersByTime(ARRIVAL_MS);
    expect(played.sfx).toEqual([]);
    expect(played.buzz).toEqual([BUZZ.miss]);
  });
});
