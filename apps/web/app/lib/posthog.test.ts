import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const init = vi.fn();
const capture = vi.fn();
vi.mock("posthog-js", () => ({
  default: { init, capture },
}));

describe("PostHog alongside the page", () => {
  beforeEach(() => {
    vi.resetModules();
    init.mockClear();
    capture.mockClear();
    vi.stubGlobal("window", { location: { pathname: "/" } });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("queues calls made before it loads, then runs them in order", async () => {
    vi.stubGlobal("ENV", { ...globalThis.ENV, APP_ENV: "development" });
    const { getPostHog, startPostHog, withPostHog } = await import("./posthog");
    expect(getPostHog()).toBeUndefined();
    const order: string[] = [];
    withPostHog((ph) => {
      order.push("first");
      ph.capture("early");
    });
    withPostHog(() => order.push("second"));
    const client = await startPostHog();
    expect(client).toBeDefined();
    expect(init).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["first", "second"]);
    expect(capture).toHaveBeenCalledWith("early");
    // Once up, a call runs at once.
    withPostHog(() => order.push("third"));
    expect(order).toEqual(["first", "second", "third"]);
  });

  it("sends nothing from the test environment, and drops the queue", async () => {
    vi.stubGlobal("ENV", { ...globalThis.ENV, APP_ENV: "test" });
    const { startPostHog, withPostHog } = await import("./posthog");
    const run = vi.fn();
    withPostHog(run);
    await expect(startPostHog()).resolves.toBeUndefined();
    expect(run).not.toHaveBeenCalled();
    expect(init).not.toHaveBeenCalled();
  });

  it("starts with replay and surveys off: they wait for a signed-in learner", async () => {
    vi.stubGlobal("ENV", { ...globalThis.ENV, APP_ENV: "development" });
    const { startPostHog } = await import("./posthog");
    await startPostHog();
    const config = init.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(config.disable_session_recording).toBe(true);
    expect(config.disable_surveys).toBe(true);
  });
});
