import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A fresh copy of the module: "first scene ready" is once per page load. */
async function load() {
  vi.resetModules();
  return import("./theory-offline");
}

describe("saving the course waits for the first scene", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("saves once the first scene is ready, when the browser is idle", async () => {
    const idle: (() => void)[] = [];
    vi.stubGlobal("requestIdleCallback", (run: () => void) => {
      idle.push(run);
      return idle.length;
    });
    vi.stubGlobal("cancelIdleCallback", vi.fn());
    const { afterFirstScene, markFirstSceneReady } = await load();
    const run = vi.fn();
    afterFirstScene(run);

    vi.advanceTimersByTime(5_000);
    expect(idle).toHaveLength(0);
    markFirstSceneReady();
    expect(run).not.toHaveBeenCalled();
    expect(idle).toHaveLength(1);
    idle[0]?.();
    expect(run).toHaveBeenCalledTimes(1);

    // The 10 s wait no longer asks again.
    vi.advanceTimersByTime(10_000);
    expect(idle).toHaveLength(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("saves after 10 s when no scene says it is ready", async () => {
    vi.stubGlobal("requestIdleCallback", undefined);
    const { afterFirstScene, FIRST_SCENE_WAIT_MS } = await load();
    const run = vi.fn();
    afterFirstScene(run);

    vi.advanceTimersByTime(FIRST_SCENE_WAIT_MS - 1);
    expect(run).not.toHaveBeenCalled();
    // No requestIdleCallback (Safari): a timeout stands in for it.
    vi.advanceTimersByTime(2);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("goes straight to idle when a scene was ready before", async () => {
    vi.stubGlobal("requestIdleCallback", undefined);
    const { afterFirstScene, markFirstSceneReady } = await load();
    markFirstSceneReady();
    const run = vi.fn();
    afterFirstScene(run);
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("never saves once the page has gone", async () => {
    vi.stubGlobal("requestIdleCallback", undefined);
    const { afterFirstScene, markFirstSceneReady } = await load();
    const run = vi.fn();
    const cancel = afterFirstScene(run);
    cancel();
    markFirstSceneReady();
    vi.advanceTimersByTime(20_000);
    expect(run).not.toHaveBeenCalled();
  });

  it("is cancelled while waiting for idle", async () => {
    const cancelIdle = vi.fn();
    vi.stubGlobal("requestIdleCallback", () => 7);
    vi.stubGlobal("cancelIdleCallback", cancelIdle);
    const { afterFirstScene, markFirstSceneReady } = await load();
    const cancel = afterFirstScene(vi.fn());
    markFirstSceneReady();
    cancel();
    expect(cancelIdle).toHaveBeenCalledWith(7);
  });
});

describe("slow connections", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const on = async (connection: object | undefined) => {
    vi.stubGlobal("navigator", { connection });
    const { slowConnection } = await load();
    return slowConnection();
  };

  it("skips the save on data saver, 2G and 3G", async () => {
    expect(await on({ saveData: true, effectiveType: "4g" })).toBe(true);
    expect(await on({ effectiveType: "slow-2g" })).toBe(true);
    expect(await on({ effectiveType: "2g" })).toBe(true);
    expect(await on({ effectiveType: "3g" })).toBe(true);
  });

  it("saves on 4G or where the browser cannot say", async () => {
    expect(await on({ effectiveType: "4g" })).toBe(false);
    expect(await on(undefined)).toBe(false);
  });
});
