import { describe, expect, it } from "vitest";

import worker from "./index";

const env: Env = {
  APP_ENV: "development",
  ASSETS: {
    fetch: async () => new Response("<!doctype html>", { status: 200 }),
  } as unknown as Fetcher,
};
const call = (path: string) =>
  worker.fetch(
    new Request(`https://live.driverush.ke${path}`) as Parameters<
      typeof worker.fetch
    >[0],
    env,
  );

describe("the live Worker", () => {
  it("answers its health check", async () => {
    const response = await call("/api/health");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      ok: true,
      app: "driverush-live",
      env: "development",
    });
  });

  it("answers an unknown API address with 404", async () => {
    expect((await call("/api/nope")).status).toBe(404);
  });

  it("hands every other address to the app's files", async () => {
    const response = await call("/classes/abc");
    expect(await response.text()).toBe("<!doctype html>");
  });
});
