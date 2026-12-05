import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { forgetMenus, keepMenu, keptMenu } from "./menu-kept";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    map,
  };
}

let local: ReturnType<typeof memoryStorage>;

beforeEach(() => {
  local = memoryStorage();
  vi.stubGlobal("window", { localStorage: local });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the account menu's kept answers", () => {
  it("keeps each part per person", () => {
    keepMenu("u1", "places", { schools: [{ id: "s" }] });
    keepMenu("u1", "schools", { invites: [], enrolments: [] });
    expect(keptMenu("u1", "places")).toEqual({ schools: [{ id: "s" }] });
    expect(keptMenu("u1", "schools")).toEqual({ invites: [], enrolments: [] });
    expect(keptMenu("u2", "places")).toBeNull();
  });

  it("keeps the bell's list per school it is for", () => {
    keepMenu("u1", "bell", { items: [1] }, "/api/me/notifications");
    keepMenu("u1", "bell", { items: [2] }, "/api/me/notifications?school=s");
    expect(keptMenu("u1", "bell", "/api/me/notifications")).toEqual({
      items: [1],
    });
    expect(keptMenu("u1", "bell", "/api/me/notifications?school=s")).toEqual({
      items: [2],
    });
    forgetMenus();
    expect(keptMenu("u1", "bell", "/api/me/notifications")).toBeNull();
  });

  it("forgets every person's menu at sign-out, and nothing else", () => {
    keepMenu("u1", "places", { staff: true });
    keepMenu("u2", "schools", { invites: [] });
    local.setItem("driverush:entitlement:u1", "{}");
    forgetMenus();
    expect(keptMenu("u1", "places")).toBeNull();
    expect(keptMenu("u2", "schools")).toBeNull();
    expect([...local.map.keys()]).toEqual(["driverush:entitlement:u1"]);
  });

  it("answers nothing when storage is blocked or broken", () => {
    local.setItem("driverush:account-menu:places:u1", "{not json");
    expect(keptMenu("u1", "places")).toBeNull();
    vi.stubGlobal("window", {
      get localStorage(): never {
        throw new Error("blocked");
      },
    });
    expect(keptMenu("u1", "places")).toBeNull();
    expect(() => keepMenu("u1", "places", {})).not.toThrow();
    expect(() => forgetMenus()).not.toThrow();
  });
});
