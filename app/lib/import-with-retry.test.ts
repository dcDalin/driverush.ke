import { describe, expect, it, vi } from "vitest";

import { importWithRetry } from "./import-with-retry";

const noSleep = () => Promise.resolve();

describe("importWithRetry", () => {
  it("returns the piece the first time it comes", async () => {
    const load = vi.fn().mockResolvedValue({ ok: 1 });
    await expect(importWithRetry(load, { sleep: noSleep })).resolves.toEqual({
      ok: 1,
    });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("asks again after a dropped download", async () => {
    const load = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue("piece");
    await expect(importWithRetry(load, { sleep: noSleep })).resolves.toBe(
      "piece",
    );
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("waits longer each time and gives up after the last try", async () => {
    const waits: number[] = [];
    const sleep = (ms: number) => {
      waits.push(ms);
      return Promise.resolve();
    };
    const error = new TypeError("Failed to fetch dynamically imported module");
    const load = vi.fn().mockRejectedValue(error);
    await expect(
      importWithRetry(load, { tries: 3, wait: 100, sleep }),
    ).rejects.toBe(error);
    expect(load).toHaveBeenCalledTimes(3);
    expect(waits).toEqual([100, 200]);
  });
});
