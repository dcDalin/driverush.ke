/**
 * Pen test: "Check now" on the console's Finance overview (owner,
 * 2026-12-15) wakes the payments function to check DriveRush against
 * Paystack. Staff may; a school's owner, a learner and a stranger may not,
 * through the console's action or the database itself.
 */
import { beforeAll, describe, expect, it } from "vitest";

import { SEED_PASSWORD, signInWithPassword } from "../db/helpers";
import { signInCookies } from "../routes/harness";
import { postConsole, rawPost } from "./support";

const cookie: Record<string, string> = {};
const checkNow = (who: string) =>
  postConsole(rawPost("/console", [["intent", "check-paystack"]], cookie[who]));

beforeAll(async () => {
  for (const email of ["admin@driverush.test", "owner@heltz.test"]) {
    cookie[email] = await signInCookies(email);
  }
});

describe("Check now", () => {
  it("staff wake the check", async () => {
    const res = await checkNow("admin@driverush.test");
    expect(res.status).toBe(200);
    expect(res.data?.ok).toBe(true);
  });

  it("a school's owner is turned away", async () => {
    const res = await checkNow("owner@heltz.test");
    expect(res.data?.ok).not.toBe(true);
    expect(res.status).not.toBe(200);
  });

  it("the database refuses anyone but staff, whatever the site does", async () => {
    const owner = await signInWithPassword("owner@heltz.test", SEED_PASSWORD);
    for (const fn of [
      "admin_run_paystack_check",
      "admin_paystack_check",
    ] as const) {
      const { error } = await owner.rpc(fn);
      expect(error?.code, fn).toBe("42501");
    }
  });
});
