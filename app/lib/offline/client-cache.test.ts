import { describe, expect, it, vi } from "vitest";

import { cachedClientLoader, forgetKept } from "./client-cache";

const request = (path: string) => new Request(`http://localhost${path}`);

describe("cachedClientLoader", () => {
  it("keeps the last answer and shows it when the network drops", async () => {
    forgetKept();
    const online = await cachedClientLoader({
      request: request("/school/s/students?show=stuck"),
      serverLoader: async () => ({ students: 3 }),
    });
    expect(online).toEqual({ students: 3 });
    const offline = await cachedClientLoader({
      request: request("/school/s/students?show=stuck"),
      serverLoader: () => Promise.reject(new TypeError("Failed to fetch")),
    });
    expect(offline).toEqual({ students: 3 });
  });

  it("says offline (503) for a page never read", async () => {
    forgetKept();
    await expect(
      cachedClientLoader({
        request: request("/school/s/team"),
        serverLoader: () => Promise.reject(new TypeError("Failed to fetch")),
      }),
    ).rejects.toMatchObject({ init: { status: 503 } });
  });

  it("lets a real error through", async () => {
    forgetKept();
    const boom = new Error("boom");
    await expect(
      cachedClientLoader({
        request: request("/console"),
        serverLoader: vi.fn().mockRejectedValue(boom),
      }),
    ).rejects.toBe(boom);
  });
});
