import { describe, expect, it, vi } from "vitest";

import { HostStore, type SceneClaim } from "./scene-host";

const slot = {} as HTMLElement;

function claim(key: string): SceneClaim {
  return {
    key,
    label: key,
    light: "day",
    playing: false,
    shown: false,
    scene: null,
    onReady: () => undefined,
    onError: () => undefined,
  };
}

describe("a lesson's one scene canvas", () => {
  it("exists only once a scene asks for it", () => {
    const store = new HostStore(null);
    expect(store.wanted).toBe(false);
    store.take(1, slot);
    expect(store.wanted).toBe(true);
    expect(store.owner).toBe(1);
  });

  it("draws the scene of whoever holds it, and no one else's", () => {
    const store = new HostStore(null);
    store.take(1, slot);
    store.set(1, claim("a"));
    store.set(2, claim("b"));
    expect(store.claim?.key).toBe("a");
  });

  it("goes to the scene shown next, leaving no scene behind", () => {
    const store = new HostStore(null);
    store.take(1, slot);
    store.set(1, claim("a"));
    store.take(2, slot);
    expect(store.owner).toBe(2);
    expect(store.claim).toBeNull();
    store.set(2, claim("b"));
    expect(store.claim?.key).toBe("b");
  });

  it("is let go only by whoever holds it", () => {
    const store = new HostStore(null);
    store.take(1, slot);
    store.take(2, slot);
    store.release(1);
    expect(store.owner).toBe(2);
    store.release(2);
    expect(store.owner).toBeNull();
    expect(store.claim).toBeNull();
    // Kept: the lesson's next scene reuses the canvas.
    expect(store.wanted).toBe(true);
  });

  it("tells its listeners of every change, not of a repeat", () => {
    const store = new HostStore(null);
    const heard = vi.fn();
    store.subscribe(heard);
    store.take(1, slot);
    store.take(1, slot);
    store.set(1, claim("a"));
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
