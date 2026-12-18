import { afterEach, describe, expect, it } from "vitest";

import { forgetClientEnv, loadClientEnv } from "./env";

const GOOD = {
  APP_ENV: "production",
  MAIN_ORIGIN: "https://driverush.ke",
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
};

afterEach(forgetClientEnv);

describe("loadClientEnv", () => {
  it("reads the page's settings first", async () => {
    const never = (async () => {
      throw new Error("not asked");
    }) as typeof fetch;
    expect(await loadClientEnv(never, GOOD)).toEqual(GOOD);
  });

  it("asks the Worker when the page came without them", async () => {
    const worker = (async () => Response.json(GOOD)) as typeof fetch;
    expect((await loadClientEnv(worker, undefined)).MAIN_ORIGIN).toBe(
      "https://driverush.ke",
    );
  });

  it("refuses missing or wrong settings", async () => {
    const down = (async () =>
      new Response("no", { status: 500 })) as typeof fetch;
    await expect(loadClientEnv(down, undefined)).rejects.toThrow(/settings/);
    await expect(
      loadClientEnv(down, { ...GOOD, APP_ENV: "staging" }),
    ).rejects.toThrow();
  });
});
