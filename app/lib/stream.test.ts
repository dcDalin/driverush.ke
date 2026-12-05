import { describe, expect, it, vi } from "vitest";

import { settled, stream, unwrap, valueOr } from "./stream";

describe("streamed reads", () => {
  it("hand back the answer", async () => {
    const read = await stream(Promise.resolve(3));
    expect(read).toEqual({ ok: true, value: 3 });
    expect(unwrap(read)).toBe(3);
  });

  it("hold an error until the answer is used", async () => {
    const boom = new Error("down");
    const read = await stream(Promise.reject(boom));
    expect(read).toEqual({ ok: false, error: boom });
    expect(() => unwrap(read)).toThrow("down");
    expect(valueOr(read, "none")).toBe("none");
  });

  it("never leaves a rejection unhandled, even before anyone waits", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    try {
      // Rejected at once, and nothing awaits it for a while.
      const read = stream(Promise.reject(new Error("early")));
      await new Promise((r) => setTimeout(r, 20));
      expect(unhandled).not.toHaveBeenCalled();
      expect((await read).ok).toBe(false);
    } finally {
      process.off("unhandledRejection", unhandled);
    }
  });

  it("shapes an answer in hand like a streamed one", async () => {
    expect(await settled("x")).toEqual({ ok: true, value: "x" });
  });
});
