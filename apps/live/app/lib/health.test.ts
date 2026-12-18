import { describe, expect, it } from "vitest";

import { fetchHealth } from "./health";

describe("fetchHealth", () => {
  it("reads the Worker's answer", async () => {
    const fake = (async () =>
      Response.json({ ok: true, app: "driverush-live" })) as typeof fetch;
    expect(await fetchHealth(fake)).toMatchObject({ ok: true });
  });

  it("is null when the Worker is down", async () => {
    const down = (async () => {
      throw new TypeError("network");
    }) as typeof fetch;
    expect(await fetchHealth(down)).toBeNull();
    const failing = (async () =>
      new Response("no", { status: 500 })) as typeof fetch;
    expect(await fetchHealth(failing)).toBeNull();
  });
});
