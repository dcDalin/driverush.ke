/**
 * The voice cache keeps memory bounded (owner, 2026-12-13: "doesn't keep
 * consuming more and more memory till it crashes"): clips past the budget
 * are unloaded, oldest first, never the one playing; a clip that fails to
 * load is tried once more, then let go. Howler is stood in for: each Howl
 * here loads at once with the duration its address gives (`/s<seconds>/`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Handler = () => void;

const made = vi.hoisted(() => ({
  howls: [] as FakeHowl[],
  /** Addresses that fail to load, and how many more times they fail. */
  failing: new Map<string, number>(),
}));

class FakeHowl {
  src: string;
  unloaded = false;
  playing = new Set<number>();
  private ends = new Map<number, Handler>();
  private nextId = 1;
  constructor(options: {
    src: string[];
    onload?: Handler;
    onloaderror?: Handler;
  }) {
    this.src = options.src[0]!;
    made.howls.push(this);
    const fails = made.failing.get(this.src) ?? 0;
    queueMicrotask(() => {
      if (fails > 0) {
        made.failing.set(this.src, fails - 1);
        options.onloaderror?.();
      } else options.onload?.();
    });
  }
  duration() {
    return Number(/\/s(\d+)\//.exec(this.src)?.[1] ?? 1);
  }
  play() {
    const id = this.nextId++;
    this.playing.add(id);
    return id;
  }
  stop(id?: number) {
    if (id === undefined) this.playing.clear();
    else this.playing.delete(id);
  }
  volume() {}
  once(event: string, fn: Handler, id: number) {
    if (event === "end") this.ends.set(id, fn);
  }
  unload() {
    this.unloaded = true;
  }
  /** The clip plays to its end. */
  finish(id: number) {
    this.playing.delete(id);
    this.ends.get(id)?.();
  }
}

vi.mock("howler", () => ({
  Howl: FakeHowl,
  Howler: { ctx: { sampleRate: 48_000, state: "running" }, autoSuspend: true },
}));

// A browser as far as the module looks: taps listened for, timers.
vi.stubGlobal("window", {
  addEventListener: () => {},
  setTimeout: (fn: () => void, ms: number) => globalThis.setTimeout(fn, ms),
});

const sounds = await import("./sounds");

/** Bytes one second of decoded mono voice takes, at the stand-in's rate. */
const SECOND = 48_000 * 4;
const howlOf = (src: string) => made.howls.find((h) => h.src === src)!;
const settle = () => vi.runAllTimersAsync();

beforeEach(() => {
  vi.useFakeTimers();
  made.howls.length = 0;
  made.failing.clear();
});
afterEach(() => {
  sounds.stopVoice();
  sounds.releaseVoices();
  vi.useRealTimers();
});

describe("voice memory", () => {
  it("unloads the clips used longest ago once over the budget", async () => {
    // Each clip 20 s: about 3.7 MB decoded, so the budget holds six.
    const perClip = 20 * SECOND;
    const fits = Math.floor(sounds.VOICE_BUDGET_BYTES / perClip);
    const srcs = Array.from({ length: 30 }, (_, i) => `/s20/clip-${i}.mp3`);
    for (const src of srcs) {
      sounds.warmVoice(src);
      await settle();
    }
    const kept = srcs.filter((src) => !howlOf(src).unloaded);
    expect(kept).toEqual(srcs.slice(-fits));
  });

  it("never unloads the clip that is playing, and lets it go after", async () => {
    sounds.playVoice("/s20/long-answer.mp3");
    await settle();
    const playing = howlOf("/s20/long-answer.mp3");
    expect(playing.playing.size).toBe(1);
    for (let i = 0; i < 30; i++) {
      sounds.warmVoice(`/s20/next-${i}.mp3`);
      await settle();
    }
    expect(playing.unloaded).toBe(false);
    // Done, it is the oldest: the next clip over the budget pushes it out.
    sounds.stopVoice();
    sounds.warmVoice("/s20/one-more.mp3");
    await settle();
    expect(playing.unloaded).toBe(true);
  });

  it("keeps a clip used again, as the newest", async () => {
    sounds.warmVoice("/s20/again.mp3");
    await settle();
    for (let i = 0; i < 30; i++) {
      sounds.warmVoice(`/s20/other-${i}.mp3`);
      sounds.warmVoice("/s20/again.mp3");
      await settle();
    }
    expect(howlOf("/s20/again.mp3").unloaded).toBe(false);
  });

  it("lets go of every clip on leaving a trainer", async () => {
    for (let i = 0; i < 3; i++) sounds.warmVoice(`/s2/sign-${i}.mp3`);
    await settle();
    sounds.releaseVoices();
    expect(made.howls.every((h) => h.unloaded)).toBe(true);
  });
});

describe("playing a voice", () => {
  it("tells the caller when the clip ends by itself", async () => {
    const ended = vi.fn();
    sounds.playVoice("/s3/question.mp3", ended);
    await settle();
    expect(sounds.voiceNow()).toBe("/s3/question.mp3");
    howlOf("/s3/question.mp3").finish(1);
    expect(ended).toHaveBeenCalledOnce();
    expect(sounds.voiceNow()).toBeNull();
  });

  it("never tells it when a newer clip or a stop cut it short", async () => {
    const ended = vi.fn();
    sounds.playVoice("/s3/first.mp3", ended);
    await settle();
    sounds.playVoice("/s3/second.mp3");
    await settle();
    expect(howlOf("/s3/first.mp3").playing.size).toBe(0);
    expect(ended).not.toHaveBeenCalled();
  });

  it("tries a clip that failed to load once more, and plays it", async () => {
    made.failing.set("/s3/flaky.mp3", 1);
    const ended = vi.fn();
    sounds.playVoice("/s3/flaky.mp3", ended);
    await settle();
    const howls = made.howls.filter((h) => h.src === "/s3/flaky.mp3");
    expect(howls).toHaveLength(2);
    expect(howls[0]!.unloaded).toBe(true);
    expect(howls[1]!.playing.size).toBe(1);
    expect(ended).not.toHaveBeenCalled();
  });

  it("goes on without a clip that fails twice", async () => {
    made.failing.set("/s3/gone.mp3", 2);
    const ended = vi.fn();
    sounds.playVoice("/s3/gone.mp3", ended);
    await settle();
    expect(ended).toHaveBeenCalledOnce();
    expect(sounds.voiceNow()).toBeNull();
  });
});
